import { hasDb } from "@/server/test-support/env";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as restStatus } from "@/app/api/v1/orders/[ref]/route";
import { POST as restPrepare } from "@/app/api/v1/orders/route";
import { POST as restQuote } from "@/app/api/v1/quotes/route";
import { POST as restUpload } from "@/app/api/v1/uploads/route";
import { DELETE, GET, POST } from "@/app/mcp/route";
import { CardSchema } from "@/core/schemas";
import { db } from "@/server/db/client";
import { orders } from "@/server/db/schema";
import { insertOrder } from "@/server/orders/repo";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: vi.fn(),
}));

const origin = "http://localhost:3000";
const card = { front: { type: "design", designId: "gilded-greeting" }, message: "Merry Christmas" };
const recipients = [{ address: { name: "Private recipient", line1: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE" } }];
const message = "Test mode is not available on sendchristmaspostcard.com.";
const hint = 'Use mode "live". Nothing is charged until the person pays on the checkout page, and orders can be cancelled before printing.';
const post = (path: string, value: unknown, ip: string) => new Request(origin + path, {
  method: "POST", body: JSON.stringify(value), headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
});

const fetchRoute: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  return request.method === "POST" ? POST(request) : request.method === "GET" ? GET(request) : DELETE(request);
};
async function connected() {
  const client = new Client({ name: "production-mode-test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { fetch: fetchRoute }));
  return client;
}

afterEach(() => vi.unstubAllEnvs());

describe.skipIf(!hasDb)("test mode on production", () => {
  it("refuses mode test on REST prepare, quote and upload", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("IP_HASH_SALT", "production-mode-fixture");
    const prepared = await restPrepare(post("/api/v1/orders", { mode: "test", card, recipients }, "192.0.2.41"));
    expect(prepared.status).toBe(400);
    expect(await prepared.json()).toMatchObject({ code: "validation_failed", field: "mode", message, hint });
    const quoted = await restQuote(post("/api/v1/quotes", { countries: ["DE"], mode: "test" }, "192.0.2.42"));
    expect(quoted.status).toBe(400);
    expect(await quoted.json()).toMatchObject({ field: "mode", message, hint });
    const form = new FormData();
    form.set("mode", "test");
    form.set("file", new File([new Uint8Array([1, 2, 3])], "x.png", { type: "image/png" }));
    const uploaded = await restUpload(new Request(`${origin}/api/v1/uploads`, { method: "POST", body: form, headers: { "x-forwarded-for": "192.0.2.43" } }));
    expect(uploaded.status).toBe(400);
    expect(await uploaded.json()).toMatchObject({ field: "mode", message });
  });

  it("still quotes without a mode", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("IP_HASH_SALT", "production-mode-fixture");
    const response = await restQuote(post("/api/v1/quotes", { countries: ["DE"] }, "192.0.2.44"));
    expect(response.status).toBe(200);
  });

  it("returns the same tool error from MCP prepare_postcard, quote_postcard and upload_photo", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("IP_HASH_SALT", "production-mode-fixture");
    const client = await connected();
    try {
      const prepare = await client.callTool({ name: "prepare_postcard", arguments: { mode: "test", card, recipients } });
      expect(prepare.isError).toBe(true);
      expect(prepare.structuredContent).toMatchObject({ code: "validation_failed", field: "mode", message, hint });
      const quote = await client.callTool({ name: "quote_postcard", arguments: { countries: ["DE"], mode: "test" } });
      expect(quote.isError).toBe(true);
      expect(quote.structuredContent).toMatchObject({ message, hint });
      const upload = await client.callTool({ name: "upload_photo", arguments: { mode: "test", source: { type: "url", url: "https://example.com/p.jpg" } } });
      expect(upload.isError).toBe(true);
      expect(upload.structuredContent).toMatchObject({ message });
    } finally { await client.close(); }
  });

  it("still reads the status of an existing test order", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("IP_HASH_SALT", "production-mode-fixture");
    const id = crypto.randomUUID();
    const ref = `scp_test_${id.replaceAll("-", "")}`;
    const parsed = CardSchema.parse({ front: { type: "design", designId: "robin" }, message: "Christmas wishes" });
    await insertOrder({ id, ref, card: parsed, expiresAt: new Date(Date.now() + 60_000), mode: "test", status: "awaiting_payment", currency: "EUR", totalAmount: 325,
      payloadHash: "fixture" }, [{ orderId: id, index: 0, address: recipients[0].address, message: parsed.message, country: "DE", zone: "europe", unitAmount: 325, status: "pending" }]);
    try {
      const response = await restStatus(new Request(`${origin}/api/v1/orders/${ref}`, { headers: { "x-forwarded-for": "192.0.2.45" } }), { params: Promise.resolve({ ref }) });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ ref, mode: "test" });
      const client = await connected();
      try {
        const status = await client.callTool({ name: "get_order_status", arguments: { ref } });
        expect(status.isError).toBeFalsy();
      } finally { await client.close(); }
    } finally {
      await db.delete(orders).where(eq(orders.id, id));
    }
  });

  it("keeps test mode working on previews", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("IP_HASH_SALT", "production-mode-fixture");
    const missingDesign = { ...card, front: { type: "design", designId: "missing-test-design" } };
    const response = await restPrepare(post("/api/v1/orders", { mode: "test", card: missingDesign, recipients }, "192.0.2.46"));
    expect(await response.json()).toMatchObject({ code: "unknown_design" });
    const quoted = await restQuote(post("/api/v1/quotes", { countries: ["DE"], mode: "test" }, "192.0.2.47"));
    expect(quoted.status).toBe(200);
  });
});
