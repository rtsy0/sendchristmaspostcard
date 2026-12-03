import { hasPrivateBlob } from "@/server/test-support/env";
import { describe, expect, it } from "vitest";
import { assertValidKey, blobStore, createMemoryBlobStore, newBlobKey } from "./blob";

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

describe.skipIf(!hasPrivateBlob)("vercel private blob store", () => {
  it("round-trips a private blob, returns null when missing, deletes", async () => {
    const key = newBlobKey("test", "itest", "bin");
    const data = Buffer.from(`hello ${key}`);
    expect(await blobStore.putPrivate(key, data, "application/octet-stream")).toEqual({ key });
    const got = await blobStore.getPrivate(key);
    expect(got?.data.equals(data)).toBe(true);
    expect(got?.contentType).toBe("application/octet-stream");
    await blobStore.deletePrivate([key]);
    expect(await blobStore.getPrivate(key)).toBeNull();
    expect(await blobStore.getPrivate(newBlobKey("test", "itest", "bin"))).toBeNull();
  });
});
