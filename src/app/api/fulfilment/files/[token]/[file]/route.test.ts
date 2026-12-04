import { afterEach, describe, expect, it, vi } from "vitest";
import { png } from "@/server/fulfillment/test-helpers";

const blobs = new Map<string, Buffer>();
vi.mock("@/server/storage/blob", () => ({
  blobStore: { getPrivate: async (key: string) => (blobs.has(key) ? { data: blobs.get(key)!, contentType: "image/png" } : null) },
}));

const { GET } = await import("./route");
const { signPrintFileUrl } = await import("@/server/fulfillment/print-files");

const SECRET = "print-file-url-secret-for-tests-0123456789";
const FILE = { name: `scp-${"1".repeat(24)}-0-front-${"2".repeat(12)}.png`, blobKey: `live/print/${"c".repeat(32)}.png`, format: "square" as const };

async function get(url: string) {
  const [token, file] = new URL(url).pathname.split("/").slice(-2);
  return GET(new Request(url), { params: Promise.resolve({ token, file }) });
}

describe("GET /api/fulfilment/files/[token]/[file]", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    blobs.clear();
  });

  it("serves a signed print file from private storage with PRINT_FILE_URL_SECRET", async () => {
    vi.stubEnv("PRINT_FILE_URL_SECRET", SECRET);
    blobs.set(FILE.blobKey, await png(1843, 1843));
    const res = await get(signPrintFileUrl(FILE, { secret: SECRET, siteUrl: "https://sendchristmaspostcard.com" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("is 404 for a URL signed with another secret and 503 when the secret is unset", async () => {
    blobs.set(FILE.blobKey, await png(1843, 1843));
    const url = signPrintFileUrl(FILE, { secret: `${SECRET}-other`, siteUrl: "https://sendchristmaspostcard.com" });
    vi.stubEnv("PRINT_FILE_URL_SECRET", SECRET);
    expect((await get(url)).status).toBe(404);
    vi.stubEnv("PRINT_FILE_URL_SECRET", "");
    expect((await get(url)).status).toBe(503);
  });
});
