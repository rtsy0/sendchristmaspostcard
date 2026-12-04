/**
 * Helpers shared by the local-route adapters (Lob, Stannp): a deterministic multipart encoder,
 * print-artwork geometry checks and provider error construction.
 */
import { externalTimeout } from "@/server/http/deadline";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { profilePixelSize, type PrintProfile, type ProviderName } from "@/core/constants";
import { AppError } from "@/server/contracts";

export type MultipartField =
  | { name: string; value: string }
  | { name: string; value: Buffer; filename: string; contentType: string };

/**
 * Encodes multipart/form-data with a boundary derived from `seed`, so the same fields always give
 * the same bytes. Stannp matches idempotent retries on the full request body, so a random boundary
 * (as FormData would use) would turn every retry into a new postcard.
 */
export function encodeMultipart(fields: MultipartField[], seed: string): { body: Buffer<ArrayBuffer>; contentType: string } {
  const boundary = `----scp${createHash("sha256").update(seed).digest("hex").slice(0, 32)}`;
  const chunks: Buffer[] = [];
  for (const f of fields) {
    const name = f.name.replace(/"/g, "%22");
    if (typeof f.value === "string") {
      chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${f.value}\r\n`, "utf8"));
    } else {
      const file = f as Extract<MultipartField, { filename: string }>;
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${file.filename.replace(/"/g, "%22")}"\r\n` +
            `Content-Type: ${file.contentType}\r\n\r\n`,
          "utf8",
        ),
        file.value,
        Buffer.from("\r\n"),
      );
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

export function basicAuth(apiKey: string): string {
  return `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`;
}

/** Derive stable provider identifiers without disclosing the private order reference. */
export function providerReference(ref: string, provider: "lob" | "stannp", recipientIndex?: number): string {
  return `scp-${createHash("sha256").update(JSON.stringify([provider, ref, recipientIndex])).digest("hex")}`;
}

export async function requestProvider(
  provider: "lob" | "stannp",
  fetchImpl: typeof fetch,
  apiKey: string,
  url: string,
  init: RequestInit = {},
): Promise<{ response: Response; data: unknown }> {
  const headers = new Headers(init.headers);
  headers.set("authorization", basicAuth(apiKey));
  headers.set("accept", "application/json");
  try {
    const response = await fetchImpl(url, { ...init, headers, redirect: "error", signal: AbortSignal.timeout(externalTimeout(30_000)) });
    return { response, data: await readJson(response) };
  } catch {
    throw providerError(provider, 0, "The provider response could not be read.");
  }
}

/**
 * Checks a print PNG against the provider's landscape artwork size. A portrait front is rotated
 * 90° into the landscape sheet (the card is the same physical shape either way). The back must
 * already be landscape: the provider prints the address/postage block at fixed landscape coordinates.
 */
export async function prepareArtwork(png: Buffer, profile: PrintProfile, side: "front" | "back"): Promise<Buffer> {
  const want = profilePixelSize(profile, "landscape");
  const image = sharp(png);
  const meta = await image.metadata().catch(() => undefined);
  if (meta?.format !== "png") {
    throw new AppError("fulfilment_error", `The ${side} print file must be a readable PNG.`, { status: 500, retryable: false });
  }
  if (meta.width === want.width && meta.height === want.height) return png;
  if (side === "front" && meta.width === want.height && meta.height === want.width) {
    return image.rotate(270).withDensity(300).png().toBuffer();
  }
  throw new AppError(
    "fulfilment_error",
    `The ${side} print file is ${meta.width}x${meta.height}px; ${profile} needs ${want.width}x${want.height}px (landscape).`,
    { status: 500, retryable: false, hint: `Render the ${side} with printProfile "${profile}" in landscape.` },
  );
}

/** AppError for a provider failure. 429/5xx/network failures are retryable. */
export function providerError(
  provider: Exclude<ProviderName, "printone">,
  status: number,
  message: string,
  details?: Record<string, unknown>,
): AppError {
  const retryable = status === 0 || status === 429 || status >= 500;
  return new AppError("fulfilment_error", `${provider} request failed (${status || "network"}): ${message}`, {
    status: 502,
    retryable,
    details: { provider, status, ...details },
  });
}

/** Reads a JSON body without throwing on non-JSON responses. */
export async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
