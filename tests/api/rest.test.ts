import { hasDb } from "@/server/test-support/env";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { POST as printWebhook } from "@/app/api/fulfilment/webhook/[provider]/route";
import { GET as unknownEndpoint } from "@/app/api/[...path]/route";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import CheckoutReturnPage, { metadata as checkoutReturnMetadata } from "@/app/(site)/checkout/return/page";
import AdminPage from "@/app/admin/page";
import OrderPage from "@/app/(site)/o/[ref]/page";
import { GET as getDesigns } from "@/app/api/v1/designs/route";
import { GET as getPrices } from "@/app/api/v1/prices/route";
import { GET as getCutoffs } from "@/app/api/v1/cutoffs/route";
import { GET as getOpenApi } from "@/app/openapi.json/route";
import { POST as prepare } from "@/app/api/v1/orders/route";
import { POST as quote } from "@/app/api/v1/quotes/route";
import { GET as preview } from "@/app/api/v1/previews/[id]/route";
import { GET as status } from "@/app/api/v1/orders/[ref]/route";
import { POST as upload } from "@/app/api/v1/uploads/route";
import { GET as uploadPreview } from "@/app/api/v1/uploads/[id]/preview/route";
import { CardSchema, DesignSummarySchema, QuoteSchema, UploadResultSchema } from "@/core/schemas";
import { db } from "@/server/db/client";
import { orders, uploads } from "@/server/db/schema";
import { checkoutReturnCookie } from "@/server/orders/checkout-return";
import { insertOrder } from "@/server/orders/repo";
import { getOrderReview } from "@/server/orders/service";
import { previewUrl } from "@/server/orders/views";
import { blobStore, newBlobKey } from "@/server/storage/blob";
import { CutoffsResultSchema, PricesResultSchema } from "@/server/http/catalog";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn().mockResolvedValue(undefined),
  after: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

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
  expect(PricesResultSchema.parse(await (await getPrices()).json()).prices).toHaveLength(3);
  expect(CutoffsResultSchema.parse(await (await getCutoffs()).json()).local.map(({ provider }) => provider)).toEqual(["lob", "stannp"]);
  const document = await (await getOpenApi()).json();
  expect(document.openapi).toBe("3.1.0");
  expect(document.paths["/api/v1/orders"].post.operationId).toBe("prepare_postcard");
  expect(document.paths["/api/v1/orders/{ref}/pay"]).toBeUndefined();
  expect(JSON.stringify(document)).toContain('"enum":["a6"]');
  expect(JSON.stringify(document)).not.toMatch(/square/i);
});

it("documents the machine payment operation only while MPP is enabled", async () => {
  vi.stubEnv("MPP_ENABLED", "true");
  const document = await (await getOpenApi()).json();
  const pay = document.paths["/api/v1/orders/{ref}/pay"].post;
  expect(pay["x-payment-info"].offers).toEqual([expect.objectContaining({ protocol: "mpp", method: "stripe", intent: "charge" })]);
  expect(pay.responses["402"].headers).toHaveProperty("WWW-Authenticate");
  expect(pay.responses["200"].headers).toHaveProperty("Payment-Receipt");
  expect(pay.security).toEqual([{ mpp: [] }]);
  expect(document.components.securitySchemes.mpp).toMatchObject({ type: "http", scheme: "Payment" });
  expect(pay.description).toContain("Stripe Shared Payment Tokens");
});

it("documents the mounted print.one webhook path", async () => {
  vi.stubEnv("PRINTONE_WEBHOOK_SECRET", "webhook-fixture");
  const docs = readFileSync("docs/printone.md", "utf8");
  const example = docs.match(/`(https:\/\/sendchristmaspostcard\.com\/api\/[^`]+)`/)?.[1];
  expect(new URL(example!).pathname).toBe("/api/fulfilment/webhook/printone");
  const response = await printWebhook(new Request(example!, { method: "POST", body: "{}" }), {
    params: Promise.resolve({ provider: "printone" }),
  });
  expect(response.status).toBe(401);
});

it("returns an actionable error for an unknown API path without echoing it", async () => {
  const untrusted = "untrusted-path-fixture";
  const response = unknownEndpoint(new Request(`${origin}/api/${untrusted}`));
  expect(response.status).toBe(404);
  const body = await response.text();
  expect(body).not.toContain(untrusted);
  expect(JSON.parse(body)).toMatchObject({ field: "path", hint: expect.stringContaining("/openapi.json") });
});

describe.skipIf(!hasDb)("REST endpoints with the local rate-limit store", () => {
  it("returns a schema-valid quote and a structured problem for invalid inputs", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    const addr = ip();
    const priced = await quote(post("/api/v1/quotes", { countries: ["DE", "US"] }, addr));
    expect(priced.status).toBe(200);
    expect(QuoteSchema.parse(await priced.json()).total.amount).toBe(674);
    // Older clients may still send a currency: it is accepted and ignored.
    const legacy = await quote(post("/api/v1/quotes", { countries: ["US"], currency: "PLN" }, addr));
    expect(legacy.status).toBe(200);
    expect(QuoteSchema.parse(await legacy.json()).total).toMatchObject({ amount: 349, currency: "USD" });
    const invalid = await quote(post("/api/v1/quotes", { countries: [] }, addr));
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("content-type")).toContain("application/problem+json");
    expect(await invalid.json()).toMatchObject({ code: "validation_failed", field: "countries" });
    const square = await quote(post("/api/v1/quotes", { countries: ["DE"], format: "square" }, addr));
    expect(square.status).toBe(400);
    expect(await square.json()).toMatchObject({
      code: "validation_failed", field: "format", message: "Only A6 (148×105 mm) postcards are offered.", retryable: false,
      hint: 'Omit format or set it to "a6". Use orientation ("landscape" or "portrait") to turn the card.',
    });
  });

  it("returns order_not_found without exposing the capability in the problem response", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    const ref = `scp_test_${"9".repeat(32)}`;
    const response = await status(new Request(origin + `/api/v1/orders/${ref}`, { headers: { "x-forwarded-for": ip() } }), { params: Promise.resolve({ ref }) });
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(ref);
  });

  it("names the missing country-specific address field and the misnamed key", async () => {
    vi.stubEnv("IP_HASH_SALT", "rest-test-fixture");
    const card = { front: { type: "design", designId: "gilded-greeting" }, message: "Merry Christmas" };
    const address = { name: "Private recipient", line1: "1 Example Road", city: "Springfield", postalCode: "00000", country: "US", region: "CA" };
    const response = await prepare(post("/api/v1/orders", { mode: "test", card, recipients: [{ address }] }, ip()));
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/problem+json");
    const body = await response.json();
    expect(body).toMatchObject({
      code: "validation_failed", status: 400, field: "recipients.0.address.state",
      detail: "recipients.0.address.state is required for US addresses (2-letter state code, e.g. CA).",
      message: "recipients.0.address.state is required for US addresses (2-letter state code, e.g. CA).",
      hint: expect.stringContaining('Rename "region" to "state".'),
    });
    expect(body.hint).toContain('Unknown address keys are ignored ("region")');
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
      expect(preview.headers.get("cache-control")).toBe("private, no-store");
      expect((await sharp(Buffer.from(await preview.arrayBuffer())).metadata()).format).toBe("jpeg");
    } finally {
      await db.delete(uploads).where(eq(uploads.id, result.uploadId));
    }
  });
});


describe.skipIf(!hasDb)("order review and preview access", () => {
  it("keeps the front visible and revokes back previews when payment or cancellation is recorded", async () => {
    vi.stubEnv("PRIVATE_READ_WRITE_TOKEN", "blob-test-fixture");
    const id = crypto.randomUUID();
    const ref = `scp_test_${id.replaceAll("-", "")}`;
    const front = newBlobKey("test", "preview", "png");
    const back = newBlobKey("test", "preview", "png");
    const card = CardSchema.parse({ front: { type: "design", designId: "robin" }, message: "Christmas wishes" });
    const expiresAt = new Date(Date.now() + 60_000);
    function readImage(key: string) {
      const url = new URL(previewUrl(key));
      return preview(new Request(url), { params: Promise.resolve({ id: url.pathname.split("/").at(-1)! }) });
    }
    await insertOrder({ id, ref, card, expiresAt, mode: "test", status: "awaiting_payment", currency: "EUR", totalAmount: 325,
      payloadHash: "fixture", frontPreviewKey: front }, [{ orderId: id, index: 0, address: {
      name: "Private recipient", line1: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE",
    }, message: card.message, country: "DE", zone: "europe", unitAmount: 325, status: "pending", backPreviewKey: back }]);
    try {
      await Promise.all([front, back].map((key) => blobStore.putPrivate(key, Buffer.from("preview fixture"), "image/png")));
      expect((await getOrderReview(ref)).backs).toEqual([previewUrl(back)]);
      const params = Promise.resolve({ ref });
      const reviewPage = renderToStaticMarkup(await OrderPage({ params, searchParams: Promise.resolve({}) }));
      expect(reviewPage).toContain("Back preview for recipient 1");
      const returnPage = renderToStaticMarkup(await OrderPage({ params, searchParams: Promise.resolve({ paid: "1" }) }));
      expect(returnPage).toContain("Front preview");
      expect(returnPage).not.toContain("Back preview for recipient 1");
      expect(returnPage).toContain(`href="/o/${ref}?paid=1"`);
      const backResponse = await readImage(back);
      expect(backResponse.status).toBe(200);
      expect(backResponse.headers.get("cache-control")).toBe("private, no-store");
      expect((await readImage(front)).headers.get("cache-control")).toBe("private, no-store");
      for (const status of ["paid", "held_for_review", "submitted", "failed", "cancelled", "refunded", "expired"] as const) {
        await db.update(orders).set({ status }).where(eq(orders.id, id));
        expect((await readImage(back)).status, status).toBe(404);
        expect((await getOrderReview(ref)).backs, status).toEqual([]);
        expect((await readImage(front)).status, status).toBe(200);
      }
      await db.update(orders).set({ status: "awaiting_payment", expiresAt: new Date(0) }).where(eq(orders.id, id));
      expect((await getOrderReview(ref)).backs).toEqual([]);
      expect((await readImage(back)).status).toBe(404);
    } finally {
      await db.delete(orders).where(eq(orders.id, id));
    }
  });
});

describe.skipIf(!hasDb)("private Checkout return and fulfilment admin", () => {
  it("only links to management in the browser that prepared the Checkout order", async () => {
    const id = crypto.randomUUID();
    const ref = `scp_test_${id.replaceAll("-", "")}`;
    const sessionId = `cs_test_${id}`;
    const card = CardSchema.parse({ front: { type: "design", designId: "robin" }, message: "Christmas wishes" });
    const front = newBlobKey("test", "preview", "png");
    const back = newBlobKey("test", "preview", "png");
    await insertOrder({
      id, ref, mode: "test", card, status: "awaiting_payment", currency: "EUR", totalAmount: 325,
      expiresAt: new Date(Date.now() + 60_000), payloadHash: "fixture", frontPreviewKey: front, stripeCheckoutSessionId: sessionId,
    }, [{
      orderId: id, index: 0, address: { name: "Private recipient", line1: "Example Road", city: "Berlin", postalCode: "10115", country: "DE" },
      message: card.message, country: "DE", zone: "europe", unitAmount: 325, status: "pending", backPreviewKey: back,
    }]);
    try {
      const searchParams = Promise.resolve({ session_id: sessionId, cancelled: "1" });
      const jar = new NextRequest(origin).cookies;
      vi.mocked(cookies).mockResolvedValue(jar as unknown as Awaited<ReturnType<typeof cookies>>);
      const props = { params: Promise.resolve({}), searchParams };
      const html = renderToStaticMarkup(await CheckoutReturnPage(props));
      expect(html).toContain("Payment unconfirmed");
      expect(html).toContain("Front preview");
      expect(html).toContain("Next print date");
      for (const secret of [ref, new URL(previewUrl(back)).pathname, "Cancel order", "Manage your order"]) expect(html).not.toContain(secret);
      expect(checkoutReturnMetadata.robots).toMatchObject({ index: false, follow: false });

      jar.set(checkoutReturnCookie(ref), "1");
      await db.update(orders).set({ status: "paid", paidAt: new Date() }).where(eq(orders.id, id));
      const management = renderToStaticMarkup(await CheckoutReturnPage(props));
      expect(management).toContain("Payment confirmed");
      expect(management).toContain(`href="/o/${ref}"`);
      expect(management).not.toContain(new URL(previewUrl(back)).pathname);
    } finally { await db.delete(orders).where(eq(orders.id, id)); }
  });

  it("offers Retry and Refund for a fresh live shutdown payment and displays unallocated refunds", async () => {
    const id = crypto.randomUUID();
    const ref = `scp_live_${id.replaceAll("-", "")}`;
    const intent = "pi_admin_fixture";
    const card = CardSchema.parse({ front: { type: "design", designId: "robin" }, message: "Christmas wishes" });
    vi.stubEnv("ADMIN_TOKEN", "admin-fixture");
    vi.stubEnv("LIVE_MODE_ENABLED", "false");
    vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Basic ${Buffer.from("admin:admin-fixture").toString("base64")}` }));
    await insertOrder({
      id, ref, mode: "live", card, status: "paid", paidAt: new Date(), currency: "EUR", totalAmount: 325,
      expiresAt: new Date(Date.now() + 60_000), payloadHash: "fixture", stripePaymentIntentId: intent,
    }, [{
      orderId: id, index: 0, address: { name: "Private recipient", line1: "Example Road", city: "Berlin", postalCode: "10115", country: "DE" },
      message: card.message, country: "DE", zone: "europe", unitAmount: 325, status: "pending",
    }]);
    try {
      const searchParams = Promise.resolve({ status: "fulfilment" });
      const admin = renderToStaticMarkup(await AdminPage({ params: Promise.resolve({}), searchParams }));
      expect(admin).toContain(`href="/o/${ref}"`);
      expect(admin).toContain("Live dispatch is disabled.");
      expect(admin).toMatch(/<button[^>]*value="retry"[^>]*>Retry<\/button>/);
      expect(admin).toMatch(/<button[^>]*value="refund"[^>]*>Refund<\/button>/);
      vi.stubEnv("LIVE_MODE_ENABLED", "true");
      await db.update(orders).set({ stripeChargeRefunds: { [intent]: { amount: 125, full: false } } }).where(eq(orders.id, id));
      const refunds = renderToStaticMarkup(await AdminPage({ params: Promise.resolve({}), searchParams }));
      expect(refunds).toContain(`href="/o/${ref}"`);
      expect(refunds).toContain("Unallocated Stripe refunds €1.25");
    } finally { await db.delete(orders).where(eq(orders.id, id)); }
  });
});
