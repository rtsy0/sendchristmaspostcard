import { createHmac } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AppError, type FulfilmentOrder } from "@/server/contracts";
import {
  billingIdFor,
  createPrintOneProvider,
  createPrintoneWebhookHandler,
  mapPrintOneStatus,
  toPrintOneAddress,
} from "./printone";
import { fakeFetch, json, png, type RecordedCall } from "./test-helpers";

const REF = "scp_live_abcdef0123456789abcdef0123456789";

function order(overrides: Partial<FulfilmentOrder> = {}): FulfilmentOrder {
  return {
    ref: REF,
    mode: "live",
    format: "a6",
    orientation: "landscape",
    printProfile: "printone_a6",
    items: [
      {
        recipientIndex: 0,
        address: { name: "Anna Kowalska", line1: "Kerkstraat 1", line2: "2nd floor", postalCode: "1234 AB", city: "Amsterdam", country: "NL" },
        frontKey: "print/front.png",
        backKey: "print/back-0.png",
      },
      {
        recipientIndex: 1,
        address: { name: "John Smith", line1: "1 Main St", postalCode: "62701", city: "Springfield", state: "IL", country: "US" },
        frontKey: "print/front.png",
        backKey: "print/back-1.png",
      },
    ],
    ...overrides,
  };
}

function printOneOrder(id: string, status = "order_created", extra: Record<string, unknown> = {}) {
  return { id, status, friendlyStatus: "Processing", errors: [], warnings: [], mergeVariables: {}, ...extra };
}

async function blobs(map: Record<string, Buffer>) {
  return async (key: string) => {
    const b = map[key];
    if (!b) throw new Error(`no blob ${key}`);
    return b;
  };
}

async function a6Blobs() {
  return blobs({
    "print/front.png": await png(1819, 1311),
    "print/back-0.png": await png(1819, 1311, { r: 255, g: 255, b: 255 }),
    "print/back-1.png": await png(1819, 1311, { r: 250, g: 250, b: 250 }),
  });
}

/** Happy-path print.one double: no existing orders, uploads echo their filename, creates succeed. */
function happyRoutes(extra: Record<string, (c: RecordedCall) => Response | Promise<Response>> = {}) {
  let n = 0;
  let f = 0;
  return {
    "GET /v2/orders": () => json(200, { data: [], total: 0, page: 1, pageSize: 200, pages: 0 }),
    "POST /v2/customfiles": async (c: RecordedCall) => {
      const file = (c.body as FormData).get("file") as File;
      f += 1;
      return json(201, { id: `file_${f}`, fileName: file.name, fileExtension: "png", size: file.size, metadata: {}, companyId: "c", createdAt: "" });
    },
    "POST /v2/orders": () => {
      n += 1;
      return json(201, printOneOrder(`ord_${n}`));
    },
    ...extra,
  };
}

it("finds a postcard after a lost response using its billing reference and recipient index", async () => {
  const submitted = printOneOrder("order_recovered", "order_created", { mergeVariables: { back: "scp-fixture-0-back-hash.png" } });
  const { fetch, calls } = fakeFetch({ "GET /v2/orders": () => json(200, { data: [submitted], total: 1 }) });
  const provider = createPrintOneProvider({ apiKey: "fixture", mode: "test", readBlob: async () => Buffer.alloc(0), fetch });
  const ref = "scp_test_fixture";
  const dispatchedAt = new Date();
  await expect(provider.lookupSubmission({ mode: "test", ref, index: 0, dispatchedAt, now: dispatchedAt }))
    .resolves.toMatchObject({ providerOrderId: "order_recovered", status: "submitted" });
  expect(calls[0].url.searchParams.get("filter.billingId")).toBe(`$eq:${billingIdFor("test", ref)}`);
});

describe("print.one provider: submit", () => {
  it("builds the correct requests (auth, template, sizes, address mapping, our ref) and returns submitted ids", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const provider = createPrintOneProvider({
      apiKey: "test_key_123",
      mode: "live",
      readBlob: await a6Blobs(),
      fetch,
      templateIds: { a6: "tmpl_a6" },
    });

    const result = await provider.submit(order());

    expect(result).toEqual([
      { recipientIndex: 0, providerOrderId: "ord_1", status: "submitted", raw: "order_created" },
      { recipientIndex: 1, providerOrderId: "ord_2", status: "submitted", raw: "order_created" },
    ]);
    for (const c of calls) {
      expect(c.url.origin).toBe("https://api.print.one");
      expect(c.headers.get("x-api-key")).toBe("test_key_123");
    }

    // Idempotency lookup by our (hashed) ref before creating anything.
    const lookup = calls[0];
    expect(lookup.method).toBe("GET");
    expect(lookup.url.pathname).toBe("/v2/orders");
    expect(lookup.url.searchParams.get("filter.billingId")).toBe(`$eq:${billingIdFor("live", REF)}`);

    // Shared front uploaded once, plus one back per recipient, at print.one's exact A6 pixel size.
    const uploads = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/customfiles");
    expect(uploads).toHaveLength(3);
    for (const u of uploads) {
      const file = (u.body as FormData).get("file") as File;
      const meta = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
      expect([meta.width, meta.height]).toEqual([1819, 1311]);
      expect(file.name).toMatch(/^scp-[0-9a-f]+-(front|\d+-back)-[0-9a-f]{12}\.(png|jpg)$/);
      expect(file.name).not.toContain(REF);
    }

    const creates = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/orders");
    expect(creates).toHaveLength(2);
    const body0 = creates[0].body as Record<string, unknown>;
    expect(body0).toMatchObject({
      templateId: "tmpl_a6",
      finish: "GLOSSY",
      billingId: billingIdFor("live", REF),
      recipient: {
        name: "Anna Kowalska",
        address: "Kerkstraat 1",
        addressLine2: "2nd floor",
        postalCode: "1234 AB",
        city: "Amsterdam",
        country: "NL",
      },
    });
    const mv0 = body0.mergeVariables as Record<string, string>;
    expect(mv0.front).toMatch(/-front-/);
    expect(mv0.back).toMatch(/-0-back-/);
    const mv1 = (creates[1].body as Record<string, unknown>).mergeVariables as Record<string, string>;
    expect(mv1.front).toBe(mv0.front);
    expect(mv1.back).toMatch(/-1-back-/);
    expect((creates[1].body as Record<string, unknown>).recipient).toMatchObject({ city: "Springfield IL", country: "US" });
    expect(creates[0].headers.get("idempotency-key")).toBe(`${billingIdFor("live", REF)}-0-a0`);
    expect(creates[1].headers.get("idempotency-key")).toBe(`${billingIdFor("live", REF)}-1-a0`);
    expect(JSON.stringify(creates.map((c) => c.body))).not.toContain(REF);
  });

  it("creates the full-bleed template once when no template id is configured", async () => {
    const { fetch, calls } = fakeFetch(
      happyRoutes({
        "GET /v2/templates": () => json(200, { data: [] }),
        "POST /v2/templates": () => json(201, { id: "tmpl_new", name: "x", format: "POSTCARD_A6", pages: [] }),
      }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch });
    await provider.submit(order());
    await provider.submit(order({ ref: "scp_live_other" }));

    const created = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/templates");
    expect(created).toHaveLength(1);
    const body = created[0].body as { format: string; pages: Array<{ content: string }> };
    expect(body.format).toBe("POSTCARD_A6");
    expect(body.pages).toHaveLength(2);
    expect(body.pages[0].content).toContain("{{{file front}}}");
    expect(body.pages[1].content).toContain("{{{file back}}}");
    const orders = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/orders");
    expect((orders[0].body as { templateId: string }).templateId).toBe("tmpl_new");
  });

  it("reuses an existing template found by name", async () => {
    const { fetch, calls } = fakeFetch(
      happyRoutes({
        "GET /v2/templates": () => json(200, { data: [{ id: "tmpl_existing", name: "scp-fullbleed-a6-v1", format: "POSTCARD_A6" }] }),
      }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch });
    await provider.submit(order());
    expect(calls.some((c) => c.method === "POST" && c.url.pathname === "/v2/templates")).toBe(false);
    const orders = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/orders");
    expect((orders[0].body as { templateId: string }).templateId).toBe("tmpl_existing");
  });

  it("maps a 4xx address error to AppError(address_invalid)", async () => {
    const { fetch } = fakeFetch(
      happyRoutes({
        "POST /v2/orders": () => json(400, { statusCode: 400, message: ["recipient.postalCode is not a valid postal code"] }),
      }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    const err = await provider.submit(order()).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe("address_invalid");
    expect(err.opts.field).toBe("recipients.0.address");
  });

  it("maps a v3-style 10004 error code to address_invalid", async () => {
    const { fetch } = fakeFetch(
      happyRoutes({ "POST /v2/orders": () => json(422, { status: 422, code: "10004", message: "Invalid recipient", uri: "/v2/orders" }) }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    await expect(provider.submit(order())).rejects.toMatchObject({ code: "address_invalid" });
  });

  it("maps other 4xx and 5xx errors to fulfilment_error (5xx retryable)", async () => {
    const bad = fakeFetch(happyRoutes({ "POST /v2/orders": () => json(400, { statusCode: 400, message: ["templateId must be a string"] }) }));
    const p1 = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch: bad.fetch, templateIds: { a6: "t" } });
    await expect(p1.submit(order())).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable: false } });

    const down = fakeFetch(happyRoutes({ "POST /v2/orders": () => json(503, { message: "down" }) }));
    const p2 = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch: down.fetch, templateIds: { a6: "t" } });
    await expect(p2.submit(order())).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable: true } });
  });

  it("re-submitting an already-created ref returns the existing ids without uploads or a POST", async () => {
    const billingId = billingIdFor("live", REF);
    const { fetch, calls } = fakeFetch({
      "GET /v2/orders": () =>
        json(200, {
          data: [
            printOneOrder("ord_b", "order_pdf_delivered", { billingId, mergeVariables: { front: "scp-x-front-aaaaaaaaaaaa.png", back: `scp-x-1-back-bbbbbbbbbbbb.png` } }),
            printOneOrder("ord_a", "order_scheduled", { billingId, mergeVariables: { front: "scp-x-front-aaaaaaaaaaaa.png", back: `scp-x-0-back-cccccccccccc.png` } }),
          ],
        }),
    });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    const result = await provider.submit(order());
    expect(result).toEqual([
      { recipientIndex: 0, providerOrderId: "ord_a", status: "submitted", raw: "order_scheduled" },
      { recipientIndex: 1, providerOrderId: "ord_b", status: "printed", raw: "order_pdf_delivered" },
    ]);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("only creates the missing recipients of a partially submitted order", async () => {
    const billingId = billingIdFor("live", REF);
    const { fetch, calls } = fakeFetch(
      happyRoutes({
        "GET /v2/orders": () =>
          json(200, { data: [printOneOrder("ord_a", "order_created", { billingId, mergeVariables: { front: "f", back: "scp-x-0-back-cccccccccccc.png" } })] }),
      }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    const result = await provider.submit(order());
    expect(result.map((r) => r.providerOrderId)).toEqual(["ord_a", "ord_1"]);
    const creates = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/orders");
    expect(creates).toHaveLength(1);
    expect(((creates[0].body as Record<string, unknown>).mergeVariables as Record<string, string>).back).toMatch(/-1-back-/);
  });

  it("re-creates a recipient whose earlier print.one order failed, with a fresh idempotency key", async () => {
    const billingId = billingIdFor("live", REF);
    const { fetch, calls } = fakeFetch(
      happyRoutes({
        "GET /v2/orders": () =>
          json(200, {
            data: [
              printOneOrder("ord_failed", "order_failed", { billingId, mergeVariables: { back: "scp-x-0-back-cccccccccccc.png" } }),
              printOneOrder("ord_ok", "order_created", { billingId, mergeVariables: { back: "scp-x-1-back-cccccccccccc.png" } }),
            ],
          }),
      }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    const result = await provider.submit(order());
    expect(result.map((r) => r.providerOrderId)).toEqual(["ord_1", "ord_ok"]);
    const creates = calls.filter((c) => c.method === "POST" && c.url.pathname === "/v2/orders");
    expect(creates[0].headers.get("idempotency-key")).toBe(`${billingId}-0-a1`);
  });

  it("never resubmits a cancelled recipient", async () => {
    const billingId = billingIdFor("live", REF);
    const { fetch, calls } = fakeFetch(
      happyRoutes({
        "GET /v2/orders": () =>
          json(200, { data: [printOneOrder("ord_c", "order_cancelled", { billingId, mergeVariables: { back: "scp-x-0-back-c.png" } })] }),
      }),
    );
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    const result = await provider.submit(order({ items: order().items.slice(0, 1) }));
    expect(result).toEqual([{ recipientIndex: 0, providerOrderId: "ord_c", status: "cancelled", raw: "order_cancelled" }]);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("refuses an order whose mode differs from the provider's key mode", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    await expect(provider.submit(order({ mode: "test" }))).rejects.toMatchObject({ code: "fulfilment_error" });
    expect(calls).toHaveLength(0);
  });

  it("refuses a test order even when the adapter was directly given a test-labelled key", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const provider = createPrintOneProvider({ apiKey: "live_fixture", mode: "test", readBlob: await a6Blobs(), fetch, templateIds: { a6: "t" } });
    await expect(provider.submit(order({ mode: "test" }))).rejects.toMatchObject({ code: "fulfilment_error" });
    expect(calls).toHaveLength(0);
  });

  it("rotates a portrait A6 front to print.one's landscape canvas", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const readBlob = await blobs({
      "print/front.png": await png(1311, 1819),
      "print/back-0.png": await png(1819, 1311),
    });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob, fetch, templateIds: { a6: "t" } });
    await provider.submit(order({ orientation: "portrait", items: order().items.slice(0, 1) }));
    const front = calls.find((c) => c.url.pathname === "/v2/customfiles" && ((c.body as FormData).get("file") as File).name.includes("-front-"))!;
    const meta = await sharp(Buffer.from(await ((front.body as FormData).get("file") as File).arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([1819, 1311]);
  });

  it("rejects a portrait back (it would cover print.one's address zone)", async () => {
    const { fetch } = fakeFetch(happyRoutes());
    const readBlob = await blobs({ "print/front.png": await png(1311, 1819), "print/back-0.png": await png(1311, 1819) });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob, fetch, templateIds: { a6: "t" } });
    await expect(provider.submit(order({ orientation: "portrait", items: order().items.slice(0, 1) }))).rejects.toMatchObject({
      code: "fulfilment_error",
    });
  });

  it("scales a 150 mm square render to print.one's 1819×1819 SQ15 canvas", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const readBlob = await blobs({ "print/front.png": await png(1843, 1843), "print/back-0.png": await png(1843, 1843) });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "live", readBlob, fetch, templateIds: { square: "tmpl_sq" } });
    await provider.submit(order({ format: "square", items: order().items.slice(0, 1) }));
    for (const u of calls.filter((c) => c.url.pathname === "/v2/customfiles")) {
      const meta = await sharp(Buffer.from(await ((u.body as FormData).get("file") as File).arrayBuffer())).metadata();
      expect([meta.width, meta.height]).toEqual([1819, 1819]);
    }
    const create = calls.find((c) => c.method === "POST" && c.url.pathname === "/v2/orders")!;
    expect((create.body as { templateId: string }).templateId).toBe("tmpl_sq");
  });
});

describe("print.one provider: status, cancel, validateAddress", () => {
  it("maps print.one statuses to RecipientStatus", () => {
    expect(mapPrintOneStatus("order_created")).toBe("submitted");
    expect(mapPrintOneStatus("order_pdf_queued")).toBe("submitted");
    expect(mapPrintOneStatus("order_pdf_created")).toBe("submitted");
    expect(mapPrintOneStatus("order_scheduled")).toBe("submitted");
    expect(mapPrintOneStatus("order_pdf_delivered")).toBe("printed");
    expect(mapPrintOneStatus("order_cancelled")).toBe("cancelled");
    expect(mapPrintOneStatus("order_failed")).toBe("failed");
    expect(mapPrintOneStatus("something_new")).toBe("submitted");
  });

  it("status() fetches the order", async () => {
    const { fetch, calls } = fakeFetch({ "GET /v2/orders/*": () => json(200, printOneOrder("ord_9", "order_pdf_delivered")) });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch });
    await expect(provider.status("ord_9")).resolves.toEqual({ status: "printed", raw: "order_pdf_delivered" });
    expect(calls[0].url.pathname).toBe("/v2/orders/ord_9");
  });

  it("status() of an unknown order is a fulfilment_error", async () => {
    const { fetch } = fakeFetch({ "GET /v2/orders/*": () => json(404, { statusCode: 404, message: ["Order not found"] }) });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch });
    await expect(provider.status("ord_x")).rejects.toMatchObject({ code: "fulfilment_error" });
  });

  it("cancel() returns cancelled:true on 200 and false when print.one refuses (412 already printing)", async () => {
    const ok = fakeFetch({ "POST /v2/orders/*/cancel": () => json(200, printOneOrder("ord_1", "order_cancelled")) });
    const p1 = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch: ok.fetch });
    await expect(p1.cancel("ord_1")).resolves.toEqual({ cancelled: true });
    expect(ok.calls[0].url.pathname).toBe("/v2/orders/ord_1/cancel");

    const late = fakeFetch({ "POST /v2/orders/*/cancel": () => json(412, { statusCode: 412, message: ["Order can no longer be cancelled"] }) });
    const p2 = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch: late.fetch });
    await expect(p2.cancel("ord_1")).resolves.toEqual({ cancelled: false });
  });

  it("validateAddress() uses /v3/address/validate", async () => {
    const { fetch, calls } = fakeFetch({
      "POST /v3/address/validate": (c) =>
        json(200, {
          data:
            (c.body as { postalCode: string }).postalCode === "1234 AB"
              ? { valid: true, address: { address: "Kerkstraat 1", postalCode: "1234AB", city: "Amsterdam", country: "NL", destination: "NETHERLANDS" }, error: null }
              : { valid: false, address: null, error: { message: "Postal code does not exist" } },
        }),
    });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch });
    const base = { name: "A", line1: "Kerkstraat 1", city: "Amsterdam", country: "NL" };
    await expect(provider.validateAddress!({ ...base, postalCode: "1234 AB" })).resolves.toEqual({ valid: true });
    await expect(provider.validateAddress!({ ...base, postalCode: "9999 ZZ" })).resolves.toEqual({ valid: false, reason: "Postal code does not exist" });
    expect(calls[0].body).toEqual({ country: "NL", postalCode: "1234 AB", address: "Kerkstraat 1", city: "Amsterdam" });
    expect(JSON.stringify(calls[0].body)).not.toContain('"A"');
  });

  it("validateAddress() fails open when print.one's validator is unavailable", async () => {
    const { fetch } = fakeFetch({ "POST /v3/address/validate": () => json(403, { statusCode: 403, message: "Forbidden" }) });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch });
    await expect(provider.validateAddress!({ name: "A", line1: "x 1", postalCode: "1", city: "c", country: "NL" })).resolves.toEqual({
      valid: true,
      reason: "validation_unavailable",
    });
  });
});

describe("toPrintOneAddress", () => {
  it("omits empty optional lines and folds state into the city line", () => {
    expect(toPrintOneAddress({ name: "N", line1: "L1", postalCode: "", city: "Dublin", country: "IE" })).toEqual({
      name: "N",
      address: "L1",
      postalCode: "",
      city: "Dublin",
      country: "IE",
    });
    expect(toPrintOneAddress({ name: "N", line1: "L1", line2: "", postalCode: "2000", city: "Sydney", state: "NSW", country: "AU" })).toEqual({
      name: "N",
      address: "L1",
      postalCode: "2000",
      city: "Sydney NSW",
      country: "AU",
    });
  });
});

describe("print.one webhooks", () => {
  const secret = "whsec_test_secret";
  const body = JSON.stringify({
    event: "order_status_update",
    created_at: "2026-12-04T05:10:00.000Z",
    data: printOneOrder("ord_7", "order_pdf_delivered", { recipient: { name: "Secret Person" } }),
  });
  const sign = (b: string, s = secret) => createHmac("sha256", s).update(b).digest("base64");

  it("verifies the base64 HMAC-SHA256 signature and returns status updates without PII", async () => {
    const handler = createPrintoneWebhookHandler({ secret });
    const headers = new Headers({ "x-webhook-event": "order_status_update", "x-webhook-hmac-sha256": sign(body) });
    const updates = await handler(body, headers);
    expect(updates).toEqual([{ providerOrderId: "ord_7", status: "printed" }]);
  });

  it("rejects a bad or missing signature", async () => {
    const handler = createPrintoneWebhookHandler({ secret });
    await expect(handler(body, new Headers({ "x-webhook-hmac-sha256": sign(body, "wrong") }))).rejects.toMatchObject({
      code: "validation_failed",
      opts: { status: 401 },
    });
    await expect(handler(body, new Headers())).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("ignores other events", async () => {
    const handler = createPrintoneWebhookHandler({ secret });
    const other = JSON.stringify({ event: "qr_code_scanned", data: {} });
    await expect(handler(other, new Headers({ "x-webhook-hmac-sha256": sign(other) }))).resolves.toEqual([]);
  });

  it("fails closed when no secret is configured", async () => {
    const handler = createPrintoneWebhookHandler({ secret: undefined });
    await expect(handler(body, new Headers({ "x-webhook-hmac-sha256": sign(body) }))).rejects.toMatchObject({ code: "fulfilment_error" });
  });
});

describe("print.one file cleanup", () => {
  it("deletes only our old uploads", async () => {
    const old = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const fresh = new Date().toISOString();
    const { fetch, calls } = fakeFetch({
      "GET /v2/customfiles": () =>
        json(200, {
          data: [
            { id: "f1", fileName: "scp-abc-front-111111111111.png", createdAt: old },
            { id: "f2", fileName: "company-logo.png", createdAt: old },
            { id: "f3", fileName: "scp-abc-0-back-222222222222.png", createdAt: fresh },
          ],
        }),
      "DELETE /v2/customfiles/*": () => json(200, {}),
    });
    const provider = createPrintOneProvider({ apiKey: "k", mode: "test", readBlob: async () => Buffer.alloc(0), fetch });
    await expect(provider.purgeOldFiles()).resolves.toEqual({ deleted: 1 });
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.url.pathname)).toEqual(["/v2/customfiles/f1"]);
  });
});
