import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { PRINT_FILE_URL_TTL_MS, servePrintFile, signPrintFileUrl, verifyPrintFile, type PrintFile } from "./print-files";
import { png } from "./test-helpers";

const SECRET = "print-file-url-secret-for-tests-0123456789";
const SITE = "https://sendchristmaspostcard.com";
const NOW = new Date("2026-12-10T12:00:00Z");
const FILE: PrintFile = { name: `scp-${"1".repeat(24)}-0-back-${"2".repeat(12)}.png`, blobKey: `live/print/${"a".repeat(32)}.png`, format: "a6" };

const sign = (file = FILE, now = NOW) => signPrintFileUrl(file, { secret: SECRET, siteUrl: `${SITE}/`, now });
function parts(url: string) {
  const segments = new URL(url).pathname.split("/");
  return { token: segments.at(-2)!, name: segments.at(-1)! };
}

describe("print file URLs", () => {
  it("signs an absolute, path-only URL that verifies back to the same file", () => {
    const url = sign();
    expect(url).toMatch(/^https:\/\/sendchristmaspostcard\.com\/api\/fulfilment\/files\/a6\.live\.a{32}\.\d+\.[A-Za-z0-9_-]{43}\/scp-1{24}-0-back-2{12}\.png$/);
    expect(url).not.toMatch(/[&=?#]/); // nothing Handlebars would escape
    const { token, name } = parts(url);
    expect(verifyPrintFile(token, name, { secret: SECRET, now: NOW })).toEqual(FILE);
  });

  it("expires after 30 days", () => {
    const { token, name } = parts(sign());
    expect(verifyPrintFile(token, name, { secret: SECRET, now: new Date(NOW.getTime() + PRINT_FILE_URL_TTL_MS - 1000) })).toEqual(FILE);
    expect(verifyPrintFile(token, name, { secret: SECRET, now: new Date(NOW.getTime() + PRINT_FILE_URL_TTL_MS) })).toBeNull();
  });

  it("rejects any tampering: another blob, format, expiry, name, signature or secret", () => {
    const { token, name } = parts(sign());
    const [format, mode, id, exp, sig] = token.split(".");
    const forged = [
      [[format, mode, "b".repeat(32), exp, sig].join("."), name],
      [["square", mode, id, exp, sig].join("."), name],
      [[format, "test", id, exp, sig].join("."), name],
      [[format, mode, id, String(Number(exp) + 86_400), sig].join("."), name],
      [[format, mode, id, exp, `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`].join("."), name],
      [token, name.replace("-0-back-", "-1-back-")],
      [token, name.replace(".png", ".jpg")],
      [token, "../../etc/passwd"],
      ["garbage", name],
    ];
    for (const [t, n] of forged) expect(verifyPrintFile(t, n, { secret: SECRET, now: NOW })).toBeNull();
    expect(verifyPrintFile(token, name, { secret: `${SECRET}x`, now: NOW })).toBeNull();
    expect(verifyPrintFile(token, name, { secret: undefined, now: NOW })).toBeNull();
  });

  it("refuses to sign without a usable secret (retryable, names the env var) or for an unexpected key or name", () => {
    for (const secret of [undefined, " ", "too-short"]) {
      expect(() => signPrintFileUrl(FILE, { secret, siteUrl: SITE })).toThrowError(expect.objectContaining({
        code: "fulfilment_error",
        opts: expect.objectContaining({ retryable: true, hint: expect.stringContaining("PRINT_FILE_URL_SECRET") }),
      }));
    }
    for (const bad of [{ ...FILE, blobKey: "live/uploads/x.png" }, { ...FILE, blobKey: "print/front.png" }, { ...FILE, name: "holiday.png" }]) {
      expect(() => signPrintFileUrl(bad, { secret: SECRET, siteUrl: SITE })).toThrowError(expect.objectContaining({ opts: expect.objectContaining({ retryable: false }) }));
    }
  });
});

describe("servePrintFile", () => {
  async function serve(url: string, opts: { secret?: string; blob?: Buffer | null | Error; now?: Date } = {}) {
    const { token, name } = parts(url);
    const reads: string[] = [];
    const res = await servePrintFile(token, name, {
      secret: "secret" in opts ? opts.secret : SECRET,
      now: opts.now ?? NOW,
      readBlob: async (key) => {
        reads.push(key);
        if (opts.blob instanceof Error) throw opts.blob;
        return opts.blob === undefined ? png(1819, 1311) : opts.blob;
      },
    });
    return { res, reads };
  }

  it("serves the prepared artwork privately, never cached or indexed", async () => {
    const { res, reads } = await serve(sign());
    expect(res.status).toBe(200);
    expect(reads).toEqual([FILE.blobKey]);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([1819, 1311]);
    expect(Number(res.headers.get("content-length"))).toBeLessThanOrEqual(4 * 1024 * 1024);
  });

  it("rotates a portrait A6 front, as the adapter's validation did", async () => {
    const front = { ...FILE, name: FILE.name.replace("-back-", "-front-") };
    const { res } = await serve(sign(front), { blob: await png(1311, 1819) });
    const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([1819, 1311]);
  });

  it("answers 404 without reading storage for a bad or expired signature", async () => {
    const url = sign();
    const tampered = await serve(url.replace(".live.a", ".live.b"));
    expect(tampered.res.status).toBe(404);
    expect(tampered.reads).toHaveLength(0);
    expect(tampered.res.headers.get("cache-control")).toBe("private, no-store");
    const expired = await serve(url, { now: new Date(NOW.getTime() + PRINT_FILE_URL_TTL_MS + 1) });
    expect(expired.res.status).toBe(404);
    expect(expired.reads).toHaveLength(0);
  });

  it("answers 404 once the render is gone, 503 on a storage error or a missing secret, 500 on unusable artwork", async () => {
    expect((await serve(sign(), { blob: null })).res.status).toBe(404);
    expect((await serve(sign(), { blob: new Error("blob down") })).res.status).toBe(503);
    const unset = await serve(sign(), { secret: undefined });
    expect(unset.res.status).toBe(503);
    expect(unset.reads).toHaveLength(0);
    expect((await serve(sign(), { blob: Buffer.from("not an image") })).res.status).toBe(500);
  });
});
