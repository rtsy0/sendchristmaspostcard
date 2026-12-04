/**
 * Photo uploads: validate → sniff magic bytes → sharp (auto-orient, strip metadata, JPEG q90,
 * long edge ≤ 6000) → private blob → `uploads` row. Uploads expire after LIMITS.uploadTtlHours.
 */
import { createHash, randomBytes } from "node:crypto";
import sharp, { type Metadata, type OutputInfo, type Sharp } from "sharp";
import { DEFAULT_SITE_URL, LIMITS } from "@/core/constants";
import { UploadInputSchema, type UploadInput, type UploadResult } from "@/core/schemas";
import { inputError } from "@/core/input-errors";
import { AppError, type BlobStore, type RequestContext, type StoredUpload } from "@/server/contracts";
import { testModeAllowed } from "@/core/test-mode";
import { db } from "@/server/db/client";
import { ensureTestModeAllowed } from "@/server/mode-gate";
import { uploads } from "@/server/db/schema";
import { ipHash } from "@/server/security/ip";
import { safeFetchImage } from "@/server/security/ssrf";
import { blobStore as defaultBlobStore, newBlobKey } from "@/server/storage/blob";
import { eq } from "drizzle-orm";

export type ImageType = "jpeg" | "png" | "webp" | "heic";

export interface UploadDeps {
  blobStore?: BlobStore;
  fetchImage?: (url: string) => Promise<{ data: Buffer; contentType: string }>;
}

const MAX_LONG_EDGE = 6000;
/** Decompression-bomb guard: refuse images above 100 megapixels before decoding. */
const MAX_INPUT_PIXELS = 100_000_000;
const UPLOAD_ID_RE = /^up_[0-9a-f]{32}$/;
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);

/* ------------------------------------------------------------------ helpers */

function unsupported(message: string, hint?: string): AppError {
  return new AppError("upload_unsupported_type", message, {
    status: 415,
    field: "source",
    hint: hint ?? "Send a JPEG, PNG, WebP or HEIC photo.",
  });
}

function tooLarge(message: string): AppError {
  return new AppError("upload_too_large", message, {
    status: 413,
    field: "source",
    hint: "Resize or compress the photo (JPEG, under 15 MB and under 100 megapixels) and try again.",
  });
}

function siteUrl(): string {
  return (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
}

/** Identify the image by magic bytes only (never by filename or Content-Type). */
export function sniffImageType(buf: Buffer): ImageType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length >= 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp" && HEIF_BRANDS.has(buf.toString("latin1", 8, 12))) return "heic";
  return null;
}

/* ------------------------------------------------------------------ image processing */

export interface ProcessedImage {
  data: Buffer;
  width: number;
  height: number;
  warnings: string[];
}

function encodeJpeg(image: Sharp): Promise<{ data: Buffer; info: OutputInfo }> {
  return image
    .resize({ width: MAX_LONG_EDGE, height: MAX_LONG_EDGE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toBuffer({ resolveWithObject: true });
}

async function decodeHeic(input: Buffer, orientation: number | undefined): Promise<Sharp> {
  // Sharp's prebuilt libvips can inspect HEIC metadata but does not ship an HEVC decoder.
  const { default: heicDecode } = await import("heic-decode");
  const images = await heicDecode.all({ buffer: input });
  try {
    const [image] = images;
    if (!image?.width || !image.height) throw unsupported("The HEIC image has no readable dimensions.");
    if (image.width * image.height > MAX_INPUT_PIXELS) {
      throw tooLarge(`The image is ${image.width}×${image.height} px; the maximum is 100 megapixels.`);
    }

    const { data, width, height } = await image.decode();
    const rgba = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const pixels = sharp(rgba, { raw: { width, height, channels: 4 }, limitInputPixels: MAX_INPUT_PIXELS });
    switch (orientation) {
      case 2: return pixels.flop();
      case 3: return pixels.rotate(180);
      case 4: return pixels.flip();
      case 5: return pixels.flip().rotate(90);
      case 6: return pixels.rotate(90);
      case 7: return pixels.flop().rotate(90);
      case 8: return pixels.rotate(270);
      default: return pixels;
    }
  } finally {
    images.dispose();
  }
}

/**
 * Sniff, decode and re-encode. Output is a baseline sRGB JPEG q90 with NO metadata
 * (EXIF/GPS/XMP/ICC dropped), auto-oriented, long edge ≤ 6000 px, transparency on white.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const type = sniffImageType(input);
  if (!type) throw unsupported("The file is not a JPEG, PNG, WebP or HEIC image.");

  let meta: Metadata;
  try {
    meta = await sharp(input, { failOn: "error", limitInputPixels: false }).metadata();
  } catch {
    throw type === "heic"
      ? unsupported("This HEIC photo could not be read.", "Export the photo as JPEG (most phones: 'Most Compatible') and upload again.")
      : unsupported("The image could not be read (corrupt or truncated).");
  }
  if (!meta.width || !meta.height) throw unsupported("The image has no readable dimensions.");
  if (meta.width * meta.height > MAX_INPUT_PIXELS) {
    throw tooLarge(`The image is ${meta.width}×${meta.height} px; the maximum is 100 megapixels.`);
  }

  let out: { data: Buffer; info: OutputInfo };
  try {
    const photo = sharp(input, { failOn: "error", limitInputPixels: MAX_INPUT_PIXELS, pages: 1 }).rotate();
    out = await encodeJpeg(photo).catch(async (err: unknown) => {
      if (type !== "heic") throw err;
      return encodeJpeg(await decodeHeic(input, meta.orientation));
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw type === "heic"
      ? unsupported("HEIC photos with this encoding are not supported.", "Export the photo as JPEG and upload again.")
      : unsupported("The image could not be decoded (corrupt or unsupported encoding).");
  }

  const { width, height } = out.info;
  const warnings: string[] = [];
  if (Math.min(width, height) < LIMITS.minUploadPixels) {
    warnings.push(
      `low_resolution: the photo is ${width}×${height} px; at least ${LIMITS.minUploadPixels} px on the short side is recommended for a sharp print.`,
    );
  }
  return { data: out.data, width, height, warnings };
}

/* ------------------------------------------------------------------ input decoding */

function stripDataPrefix(data: string): string {
  const m = /^data:[\w.+/-]*;base64,/i.exec(data);
  return (m ? data.slice(m[0].length) : data).replace(/\s+/g, "");
}

function decodedBase64Length(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

function sizeError(): AppError {
  return tooLarge(`The photo is larger than ${LIMITS.maxUploadBytes / 1024 / 1024} MB.`);
}

function liveModeAllowed(): boolean {
  return process.env.LIVE_MODE_ENABLED === "true" &&
    Boolean(process.env.STRIPE_LIVE_SECRET_KEY && process.env.PRINTONE_LIVE_API_KEY);
}

/* ------------------------------------------------------------------ public API */

export async function createUpload(input: UploadInput, ctx: RequestContext, deps: UploadDeps = {}): Promise<UploadResult> {
  // Size check BEFORE schema validation, so oversize payloads get the precise error code.
  const raw = input as unknown as { source?: { type?: unknown; data?: unknown } };
  let normalized: unknown = input;
  if (raw?.source?.type === "base64" && typeof raw.source.data === "string") {
    const b64 = stripDataPrefix(raw.source.data);
    if (decodedBase64Length(b64) > LIMITS.maxUploadBytes) throw sizeError();
    normalized = { ...input, source: { ...raw.source, data: b64 } };
  }

  const parsed = UploadInputSchema.safeParse(normalized);
  if (!parsed.success) throw inputError(parsed.error.issues[0], "Invalid upload input.");
  const { mode, source } = parsed.data;
  ensureTestModeAllowed(mode);
  if (mode === "live" && !liveModeAllowed()) {
    throw new AppError("live_mode_unavailable", "Live mode is not available yet.", {
      status: 403, field: "mode", hint: testModeAllowed(process.env.VERCEL_ENV) ? 'Use mode "test" for now.' : "Try again later.",
    });
  }

  let bytes: Buffer;
  if (source.type === "base64") {
    const b64 = source.data.replace(/-/g, "+").replace(/_/g, "/"); // accept base64url too
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1) {
      throw new AppError("validation_failed", "source.data is not valid base64.", {
        status: 400,
        field: "source.data",
        hint: "Send raw base64 image bytes without a data: prefix.",
      });
    }
    bytes = Buffer.from(b64, "base64");
    if (bytes.length > LIMITS.maxUploadBytes) throw sizeError();
  } else {
    const fetched = await (deps.fetchImage ?? ((u: string) => safeFetchImage(u)))(source.url);
    bytes = fetched.data;
    if (bytes.length > LIMITS.maxUploadBytes) throw sizeError();
  }

  const img = await processImage(bytes);

  const store = deps.blobStore ?? defaultBlobStore;
  const id = `up_${randomBytes(16).toString("hex")}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + LIMITS.uploadTtlHours * 3600 * 1000);
  let hashedIp: string | null = null;
  try {
    hashedIp = ctx.ip && ctx.ip !== "unknown" ? ipHash(ctx.ip) : null;
  } catch {
    hashedIp = null; // salt missing: never store the raw IP
  }

  const { key: blobKey } = await store.putPrivate(newBlobKey(mode, "uploads", "jpg"), img.data, "image/jpeg");
  try {
    await db.insert(uploads).values({
      id,
      mode,
      blobKey,
      width: img.width,
      height: img.height,
      sha256: createHash("sha256").update(img.data).digest("hex"),
      ipHash: hashedIp,
      createdAt: now,
      expiresAt,
    });
  } catch (err) {
    await store.deletePrivate([blobKey]).catch(() => undefined);
    throw err;
  }

  return {
    uploadId: id,
    width: img.width,
    height: img.height,
    previewUrl: `${siteUrl()}/api/v1/uploads/${id}/preview`,
    expiresAt: expiresAt.toISOString(),
    warnings: img.warnings,
  };
}

/** The upload, or null if the id is malformed, unknown or expired. */
export async function getUpload(id: string): Promise<StoredUpload | null> {
  if (typeof id !== "string" || !UPLOAD_ID_RE.test(id)) return null;
  const [row] = await db.select().from(uploads).where(eq(uploads.id, id));
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  return {
    id: row.id,
    mode: row.mode,
    blobKey: row.blobKey,
    width: row.width,
    height: row.height,
    sha256: row.sha256,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
  };
}

/** Cleaned JPEG bytes of an upload. Throws `unknown_upload` (404) if missing or expired. */
export async function readUploadImage(id: string, deps: Pick<UploadDeps, "blobStore"> = {}): Promise<Buffer> {
  const upload = await getUpload(id);
  const notFound = () =>
    new AppError("unknown_upload", "No such upload (it may have expired after 72 hours).", {
      status: 404,
      field: "uploadId",
      hint: "Upload the photo again and use the new uploadId.",
    });
  if (!upload) throw notFound();
  const blob = await (deps.blobStore ?? defaultBlobStore).getPrivate(upload.blobKey);
  if (!blob) throw notFound();
  return blob.data;
}
