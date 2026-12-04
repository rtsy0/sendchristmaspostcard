import { hasDb } from "@/server/test-support/env";
import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppError, type RequestContext } from "@/server/contracts";
import { db } from "@/server/db/client";
import { uploads } from "@/server/db/schema";
import { createMemoryBlobStore, newBlobKey } from "@/server/storage/blob";
import { createUpload, getUpload, processImage, readUploadImage, sniffImageType } from "./service";

const ctx: RequestContext = { ip: "203.0.113.9", surface: "rest" };

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof AppError ? e.code : `non-AppError: ${String(e)}`;
  }
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

async function pngWithGps(width = 900, height = 700): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#2a7" } })
    .png()
    .withExif({
      IFD0: { Make: "TestCam", Model: "GPS-1" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "52/1 13/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "21/1 0/1 0/1" },
    })
    .toBuffer();
}

describe("sniffImageType", () => {
  it("recognises JPEG/PNG/WebP/HEIC magic bytes and nothing else", async () => {
    const jpeg = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#000" } }).jpeg().toBuffer();
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#000" } }).png().toBuffer();
    const webp = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#000" } }).webp().toBuffer();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypheic"), Buffer.alloc(16)]);
    expect(sniffImageType(jpeg)).toBe("jpeg");
    expect(sniffImageType(png)).toBe("png");
    expect(sniffImageType(webp)).toBe("webp");
    expect(sniffImageType(heic)).toBe("heic");
    expect(sniffImageType(Buffer.from("hello, this is text"))).toBeNull();
    expect(sniffImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffImageType(Buffer.from("GIF89a......"))).toBeNull();
  });
});

describe("processImage", () => {
  it("a PNG with GPS EXIF comes out as a JPEG without EXIF", async () => {
    const input = await pngWithGps();
    expect((await sharp(input).metadata()).exif).toBeDefined(); // precondition: EXIF present
    const out = await processImage(input);
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(out.data.includes(Buffer.from("TestCam"))).toBe(false);
    expect([out.width, out.height]).toEqual([900, 700]);
  });

  it("auto-orients using EXIF orientation", async () => {
    const rotated = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#123" } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const out = await processImage(rotated);
    expect([out.width, out.height]).toEqual([600, 800]);
    expect((await sharp(out.data).metadata()).orientation).toBeUndefined();
  });

  it("re-encodes an HEVC-compressed HEIC photo as a JPEG", async () => {
    const input = await readFile(new URL("./fixtures/synthetic.heic", import.meta.url));
    const out = await processImage(input);
    expect(await sharp(out.data).metadata()).toMatchObject({ format: "jpeg", width: 64, height: 48 });
  });

  it("caps the long edge at 6000 px", async () => {
    const big = await sharp({ create: { width: 7000, height: 1000, channels: 3, background: "#fff" } }).png().toBuffer();
    const out = await processImage(big);
    expect(out.width).toBe(6000);
    expect(out.height).toBe(857);
  });

  it("warns when the short side is under 600 px", async () => {
    const small = await sharp({ create: { width: 800, height: 400, channels: 3, background: "#fff" } }).jpeg().toBuffer();
    const out = await processImage(small);
    expect(out.warnings.join(" ")).toMatch(/low_resolution/);
    const ok = await processImage(await pngWithGps());
    expect(ok.warnings).toEqual([]);
  });

  it("flattens transparency onto white", async () => {
    const transparent = await sharp({ create: { width: 700, height: 700, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer();
    const out = await processImage(transparent);
    const { data } = await sharp(out.data).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(250);
  });

  it("a text file → upload_unsupported_type", async () => {
    expect(await codeOf(processImage(Buffer.from("just some text, not an image")))).toBe("upload_unsupported_type");
  });

  it("a truncated/corrupt image → upload_unsupported_type", async () => {
    const jpeg = await sharp({ create: { width: 700, height: 700, channels: 3, background: "#f00" } }).jpeg().toBuffer();
    expect(await codeOf(processImage(jpeg.subarray(0, 40)))).toBe("upload_unsupported_type");
  });

  it("a decompression bomb (huge declared dimensions) is refused before decoding", async () => {
    // Tiny PNG whose IHDR claims 30000 x 30000 (900 MP).
    const png = Buffer.from(await sharp({ create: { width: 1, height: 1, channels: 3, background: "#000" } }).png().toBuffer());
    png.writeUInt32BE(30000, 16);
    png.writeUInt32BE(30000, 20);
    png.writeUInt32BE(crc32(png.subarray(12, 29)), 29);
    expect(await codeOf(processImage(png))).toBe("upload_too_large");
  });
});

describe("createUpload input checks (no I/O reached)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("a 16 MB payload → upload_too_large", async () => {
    const data = Buffer.alloc(16 * 1024 * 1024, 0xff).toString("base64");
    expect(await codeOf(createUpload({ mode: "test", source: { type: "base64", data } }, ctx, { blobStore: createMemoryBlobStore() }))).toBe(
      "upload_too_large",
    );
  });

  it("a text file → upload_unsupported_type", async () => {
    const data = Buffer.from("hello world, definitely not a photo").toString("base64");
    expect(await codeOf(createUpload({ mode: "test", source: { type: "base64", data } }, ctx, { blobStore: createMemoryBlobStore() }))).toBe(
      "upload_unsupported_type",
    );
  });

  it("invalid base64 → validation_failed", async () => {
    expect(
      await codeOf(createUpload({ mode: "test", source: { type: "base64", data: "%%%not base64%%%" } }, ctx, { blobStore: createMemoryBlobStore() })),
    ).toBe("validation_failed");
  });

  it("live mode is refused unless LIVE_MODE_ENABLED=true", async () => {
    vi.stubEnv("LIVE_MODE_ENABLED", "");
    const data = (await pngWithGps()).toString("base64");
    expect(await codeOf(createUpload({ mode: "live", source: { type: "base64", data } }, ctx, { blobStore: createMemoryBlobStore() }))).toBe(
      "live_mode_unavailable",
    );
  });

  it("live mode requires live keys even when enabled", async () => {
    vi.stubEnv("LIVE_MODE_ENABLED", "true");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "");
    vi.stubEnv("PRINTONE_LIVE_API_KEY", "");
    const blobStore = createMemoryBlobStore();
    const data = (await pngWithGps()).toString("base64");
    await expect(createUpload({ mode: "live", source: { type: "base64", data } }, ctx, { blobStore })).rejects.toMatchObject({
      code: "live_mode_unavailable",
    });
    expect(blobStore.size()).toBe(0);
  });

  it("URL sources go through the SSRF guard", async () => {
    expect(
      await codeOf(
        createUpload({ mode: "test", source: { type: "url", url: "https://169.254.169.254/latest/meta-data/" } }, ctx, {
          blobStore: createMemoryBlobStore(),
        }),
      ),
    ).toBe("upload_fetch_failed");
  });
});

describe.skipIf(!hasDb)("createUpload / getUpload / readUploadImage (Postgres + blob)", () => {
  let uploadId: string | undefined;

  afterEach(async () => {
    vi.unstubAllEnvs();
    if (uploadId) await db.delete(uploads).where(eq(uploads.id, uploadId));
    uploadId = undefined;
  });

  it("stores a cleaned JPEG privately and returns the upload", async () => {
    vi.stubEnv("SITE_URL", "https://sendchristmaspostcard.com");
    vi.stubEnv("IP_HASH_SALT", process.env.IP_HASH_SALT || "test-salt");
    const blobs = createMemoryBlobStore();
    const input = await pngWithGps(1200, 800);
    const res = await createUpload({ mode: "test", source: { type: "base64", data: input.toString("base64") } }, ctx, { blobStore: blobs });
    uploadId = res.uploadId;

    expect(res.uploadId).toMatch(/^up_[0-9a-f]{32}$/);
    expect([res.width, res.height]).toEqual([1200, 800]);
    expect(res.previewUrl).toBe(`https://sendchristmaspostcard.com/api/v1/uploads/${res.uploadId}/preview`);
    expect(new Date(res.expiresAt).getTime() - Date.now()).toBeGreaterThan(71 * 3600 * 1000);
    expect(res.warnings).toEqual([]);

    const stored = await getUpload(res.uploadId);
    expect(stored).toMatchObject({ id: res.uploadId, mode: "test", width: 1200, height: 800 });
    expect(stored!.blobKey).toMatch(/^test\/uploads\/[0-9a-f]{32}\.jpg$/);
    expect(stored!.sha256).toMatch(/^[0-9a-f]{64}$/);

    const bytes = await readUploadImage(res.uploadId, { blobStore: blobs });
    expect((await sharp(bytes).metadata()).format).toBe("jpeg");
    expect((await sharp(bytes).metadata()).exif).toBeUndefined();
  });

  it("reads the upload using the key returned by private storage", async () => {
    const storedKey = newBlobKey("test", "uploads", "jpg");
    const blobs = createMemoryBlobStore();
    const put = blobs.putPrivate;
    blobs.putPrivate = (_requestedKey, data, contentType) => put(storedKey, data, contentType);
    const data = (await pngWithGps()).toString("base64");

    const result = await createUpload({ mode: "test", source: { type: "base64", data } }, ctx, { blobStore: blobs });
    uploadId = result.uploadId;
    expect(await getUpload(uploadId)).toMatchObject({ blobKey: storedKey });
    expect((await sharp(await readUploadImage(uploadId, { blobStore: blobs })).metadata()).format).toBe("jpeg");
  });

  it("unknown or malformed ids", async () => {
    expect(await getUpload("up_00000000000000000000000000000000")).toBeNull();
    expect(await getUpload("'; drop table uploads; --")).toBeNull();
    expect(await codeOf(readUploadImage("up_00000000000000000000000000000000", { blobStore: createMemoryBlobStore() }))).toBe(
      "unknown_upload",
    );
  });
});
