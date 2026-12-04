import { hasDb } from "@/server/test-support/env";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getDesigns } from "@/app/api/v1/designs/route";
import { GET as getPrices } from "@/app/api/v1/prices/route";
import { GET as getCutoffs } from "@/app/api/v1/cutoffs/route";
import { GET as getOpenApi } from "@/app/openapi.json/route";
import { POST as prepare } from "@/app/api/v1/orders/route";
import { POST as quote } from "@/app/api/v1/quotes/route";
import { GET as status } from "@/app/api/v1/orders/[ref]/route";
import { POST as upload } from "@/app/api/v1/uploads/route";
import { GET as uploadPreview } from "@/app/api/v1/uploads/[id]/preview/route";
import { DesignSummarySchema, QuoteSchema, UploadResultSchema } from "@/core/schemas";
import { db } from "@/server/db/client";
import { uploads } from "@/server/db/schema";
import { CutoffsResultSchema, PricesResultSchema } from "@/server/http/catalog";

vi.mock("@vercel/blob", () => {
  const contents = new Map<string, Uint8Array>();
  return {
    put: async (pathname: string, value: Uint8Array) => {
      contents.set(pathname, value);
      return { pathname };
    },
    get: async (pathname: string) => {
      const value = contents.get(pathname);
      return value ? {
        statusCode: 200, stream: new Blob([new Uint8Array(value)]).stream(), blob: { contentType: "image/jpeg" },
      } : null;
    },
  };
});

const origin = "http://localhost:3000";
const post = (path: string, value: unknown, ip: string) => new Request(origin + path, {
  method: "POST", body: JSON.stringify(value), headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
});
const ip = () => `2001:db8::${randomBytes(2).toString("hex")}:${randomBytes(2).toString("hex")}`;

afterEach(() => vi.unstubAllEnvs());

it("lists the finished artwork and links to the OpenAPI contract", async () => {
  const response = await getDesigns();
  const body = await response.json();
  expect(body.designs.map((design: unknown) => DesignSummarySchema.parse(design))).toHaveLength(15);
  expect(body.designs.some(({ id }: { id: string }) => id === "gilded-greeting")).toBe(true);
  expect(PricesResultSchema.parse(await (await getPrices()).json()).prices).toHaveLength(8);
  expect(CutoffsResultSchema.parse(await (await getCutoffs()).json()).local.map(({ provider }) => provider)).toEqual(["lob", "stannp"]);
  const document = await (await getOpenApi()).json();
  expect(document.openapi).toBe("3.1.0");
  expect(document.paths["/api/v1/orders"].post.operationId).toBe("prepare_postcard");
  expect(document.paths["/api/v1/orders/{ref}/pay"].post["x-payment-info"].offers).not.toHaveLength(0);
});

describe.skipIf(!hasDb)("REST endpoints with the local rate-limit store", () => {
  it("returns a schema-valid quote and a structured problem for invalid inputs", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    const addr = ip();
    const priced = await quote(post("/api/v1/quotes", { countries: ["DE", "US"] }, addr));
    expect(priced.status).toBe(200);
    expect(QuoteSchema.parse(await priced.json()).total.amount).toBe(675);
    const invalid = await quote(post("/api/v1/quotes", { countries: [] }, addr));
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("content-type")).toContain("application/problem+json");
    expect(await invalid.json()).toMatchObject({ code: "validation_failed", field: "countries" });
  });

  it("returns order_not_found without exposing the capability in the problem response", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    const ref = `scp_test_${"9".repeat(32)}`;
    const response = await status(new Request(origin + `/api/v1/orders/${ref}`, { headers: { "x-forwarded-for": ip() } }), { params: Promise.resolve({ ref }) });
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(ref);
  });

  it("rate limits the eleventh prepare after ten rejected inputs", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    const addr = ip();
    for (let count = 0; count < 10; count++) {
      expect((await prepare(post("/api/v1/orders", {}, addr))).status).toBe(400);
    }
    const limited = await prepare(post("/api/v1/orders", {}, addr));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("uploads a multipart photo in test mode and serves its private JPEG preview", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    vi.stubEnv("PRIVATE_READ_WRITE_TOKEN", "blob-test-fixture");
    const addr = ip();
    const picture = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#edf1af" } }).png().toBuffer();
    const body = new FormData();
    body.set("mode", "test");
    body.set("file", new File([new Uint8Array(picture)], "fixture.png", { type: "image/png" }));
    const response = await upload(new Request(origin + "/api/v1/uploads", { method: "POST", body, headers: { "x-forwarded-for": addr } }));
    expect(response.status).toBe(201);
    const result = UploadResultSchema.parse(await response.json());
    try {
      const request = new Request(result.previewUrl, { headers: { "x-forwarded-for": addr } });
      const preview = await uploadPreview(request, { params: Promise.resolve({ id: result.uploadId }) });
      expect(preview.headers.get("content-type")).toBe("image/jpeg");
      expect(preview.headers.get("cache-control")).toMatch(/^private/);
      expect((await sharp(Buffer.from(await preview.arrayBuffer())).metadata()).format).toBe("jpeg");
    } finally {
      await db.delete(uploads).where(eq(uploads.id, result.uploadId));
    }
  });
});
