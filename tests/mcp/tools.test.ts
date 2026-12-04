import { hasDb } from "@/server/test-support/env";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/mcp/route";
import { PreparedOrderSchema } from "@/core/schemas";
import { db } from "@/server/db/client";
import { orders } from "@/server/db/schema";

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
        statusCode: 200, stream: new Blob([new Uint8Array(value)]).stream(), blob: { contentType: "image/png" },
      } : null;
    },
    del: async (paths: string[]) => paths.forEach((pathname) => contents.delete(pathname)),
  };
});

vi.mock("stripe", async (original) => {
  const { default: Stripe } = await original<typeof import("stripe")>();
  return { default: class SandboxStripe extends Stripe {
    constructor(key: string) {
      super(key);
      Object.assign(this.checkout.sessions, { create: async () => ({
        id: "cs_test_mcp_fixture", status: "open", url: "https://checkout.stripe.com/c/pay/cs_test_mcp_fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }) });
    }
  } };
});

const endpoint = new URL("http://localhost:3000/mcp");
const fetchRoute: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  return request.method === "POST" ? POST(request) : request.method === "GET" ? GET(request) : DELETE(request);
};

async function connected() {
  const client = new Client({ name: "postcard-contract-test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(endpoint, { fetch: fetchRoute }));
  return client;
}

afterEach(() => vi.unstubAllEnvs());

it("lists eight annotated tools through Streamable HTTP within the schema budget", async () => {
  const client = await connected();
  try {
    const { tools } = await client.listTools();
    expect(tools.map(({ name, description }) => ({ name, description }))).toMatchSnapshot();
    expect(tools).toHaveLength(8);
    expect(tools.every(({ outputSchema }) => !!outputSchema)).toBe(true);
    expect(JSON.stringify(tools).length).toBeLessThan(28000);
    const app = await client.readResource({ uri: "ui://postcard-preview" });
    expect(app.contents[0]).toMatchObject({ mimeType: "text/html;profile=mcp-app", text: expect.stringContaining("ui/notifications/tool-result") });
  } finally { await client.close(); }
});

it("advertises output schemas the default SDK validator accepts for real results", async () => {
  const client = await connected();
  try {
    const { tools } = await client.listTools();
    const validator = new AjvJsonSchemaValidator();
    const line = {
      country: "CH", zone: "europe", unitPrice: { amount: 325, currency: "CHF", formatted: "CHF 3.25" },
      orderBy: "2026-12-15T22:59:00.000Z", estimatedDeliveryDays: [2, 4], likelyArrivesBeforeChristmas: true,
    };
    const quote = { lines: [line], total: line.unitPrice, taxIncluded: true, nextPrintRun: "2026-12-07T05:00:00.000Z", notes: [] };
    const schema = tools.find(({ name }) => name === "quote_postcard")!.outputSchema!;
    const result = validator.getValidator(schema)(quote);
    expect(result.errorMessage ?? "").toBe("");
    expect(result.valid).toBe(true);
    expect(validator.getValidator(schema)({ ...quote, lines: [{ ...line, estimatedDeliveryDays: [2, 4, 6] }] }).valid).toBe(false);
  } finally { await client.close(); }
});

it.skipIf(!hasDb)("quotes and returns an unknown-design tool error through the SDK", async () => {
  vi.stubEnv("IP_HASH_SALT", "mcp-sandbox-fixture");
  const client = await connected();
  try {
    const result = await client.callTool({ name: "quote_postcard", arguments: { countries: ["DE", "US"] } });
    expect(result.structuredContent).toMatchObject({ total: { currency: "EUR", amount: 675 } });
    const invalid = await client.callTool({ name: "prepare_postcard", arguments: {
      mode: "test", card: { front: { type: "design", designId: "missing-test-design" }, message: "Merry Christmas" },
      recipients: [{ address: { name: "Test recipient", line1: "1 Example Lane", postalCode: "10115", city: "Berlin", country: "DE" } }],
    } });
    expect(invalid.isError).toBe(true);
    expect(invalid.structuredContent).toMatchObject({ code: "unknown_design" });
  } finally { await client.close(); }
});

it.skipIf(!hasDb)("prepares an order with two JPEGs, structured previews, and a sandbox checkout link", async () => {
  vi.stubEnv("IP_HASH_SALT", "mcp-sandbox-fixture");
  vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_mcp_fixture");
  vi.stubEnv("PRIVATE_READ_WRITE_TOKEN", "blob-mcp-fixture");
  vi.stubEnv("OPENAI_API_KEY", "");
  const client = await connected();
  let ref: string | undefined;
  try {
    const result = await client.callTool({ name: "prepare_postcard", arguments: {
      mode: "test", card: { front: { type: "design", designId: "gilded-greeting" }, message: "Merry Christmas" },
      recipients: [{ address: { name: "Test recipient", line1: "1 Example Lane", postalCode: "10115", city: "Berlin", country: "DE" } }],
    } });
    const prepared = PreparedOrderSchema.parse(result.structuredContent);
    ref = prepared.order.ref;
    expect(prepared.payment.checkoutUrl).toContain("https://checkout.stripe.com/");
    expect(result._meta).toMatchObject({ ui: { resourceUri: "ui://postcard-preview" } });
    const content = result.content as Array<{ type: string; mimeType?: string; data?: string }>;
    const images = content.filter(({ type }) => type === "image");
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image.mimeType).toBe("image/jpeg");
      const { width, height } = await sharp(Buffer.from(image.data ?? "", "base64")).metadata();
      expect(Math.max(width!, height!)).toBeLessThanOrEqual(800);
    }
  } finally {
    await client.close();
    if (ref) await db.delete(orders).where(eq(orders.ref, ref));
  }
});
