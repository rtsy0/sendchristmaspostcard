import { del, get, put } from "@vercel/blob";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertValidKey, blobStore, createMemoryBlobStore, newBlobKey } from "./blob";

vi.mock("@vercel/blob", () => ({ del: vi.fn(), get: vi.fn(), put: vi.fn() }));

describe("newBlobKey", () => {
  it("puts keys under {mode}/ with a 128-bit random name", () => {
    const k = newBlobKey("test", "uploads", "jpg");
    expect(k).toMatch(/^test\/uploads\/[0-9a-f]{32}\.jpg$/);
    expect(newBlobKey("live", "print", "png")).toMatch(/^live\/print\/[0-9a-f]{32}\.png$/);
    expect(newBlobKey("test", "uploads", "jpg")).not.toBe(k);
  });
});

describe("assertValidKey", () => {
  it.each(["test/uploads/abc.jpg", "live/print/x/y_z-1.png"])("accepts %s", (k) => {
    expect(() => assertValidKey(k)).not.toThrow();
  });
  it.each([
    "uploads/abc.jpg",
    "prod/abc.jpg",
    "test/../live/x.jpg",
    "test//x.jpg",
    "https://evil.example/test/x.jpg",
    "test/x y.jpg",
    "/test/x.jpg",
    "",
  ])("rejects %s", (k) => {
    expect(() => assertValidKey(k)).toThrow();
  });
});

describe("memory blob store", () => {
  it("round-trips and deletes", async () => {
    const s = createMemoryBlobStore();
    const key = newBlobKey("test", "uploads", "jpg");
    expect(await s.putPrivate(key, Buffer.from("hi"), "image/jpeg")).toEqual({ key });
    expect(await s.getPrivate(key)).toEqual({ data: Buffer.from("hi"), contentType: "image/jpeg" });
    await s.deletePrivate([key]);
    expect(await s.getPrivate(key)).toBeNull();
  });
});

describe("Vercel private blob store", () => {
  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("uses the private token and pathnames to write, read and delete", async () => {
    const token = "test-private-blob-token";
    vi.stubEnv("PRIVATE_READ_WRITE_TOKEN", token);
    const key = newBlobKey("test", "itest", "bin");
    const data = Buffer.from(`hello ${key}`);
    const contentType = "application/octet-stream";
    const url = `https://test.private.blob.vercel-storage.com/${key}`;
    const blob = { pathname: key, url, downloadUrl: url, contentType, contentDisposition: "attachment", etag: '"test"' };
    vi.mocked(put).mockResolvedValue(blob);
    vi.mocked(get).mockResolvedValueOnce({
      statusCode: 200,
      blob: { ...blob, size: data.length, cacheControl: "private", uploadedAt: new Date() },
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(data);
          controller.close();
        },
      }),
      headers: new Headers(),
    }).mockResolvedValueOnce(null);

    expect(await blobStore.putPrivate(key, data, contentType)).toEqual({ key });
    expect(put).toHaveBeenCalledWith(key, data, expect.objectContaining({ access: "private", token, contentType }));
    expect(await blobStore.getPrivate(key)).toEqual({ data, contentType });
    expect(get).toHaveBeenCalledWith(key, { access: "private", token, useCache: false });
    await blobStore.deletePrivate([key]);
    expect(del).toHaveBeenCalledWith([key], { token });
    expect(await blobStore.getPrivate(key)).toBeNull();
  });
});
