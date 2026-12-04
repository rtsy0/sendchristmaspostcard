/**
 * Signed, expiring URLs for our print files, so a print partner can fetch a card's artwork when it renders
 * the mailing (print.one: merge variables `front` / `back`, design `<img src="{{{front}}}">`).
 *
 *   GET /api/fulfilment/files/{token}/{name}
 *   token = {format}.{mode}.{blobId}.{exp}.{sig}
 *   name  = scp-{sha256(ref)[0:24]}-{index}-{front|back}-{contentHash}.{png|jpg}   (see printFileName)
 *   sig   = base64url(HMAC-SHA256(PRINT_FILE_URL_SECRET, "scp-print-file:v1\n" + name + "\n" + format + "\n" + blobKey + "\n" + exp))
 *
 * The blob key is `{mode}/print/{blobId}.png`: the card's private print render, a random 128-bit id. It is in the
 * URL but covered by the signature, so changing any part (another blob, another format, a later expiry, another
 * name) gives a 404. Without the secret no URL can be made, and one URL reveals nothing about any other card.
 * The URL is path-only on purpose: no `&` or `=`, so Handlebars escaping (`{{front}}` vs `{{{front}}}`)
 * cannot alter it.
 *
 * The bytes are prepared on every request from the card's print render (prepareArtwork: exact canvas, sRGB,
 * ≤ 4 MB to stay under Vercel's ~4.5 MB function response limit). The URL lives as long as that render:
 * it is deleted only when the order is redacted, 60 days after it reaches a final state.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { FORMATS, type Format, type Mode } from "@/core/constants";
import { AppError } from "@/server/contracts";
import { prepareArtwork } from "./printone-artwork";

export const PRINT_FILE_URL_SECRET_ENV = "PRINT_FILE_URL_SECRET";
export const PRINT_FILE_ROUTE = "/api/fulfilment/files";
/** Long enough for a continuous campaign's next send date plus print-partner retries. */
export const PRINT_FILE_URL_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;

const BLOB_KEY_RE = /^(live|test)\/print\/([0-9a-f]{32})\.png$/;
export const PRINT_FILE_NAME_RE = /^scp-[0-9a-f]{24}-\d{1,4}-(front|back)-[0-9a-f]{12}\.(png|jpg)$/;
const TOKEN_RE = /^([a-z0-9]+)\.(live|test)\.([0-9a-f]{32})\.(\d{10,12})\.([A-Za-z0-9_-]{43})$/;

export interface PrintFile {
  /** Public file name, e.g. scp-…-0-back-….png (carries our idempotency token). */
  name: string;
  /** Private blob key of the card's print render, `{mode}/print/{id}.png`. */
  blobKey: string;
  format: Format;
}

function usableSecret(secret: string | undefined): string | null {
  const s = secret?.trim();
  return s && s.length >= MIN_SECRET_LENGTH ? s : null;
}

function signature(secret: string, file: PrintFile, exp: number): string {
  return createHmac("sha256", secret)
    .update(`scp-print-file:v1\n${file.name}\n${file.format}\n${file.blobKey}\n${exp}`)
    .digest("base64url");
}

/** Throws a retryable error naming the env var when the secret is missing or too short (fail closed). */
export function assertPrintFileSecret(secret: string | undefined): string {
  const s = usableSecret(secret);
  if (s) return s;
  throw new AppError("fulfilment_error", "Print file URLs cannot be signed: the signing secret is not configured.", {
    status: 503,
    retryable: true,
    hint: `Set ${PRINT_FILE_URL_SECRET_ENV} to a random value of at least ${MIN_SECRET_LENGTH} characters (for example: openssl rand -base64 48).`,
  });
}

/** Absolute signed URL for one print file. */
export function signPrintFileUrl(file: PrintFile, opts: { secret: string | undefined; siteUrl: string; now?: Date; ttlMs?: number }): string {
  const secret = assertPrintFileSecret(opts.secret);
  const key = BLOB_KEY_RE.exec(file.blobKey);
  if (!key || !PRINT_FILE_NAME_RE.test(file.name) || !FORMATS.includes(file.format)) {
    throw new AppError("fulfilment_error", "Print file cannot be given a URL (unexpected blob key or file name).", { retryable: false });
  }
  const exp = Math.floor(((opts.now ?? new Date()).getTime() + (opts.ttlMs ?? PRINT_FILE_URL_TTL_MS)) / 1000);
  const token = [file.format, key[1], key[2], exp, signature(secret, file, exp)].join(".");
  return `${opts.siteUrl.replace(/\/+$/, "")}${PRINT_FILE_ROUTE}/${token}/${file.name}`;
}

/** The file a token + name pair grants, or null when anything is malformed, tampered with or expired. */
export function verifyPrintFile(token: string, name: string, opts: { secret: string | undefined; now?: Date }): PrintFile | null {
  const secret = usableSecret(opts.secret);
  const m = TOKEN_RE.exec(token);
  if (!secret || !m || !PRINT_FILE_NAME_RE.test(name)) return null;
  const [, format, mode, id, expText, sig] = m;
  if (!FORMATS.includes(format as Format)) return null;
  const exp = Number(expText);
  if (exp * 1000 <= (opts.now ?? new Date()).getTime()) return null;
  const file: PrintFile = { name, blobKey: `${mode as Mode}/print/${id}.png`, format: format as Format };
  const a = Buffer.from(sig);
  const b = Buffer.from(signature(secret, file, exp));
  return a.length === b.length && timingSafeEqual(a, b) ? file : null;
}

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" };

function empty(status: number): Response {
  return new Response(null, { status, headers: PRIVATE_HEADERS });
}

/** Route body for GET /api/fulfilment/files/{token}/{name}. */
export async function servePrintFile(token: string, name: string, deps: {
  secret: string | undefined;
  readBlob(key: string): Promise<Buffer | null>;
  now?: Date;
}): Promise<Response> {
  if (!usableSecret(deps.secret)) return empty(503);
  const file = verifyPrintFile(token, name, deps);
  if (!file) return empty(404);
  let raw: Buffer | null;
  try {
    raw = await deps.readBlob(file.blobKey);
  } catch {
    return empty(503);
  }
  if (!raw) return empty(404); // redacted after the retention period
  const side = name.includes("-front-") ? "front" : "back";
  try {
    const art = await prepareArtwork(raw, file.format, side);
    return new Response(new Uint8Array(art.data), {
      status: 200,
      headers: { ...PRIVATE_HEADERS, "Content-Type": art.contentType, "Content-Length": String(art.data.length) },
    });
  } catch {
    return empty(500);
  }
}
