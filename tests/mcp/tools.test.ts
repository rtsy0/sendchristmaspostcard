import { hasDb } from "@/server/test-support/env";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as restPrepare } from "@/app/api/v1/orders/route";
import { GET as restStatus } from "@/app/api/v1/orders/[ref]/route";
import { GET as hostedCheckout } from "@/app/(site)/checkout/[token]/route";
import { DELETE, GET, POST } from "@/app/mcp/route";
import { PreparedOrderSchema } from "@/core/schemas";
import { SITE_URL } from "@/lib/site";
import { db } from "@/server/db/client";
import { orders } from "@/server/db/schema";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: vi.fn(),
}));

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
      Object.assign(this.checkout.sessions, {
        create: async () => ({
          id: "cs_test_mcp_fixture", status: "open", url: "https://checkout.stripe.com/c/pay/cs_test_mcp_fixture#fixture",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        }),
        retrieve: async () => ({ status: "open" }),
      });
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

it("lists seven annotated tools through Streamable HTTP within the schema budget", async () => {
  vi.stubEnv("MPP_ENABLED", "false");
  const client = await connected();
  try {
    const { tools } = await client.listTools();
    expect(tools.map(({ name, description }) => ({ name, description }))).toMatchSnapshot();
    expect(tools).toHaveLength(7);
    expect(tools.map(({ name }) => name)).not.toContain("pay_with_mpp");
    expect(tools.find(({ name }) => name === "upload_photo")?.annotations).toMatchObject({ readOnlyHint: false, openWorldHint: true });
    expect(tools.find(({ name }) => name === "get_order_status")?.annotations)
      .toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });
    expect(tools.every(({ outputSchema }) => !!outputSchema)).toBe(true);
    expect(JSON.stringify(tools).length).toBeLessThan(28000);
    type JsonSchema = { enum?: unknown[]; default?: unknown; properties?: Record<string, JsonSchema> };
    const schemaOf = (name: string) => tools.find((tool) => tool.name === name)!.inputSchema as JsonSchema;
    expect(schemaOf("prepare_postcard").properties?.card.properties?.format).toMatchObject({ enum: ["a6"], default: "a6" });
    expect(schemaOf("quote_postcard").properties?.format.enum).toEqual(["a6"]);
    expect(JSON.stringify(tools)).not.toMatch(/square/i);
    const app = await client.readResource({ uri: "ui://postcard-preview" });
    expect(app.contents[0]).toMatchObject({ mimeType: "text/html;profile=mcp-app", text: expect.stringContaining("ui/notifications/tool-result") });
  } finally { await client.close(); }
});

it("offers no currency input and states how the currency is chosen", async () => {
  const client = await connected();
  try {
    const { tools } = await client.listTools();
    for (const name of ["quote_postcard", "prepare_postcard"]) {
      const tool = tools.find((entry) => entry.name === name)!;
      expect(Object.keys(tool.inputSchema.properties ?? {}), name).not.toContain("currency");
    }
    const quote = tools.find(({ name }) => name === "quote_postcard")!;
    expect(quote.description).toContain("USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR");
    expect(quote.description).not.toMatch(/and a currency/);
    expect(client.getInstructions()).toContain("The currency follows the destinations");
    expect(client.getInstructions()).toContain("asks the payer for an email");
  } finally { await client.close(); }
});

it("lists pay_with_mpp as an open-world, destructive write only when machine payments are enabled", async () => {
  vi.stubEnv("MPP_ENABLED", "true");
  const client = await connected();
  try {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(8);
    expect(tools.find(({ name }) => name === "pay_with_mpp")?.annotations).toEqual({
      readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true,
    });
  } finally { await client.close(); }
});

it("advertises output schemas the default SDK validator accepts for real results", async () => {
  const client = await connected();
  try {
    const { tools } = await client.listTools();
    const validator = new AjvJsonSchemaValidator();
    const line = {
      country: "CH", zone: "europe", unitPrice: { amount: 350, currency: "CHF", formatted: "CHF 3.50" },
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
    expect(result.structuredContent).toMatchObject({ total: { currency: "EUR", amount: 674 } });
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
    expect(prepared.payment.checkoutUrl).toBe(`${SITE_URL}/checkout/cs_test_mcp_fixture`);
    const checkout = await client.callTool({ name: "get_checkout_link", arguments: { ref } });
    expect(checkout.structuredContent).toMatchObject({ checkoutUrl: prepared.payment.checkoutUrl });

    const request = new Request(prepared.payment.checkoutUrl);
    const redirect = await hostedCheckout(request, { params: Promise.resolve({ token: "cs_test_mcp_fixture" }) });
    expect(redirect.status).toBe(303);
    expect(redirect.headers.get("location")).toBe("https://checkout.stripe.com/c/pay/cs_test_mcp_fixture#fixture");
    expect(redirect.headers.get("cache-control")).toBe("no-store");
    expect(redirect.headers.get("referrer-policy")).toBe("no-referrer");
    expect(redirect.headers.get("x-robots-tag")).toContain("noindex");
    expect(await redirect.text()).toBe("");

    await db.update(orders).set({ stripeCheckoutExpiresAt: new Date(0) }).where(eq(orders.ref, ref));
    const expired = await hostedCheckout(request, { params: Promise.resolve({ token: "cs_test_mcp_fixture" }) });
    expect(expired.status).toBe(410);
    expect(expired.headers.has("location")).toBe(false);
    expect(await expired.text()).toContain("ask the person or agent who prepared the postcard for a new link");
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


describe.skipIf(!hasDb)("shared REST and MCP errors", () => {
  const card = { front: { type: "design", designId: "gilded-greeting" }, message: "Merry Christmas" };
  const recipients = [{ address: { name: "Private recipient", line1: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE" } }];
  const origin = "http://localhost:3000";

  it.each([
    { args: { card, recipients }, expected: { code: "validation_failed", field: "mode",
      message: 'Set mode to "test" (free sandbox, never printed) or "live".',
      hint: 'Set mode to "test" (free sandbox, never printed) or "live".' } },
    { args: { mode: "test", card: { ...card, message: "x".repeat(601) }, recipients }, expected: { code: "message_too_long",
      field: "card.message", hint: "Shorten card.message to 600 characters or fewer" } },
    { args: { mode: "test", card, recipients: [{ ...recipients[0], message: "x".repeat(601) }] }, expected: { code: "message_too_long",
      field: "recipients.0.message", hint: "Shorten recipients.0.message to 600 characters or fewer" } },
    { args: { mode: "test", card: { ...card, format: "square" }, recipients }, expected: { code: "validation_failed", field: "card.format",
      message: "Only A6 (148×105 mm) postcards are offered.", hint: expect.stringContaining('set it to "a6"') } },
    { args: { mode: "test", card, recipients: [{ address: { ...recipients[0].address, city: "Springfield", postalCode: "00000", country: "US", region: "CA" } }] },
      expected: { code: "validation_failed", field: "recipients.0.address.state",
        message: "recipients.0.address.state is required for US addresses (2-letter state code, e.g. CA).",
        hint: expect.stringContaining('Rename "region" to "state".') } },
    { args: { mode: "test", card, recipients: [{ address: { name: "Private recipient", street: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE" } }] },
      expected: { code: "validation_failed", field: "recipients.0.address.line1",
        message: "recipients.0.address.line1 is required (street and house number).",
        hint: expect.stringContaining('Rename "street" to "line1".') } },
  ])("gives actionable guidance for invalid $expected.field", async ({ args, expected }) => {
    vi.stubEnv("IP_HASH_SALT", "agent-errors-fixture");
    const client = await connected();
    try {
      const rest = await restPrepare(new Request(`${origin}/api/v1/orders`, {
        method: "POST", body: JSON.stringify(args), headers: { "x-forwarded-for": "192.0.2.3" },
      }));
      const body = await rest.json();
      const mcp = await client.callTool({ name: "prepare_postcard", arguments: args });
      expect(body).toMatchObject(expected);
      expect(mcp.isError).toBe(true);
      expect(mcp.structuredContent).toEqual({ code: body.code, message: body.message, field: body.field, hint: body.hint, retryable: body.retryable });
    } finally { await client.close(); }
  });

  it("points callers to prepare_postcard for an unknown order ref", async () => {
    vi.stubEnv("IP_HASH_SALT", "agent-errors-fixture");
    const client = await connected();
    try {
      const ref = `scp_test_${"7".repeat(32)}`;
      const response = await restStatus(new Request(`${origin}/api/v1/orders/${ref}`), { params: Promise.resolve({ ref }) });
      const body = await response.json();
      const mcp = await client.callTool({ name: "get_order_status", arguments: { ref } });
      expect(response.status).toBe(404);
      expect(body).toMatchObject({ code: "order_not_found", hint: "Use the exact order.ref returned by prepare_postcard." });
      expect(mcp.isError).toBe(true);
      expect(mcp.structuredContent).toMatchObject({ code: body.code, message: body.message, hint: body.hint });
    } finally { await client.close(); }
  });
});
