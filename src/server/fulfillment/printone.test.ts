import { createHmac } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AppError, type FulfilmentOrder } from "@/server/contracts";
import {
  buildItemRequest,
  createPrintOneProvider,
  createPrintoneWebhookHandler,
  decodeProviderOrderId,
  itemIdentity,
  mapPrintOneStatus,
  printoneReferenceFor,
  refHashFor,
  toPrintOneAddress,
  type PrintOneDeps,
} from "./printone";
import { fakeFetch, json, png, type RecordedCall } from "./test-helpers";

const REF = "scp_live_abcdef0123456789abcdef0123456789";
const HASH = refHashFor(REF);
const A6 = "cmp_a6";
const SQ = "cmp_sq";
const NOW = new Date("2026-12-10T12:00:00Z");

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

function item(id: string, status = "order_created", extra: Record<string, unknown> = {}) {
  return { id, campaignId: A6, status, friendlyStatus: "Processing", draft: false, errors: [], warnings: [], mergeVariables: {}, ...extra };
}

/** An item that belongs to recipient `index` of `ref`, as identified by its back file name. */
function ours(id: string, index: number, status = "order_created", ref = REF) {
  return item(id, status, { mergeVariables: { front: `scp-${refHashFor(ref)}-${index}-front-aaaaaaaaaaaa.png`, back: `scp-${refHashFor(ref)}-${index}-back-bbbbbbbbbbbb.png` } });
}

function page(data: unknown[], totalPages = data.length ? 1 : 0) {
  return json(200, { data, meta: { itemsPerPage: 200, totalItems: data.length, currentPage: 1, totalPages }, links: {} });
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

type Routes = Record<string, (c: RecordedCall) => Response | Promise<Response>>;

/** Happy-path print.one double: no existing items, uploads echo their filename, item creates succeed. */
function happyRoutes(extra: Routes = {}): Routes {
  let n = 0;
  let f = 0;
  return {
    "GET /v3/campaigns/*/items": () => page([]),
    "POST /v3/custom-files": async (c: RecordedCall) => {
      const file = (c.body as FormData).get("file") as File;
      f += 1;
      return json(201, { data: { id: `cf_${f}`, fileName: file.name, fileExtension: "png", size: file.size, metadata: {}, companyId: "c", createdAt: "" } });
    },
    "POST /v3/campaigns/*/items": (c: RecordedCall) => {
      n += 1;
      return json(201, { data: item(`ord_${n}`, "order_created", { mergeVariables: (c.body as { mergeVariables: unknown }).mergeVariables }) });
    },
    ...extra,
  };
}

function provider(fetch: typeof globalThis.fetch, overrides: Partial<PrintOneDeps> = {}) {
  return createPrintOneProvider({
    apiKey: "key_123",
    mode: "live",
    readBlob: async () => Buffer.alloc(0),
    fetch,
    campaignIds: { a6: A6, square: SQ },
    now: () => NOW,
    ...overrides,
  });
}

const uploadsOf = (calls: RecordedCall[]) => calls.filter((c) => c.method === "POST" && c.url.pathname === "/v3/custom-files");
const createsOf = (calls: RecordedCall[]) => calls.filter((c) => c.method === "POST" && /^\/v3\/campaigns\/[^/]+\/items$/.test(c.url.pathname));
const fileOf = (c: RecordedCall) => (c.body as FormData).get("file") as File;

describe("print.one v3 provider: submit", () => {
  it("uploads each card's files, adds one campaign item per recipient and returns composite ids", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const result = await provider(fetch, { readBlob: await a6Blobs() }).submit(order());

    expect(result).toEqual([
      { recipientIndex: 0, providerOrderId: `${A6}:ord_1`, status: "submitted", raw: "order_created" },
      { recipientIndex: 1, providerOrderId: `${A6}:ord_2`, status: "submitted", raw: "order_created" },
    ]);
    for (const c of calls) {
      expect(c.url.origin).toBe("https://api.print.one");
      expect(c.url.pathname.startsWith("/v3/")).toBe(true);
      expect(c.headers.get("x-api-key")).toBe("key_123");
    }

    // Duplicate check first: our non-draft items in the A6 campaign from the last 25 hours.
    const lookup = calls[0];
    expect(`${lookup.method} ${lookup.url.pathname}`).toBe(`GET /v3/campaigns/${A6}/items`);
    expect(lookup.url.searchParams.get("filter.draft")).toBe("$eq:false");
    expect(lookup.url.searchParams.get("filter.createdAt")).toBe(`$gte:${new Date(NOW.getTime() - 25 * 3_600_000).toISOString()}`);

    // A front and a back per card, at print.one's exact A6 pixel size, named by hashed ref + index.
    const uploads = uploadsOf(calls);
    expect(uploads).toHaveLength(4);
    for (const u of uploads) {
      const file = fileOf(u);
      const meta = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
      expect([meta.width, meta.height]).toEqual([1819, 1311]);
      expect(file.name).toMatch(new RegExp(`^scp-${HASH}-[01]-(front|back)-[0-9a-f]{12}\\.(png|jpg)$`));
      expect(file.name).not.toContain(REF);
    }

    const creates = createsOf(calls);
    expect(creates.map((c) => c.url.pathname)).toEqual([`/v3/campaigns/${A6}/items`, `/v3/campaigns/${A6}/items`]);
    const body0 = creates[0].body as { recipient: unknown; mergeVariables: Record<string, string>; draft: boolean };
    expect(body0).toEqual({
      recipient: { name: "Anna Kowalska", address: "Kerkstraat 1", addressLine2: "2nd floor", postalCode: "1234 AB", city: "Amsterdam", country: "NL" },
      mergeVariables: { front: fileOf(uploads[0]).name, back: fileOf(uploads[1]).name, scpFiles: "cf_1,cf_2" },
      draft: false,
    });
    expect(body0.mergeVariables.back).toMatch(new RegExp(`^scp-${HASH}-0-back-`));
    expect(JSON.stringify(creates.map((c) => c.body))).not.toContain(REF);
    expect((creates[1].body as { recipient: { city: string } }).recipient.city).toBe("Springfield IL");
  });

  it("uses the square campaign for square cards at print.one's 1819×1819 SQ15 canvas", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const readBlob = await blobs({ "print/front.png": await png(1843, 1843), "print/back-0.png": await png(1843, 1843) });
    await expect(provider(fetch, { readBlob }).submit(order({ format: "square", items: order().items.slice(0, 1) })))
      .resolves.toMatchObject([{ providerOrderId: `${SQ}:ord_1` }]);
    for (const u of uploadsOf(calls)) {
      const meta = await sharp(Buffer.from(await fileOf(u).arrayBuffer())).metadata();
      expect([meta.width, meta.height]).toEqual([1819, 1819]);
    }
    expect(createsOf(calls)[0].url.pathname).toBe(`/v3/campaigns/${SQ}/items`);
  });

  it("refuses a format without a configured campaign before touching print.one", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const p = provider(fetch, { readBlob: await a6Blobs(), campaignIds: { a6: A6 } });
    await expect(p.submit(order({ format: "square" }))).rejects.toMatchObject({
      code: "fulfilment_error",
      opts: { retryable: true, hint: expect.stringContaining("PRINTONE_CAMPAIGN_SQUARE") },
    });
    expect(calls).toHaveLength(0);
  });

  it("calls beforeDispatch right before each item create", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const seen: string[] = [];
    await provider(fetch, { readBlob: await a6Blobs() }).submit(order(), async (index) => {
      seen.push(`${index}:${createsOf(calls).length}:${uploadsOf(calls).length}`);
    });
    expect(seen).toEqual(["0:0:2", "1:1:4"]);
  });

  it("re-submitting an already-created ref returns the existing ids without uploads or creates", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({
      "GET /v3/campaigns/*/items": () => page([ours("ord_a", 0, "order_pdf_delivered"), ours("ord_b", 1), ours("ord_x", 0, "order_created", "scp_live_other")]),
    }));
    await expect(provider(fetch, { readBlob: await a6Blobs() }).submit(order())).resolves.toEqual([
      { recipientIndex: 0, providerOrderId: `${A6}:ord_a`, status: "printed", raw: "order_pdf_delivered" },
      { recipientIndex: 1, providerOrderId: `${A6}:ord_b`, status: "submitted", raw: "order_created" },
    ]);
    expect(uploadsOf(calls)).toHaveLength(0);
    expect(createsOf(calls)).toHaveLength(0);
  });

  it("only creates the missing recipients of a partially submitted order", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({ "GET /v3/campaigns/*/items": () => page([ours("ord_a", 0)]) }));
    const result = await provider(fetch, { readBlob: await a6Blobs() }).submit(order());
    expect(result.map((r) => r.providerOrderId)).toEqual([`${A6}:ord_a`, `${A6}:ord_1`]);
    expect(createsOf(calls)).toHaveLength(1);
    expect(uploadsOf(calls).map((u) => fileOf(u).name)).toEqual([expect.stringMatching(`-1-front-`), expect.stringMatching(`-1-back-`)]);
  });

  it("re-creates a recipient whose earlier print.one item failed", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({ "GET /v3/campaigns/*/items": () => page([ours("ord_bad", 0, "order_failed")]) }));
    const result = await provider(fetch, { readBlob: await a6Blobs() }).submit(order({ items: order().items.slice(0, 1) }));
    expect(result).toEqual([{ recipientIndex: 0, providerOrderId: `${A6}:ord_1`, status: "submitted", raw: "order_created" }]);
    expect(createsOf(calls)).toHaveLength(1);
  });

  it("never resubmits a cancelled recipient", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({
      "GET /v3/campaigns/*/items": () => page([ours("ord_live", 0), ours("ord_c", 0, "order_cancelled")]),
    }));
    await expect(provider(fetch, { readBlob: await a6Blobs() }).submit(order({ items: order().items.slice(0, 1) })))
      .resolves.toMatchObject([{ providerOrderId: `${A6}:ord_c`, status: "cancelled" }]);
    expect(createsOf(calls)).toHaveLength(0);
  });

  it("pages through the item list and refuses to guess when the list is too long", async () => {
    const full = Array.from({ length: 200 }, (_, i) => item(`other_${i}`, "order_created", { mergeVariables: { back: "someone-else.png" } }));
    const many = fakeFetch(happyRoutes({ "GET /v3/campaigns/*/items": () => page(full, 50) }));
    await expect(provider(many.fetch, { readBlob: await a6Blobs() }).submit(order())).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable: true } });
    expect(many.calls.map((c) => c.url.searchParams.get("page"))).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    expect(createsOf(many.calls)).toHaveLength(0);

    const two = fakeFetch(happyRoutes({
      "GET /v3/campaigns/*/items": (c) => c.url.searchParams.get("page") === "1" ? page(full, 2) : page([ours("ord_a", 0), ours("ord_b", 1)], 2),
    }));
    await expect(provider(two.fetch, { readBlob: await a6Blobs() }).submit(order())).resolves.toHaveLength(2);
    expect(createsOf(two.calls)).toHaveLength(0);
  });

  it("refuses to create when listed items come back without merge variables", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({ "GET /v3/campaigns/*/items": () => page([{ id: "ord_q", status: "order_created" }]) }));
    await expect(provider(fetch, { readBlob: await a6Blobs() }).submit(order())).rejects.toMatchObject({ code: "fulfilment_error" });
    expect(createsOf(calls)).toHaveLength(0);
  });

  it("maps a v3 10004 error to address_invalid and deletes the unused files", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({
      "POST /v3/campaigns/*/items": () => json(400, { status: 400, code: 10003, message: "Could not create order", uri: "", errors: [{ code: 10004, message: "Recipient's address is invalid" }] }),
      "DELETE /v3/custom-files/*": () => json(200, { data: {} }),
    }));
    const err = await provider(fetch, { readBlob: await a6Blobs() }).submit(order()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ code: "address_invalid", opts: { field: "recipients.0.address", retryable: false } });
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.url.pathname)).toEqual(["/v3/custom-files/cf_1", "/v3/custom-files/cf_2"]);
  });

  it("keeps the files when the create response is lost (the item may exist)", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({ "POST /v3/campaigns/*/items": () => json(502, { message: "Bad gateway" }) }));
    await expect(provider(fetch, { readBlob: await a6Blobs() }).submit(order())).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable: true } });
    expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(0);
  });

  it("maps other 4xx and 5xx errors to fulfilment_error (5xx and 429 retryable)", async () => {
    for (const [status, retryable] of [[422, false], [500, true], [429, true]] as const) {
      const { fetch } = fakeFetch(happyRoutes({
        "POST /v3/campaigns/*/items": () => json(status, { status, code: 10048, message: "Campaign was not started yet" }),
        "DELETE /v3/custom-files/*": () => json(200, {}),
      }));
      await expect(provider(fetch, { readBlob: await a6Blobs() }).submit(order())).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable } });
    }
  });

  it("reuses an existing file on a 409 upload", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes({ "POST /v3/custom-files": () => json(409, { status: 409, message: "Custom file already exists" }) }));
    await provider(fetch, { readBlob: await a6Blobs() }).submit(order({ items: order().items.slice(0, 1) }));
    const vars = (createsOf(calls)[0].body as { mergeVariables: Record<string, string> }).mergeVariables;
    expect(vars.back).toMatch(new RegExp(`^scp-${HASH}-0-back-`));
    expect(vars.scpFiles).toBeUndefined();
  });

  it("refuses an order or key in test mode", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    await expect(provider(fetch, { readBlob: await a6Blobs() }).submit(order({ mode: "test" }))).rejects.toMatchObject({ code: "fulfilment_error" });
    await expect(provider(fetch, { readBlob: await a6Blobs(), mode: "test" }).submit(order())).rejects.toMatchObject({ code: "fulfilment_error" });
    expect(calls).toHaveLength(0);
  });

  it("rotates a portrait A6 front to print.one's landscape canvas and rejects a portrait back", async () => {
    const { fetch, calls } = fakeFetch(happyRoutes());
    const readBlob = await blobs({ "print/front.png": await png(1311, 1819), "print/back-0.png": await png(1819, 1311), "print/back-1.png": await png(1311, 1819) });
    const p = provider(fetch, { readBlob });
    await p.submit(order({ orientation: "portrait", items: order().items.slice(0, 1) }));
    const front = uploadsOf(calls).find((c) => fileOf(c).name.includes("-front-"))!;
    const meta = await sharp(Buffer.from(await fileOf(front).arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([1819, 1311]);
    await expect(p.submit(order({ orientation: "portrait", items: order().items.slice(1) }))).rejects.toMatchObject({ code: "fulfilment_error" });
  });
});

describe("print.one v3 provider: lookupSubmission", () => {
  const dispatchedAt = new Date("2026-12-10T11:00:00Z");
  const lookup = (p: ReturnType<typeof provider>, index = 0) => p.lookupSubmission({ mode: "live", ref: REF, index, dispatchedAt, now: NOW });

  it("finds a card after a lost response by its back file name, across campaigns", async () => {
    const { fetch, calls } = fakeFetch({
      [`GET /v3/campaigns/${A6}/items`]: () => page([]),
      [`GET /v3/campaigns/${SQ}/items`]: () => page([ours("ord_r", 0)]),
    });
    await expect(lookup(provider(fetch))).resolves.toEqual({ recipientIndex: 0, providerOrderId: `${SQ}:ord_r`, status: "submitted", raw: "order_created" });
    expect(calls[0].url.searchParams.get("filter.createdAt")).toBe(`$gte:${new Date(dispatchedAt.getTime() - 10 * 60_000).toISOString()}`);
    expect(calls[0].url.searchParams.get("filter.draft")).toBe("$eq:false");
  });

  it("confirms absence only after a complete scan", async () => {
    const empty = fakeFetch({ "GET /v3/campaigns/*/items": () => page([ours("ord_o", 1), item("foreign", "order_created", { mergeVariables: { back: "x.png" } })]) });
    await expect(lookup(provider(empty.fetch))).resolves.toBeNull();

    const unknown = fakeFetch({ "GET /v3/campaigns/*/items": () => page([{ id: "ord_q", status: "order_created" }]) });
    await expect(lookup(provider(unknown.fetch))).resolves.toBeUndefined();

    const twice = fakeFetch({ "GET /v3/campaigns/*/items": () => page([ours("ord_1", 0), ours("ord_2", 0)]) });
    await expect(lookup(provider(twice.fetch))).resolves.toBeUndefined();

    const failedOnly = fakeFetch({ "GET /v3/campaigns/*/items": () => page([ours("ord_f", 0, "order_failed")]) });
    await expect(lookup(provider(failedOnly.fetch))).resolves.toBeNull();

    const none = fakeFetch({});
    await expect(lookup(provider(none.fetch, { campaignIds: {} }))).resolves.toBeUndefined();
    await expect(provider(none.fetch).lookupSubmission({ mode: "test", ref: REF, index: 0, dispatchedAt, now: NOW })).resolves.toBeUndefined();
  });

  it("propagates a failed lookup", async () => {
    const { fetch } = fakeFetch({ "GET /v3/campaigns/*/items": () => json(503, { message: "down" }) });
    await expect(lookup(provider(fetch))).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable: true } });
  });
});

describe("print.one v3 provider: status, cancel, validateAddress", () => {
  it("maps print.one statuses to RecipientStatus, falling back to friendlyStatus", () => {
    expect(mapPrintOneStatus("order_created")).toBe("submitted");
    expect(mapPrintOneStatus("order_pdf_queued")).toBe("submitted");
    expect(mapPrintOneStatus("order_pdf_created")).toBe("submitted");
    expect(mapPrintOneStatus("order_scheduled", "Scheduled")).toBe("submitted");
    expect(mapPrintOneStatus("order_pdf_delivered")).toBe("printed");
    expect(mapPrintOneStatus("order_cancelled")).toBe("cancelled");
    expect(mapPrintOneStatus("order_failed")).toBe("failed");
    expect(mapPrintOneStatus("something_new", "Sent")).toBe("printed");
    expect(mapPrintOneStatus("something_new", "Cancelled")).toBe("cancelled");
    expect(mapPrintOneStatus("something_new", "Failed")).toBe("failed");
    expect(mapPrintOneStatus("something_new", "Success")).toBe("submitted");
  });

  it("status() reads the campaign item", async () => {
    const { fetch, calls } = fakeFetch({ "GET /v3/campaigns/*/items/*": () => json(200, { data: item("ord_9", "order_pdf_delivered", { friendlyStatus: "Sent" }) }) });
    await expect(provider(fetch).status(`${A6}:ord_9`)).resolves.toEqual({ status: "printed", raw: "order_pdf_delivered" });
    expect(calls[0].url.pathname).toBe(`/v3/campaigns/${A6}/items/ord_9`);
  });

  it("status() of a bare (pre-v3) id tries each campaign", async () => {
    const { fetch, calls } = fakeFetch({
      [`GET /v3/campaigns/${A6}/items/ord_9`]: () => json(404, { status: 404, message: "Not found" }),
      [`GET /v3/campaigns/${SQ}/items/ord_9`]: () => json(200, { data: item("ord_9") }),
    });
    await expect(provider(fetch).status("ord_9")).resolves.toEqual({ status: "submitted", raw: "order_created" });
    expect(calls).toHaveLength(2);
  });

  it("status() of an unknown item is a fulfilment_error", async () => {
    const { fetch } = fakeFetch({ "GET /v3/campaigns/*/items/*": () => json(404, { statusCode: 404, message: ["Not Found"] }) });
    await expect(provider(fetch).status(`${A6}:ord_x`)).rejects.toMatchObject({ code: "fulfilment_error" });
  });

  it("cancel() returns cancelled:true on 200 and false when print.one refuses (412)", async () => {
    const routes = (status: number) => ({
      "GET /v3/campaigns/*/items/*": () => json(200, { data: item("ord_1") }),
      "POST /v3/campaigns/*/items/*/cancel": () => status === 200
        ? json(200, { data: item("ord_1", "order_cancelled") })
        : json(status, { statusCode: status, message: ["Item is not cancellable anymore"] }),
    });
    const ok = fakeFetch(routes(200));
    await expect(provider(ok.fetch).cancel(`${A6}:ord_1`)).resolves.toEqual({ cancelled: true });
    expect(ok.calls.at(-1)!.url.pathname).toBe(`/v3/campaigns/${A6}/items/ord_1/cancel`);
    const late = fakeFetch(routes(412));
    await expect(provider(late.fetch).cancel(`${A6}:ord_1`)).resolves.toEqual({ cancelled: false });
    const down = fakeFetch(routes(500));
    await expect(provider(down.fetch).cancel(`${A6}:ord_1`)).rejects.toMatchObject({ code: "fulfilment_error" });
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
    const p = provider(fetch);
    const base = { name: "A", line1: "Kerkstraat 1", city: "Amsterdam", country: "NL" };
    await expect(p.validateAddress({ ...base, postalCode: "1234 AB" })).resolves.toEqual({ valid: true });
    await expect(p.validateAddress({ ...base, postalCode: "9999 ZZ" })).resolves.toEqual({ valid: false, reason: "Postal code does not exist" });
    expect(calls[0].body).toEqual({ country: "NL", postalCode: "1234 AB", address: "Kerkstraat 1", city: "Amsterdam" });
    expect(JSON.stringify(calls[0].body)).not.toContain('"A"');
  });

  it("validateAddress() fails open when print.one's validator is unavailable (premium feature)", async () => {
    const { fetch } = fakeFetch({ "POST /v3/address/validate": () => json(403, { statusCode: 403, message: "Forbidden" }) });
    await expect(provider(fetch).validateAddress({ name: "A", line1: "x 1", postalCode: "1", city: "c", country: "NL" })).resolves.toEqual({
      valid: true,
      reason: "validation_unavailable",
    });
  });
});

describe("print.one pure helpers", () => {
  it("toPrintOneAddress omits empty optional lines and folds state into the city line", () => {
    expect(toPrintOneAddress({ name: "N", line1: "L1", postalCode: "", city: "Dublin", country: "IE" })).toEqual({
      name: "N", address: "L1", postalCode: "", city: "Dublin", country: "IE",
    });
    expect(toPrintOneAddress({ name: "N", line1: "L1", line2: "", postalCode: "2000", city: "Sydney", state: "NSW", country: "AU" })).toEqual({
      name: "N", address: "L1", postalCode: "2000", city: "Sydney NSW", country: "AU",
    });
  });

  it("identifies our items by back file name and decodes provider ids", () => {
    expect(itemIdentity({ mergeVariables: { back: `scp-${HASH}-3-back-abc.png` } })).toEqual({ refHash: HASH, index: 3 });
    expect(itemIdentity({ mergeVariables: { back: "holiday.png" } })).toBeNull();
    expect(itemIdentity({})).toBe("unknown");
    expect(decodeProviderOrderId("cmp_1:ord_2")).toEqual({ campaignId: "cmp_1", itemId: "ord_2" });
    expect(decodeProviderOrderId("ord_2")).toEqual({ itemId: "ord_2" });
    expect(printoneReferenceFor(REF, 2)).toBe(`scp-${HASH}-2-back-`);
  });

  it("builds a non-draft item request unless asked for a draft", () => {
    const address = { name: "N", line1: "L1", postalCode: "1", city: "C", country: "NL" };
    expect(buildItemRequest({ address, front: { fileName: "f.png" }, back: { fileName: "b.png", id: "cf_b" }, draft: true })).toEqual({
      recipient: { name: "N", address: "L1", postalCode: "1", city: "C", country: "NL" },
      mergeVariables: { front: "f.png", back: "b.png", scpFiles: "cf_b" },
      draft: true,
    });
  });
});

describe("print.one webhooks", () => {
  const secret = "whsec_test_secret";
  const body = JSON.stringify({
    event: "order_status_update",
    created_at: "2026-12-04T05:10:00.000Z",
    data: item("ord_7", "order_pdf_delivered", { recipient: { name: "Secret Person" } }),
  });
  const sign = (b: string, s = secret) => createHmac("sha256", s).update(b).digest("base64");

  it("verifies the base64 HMAC-SHA256 signature and returns composite ids without PII", async () => {
    const handler = createPrintoneWebhookHandler({ secret });
    const headers = new Headers({ "x-webhook-event": "order_status_update", "x-webhook-hmac-sha256": sign(body) });
    await expect(handler(body, headers)).resolves.toEqual([{ providerOrderId: `${A6}:ord_7`, status: "printed", mode: "live" }]);
  });

  it("ignores drafts and other events", async () => {
    const handler = createPrintoneWebhookHandler({ secret });
    const draft = JSON.stringify({ event: "order_status_update", data: item("ord_d", "order_created", { draft: true }) });
    await expect(handler(draft, new Headers({ "x-webhook-hmac-sha256": sign(draft) }))).resolves.toEqual([]);
    const other = JSON.stringify({ event: "qr_code_scanned", data: {} });
    await expect(handler(other, new Headers({ "x-webhook-hmac-sha256": sign(other) }))).resolves.toEqual([]);
  });

  it("rejects a bad or missing signature", async () => {
    const handler = createPrintoneWebhookHandler({ secret });
    await expect(handler(body, new Headers({ "x-webhook-hmac-sha256": sign(body, "wrong") }))).rejects.toMatchObject({
      code: "validation_failed",
      opts: { status: 401 },
    });
    await expect(handler(body, new Headers())).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("fails closed when no secret is configured", async () => {
    const handler = createPrintoneWebhookHandler({ secret: undefined });
    await expect(handler(body, new Headers({ "x-webhook-hmac-sha256": sign(body) }))).rejects.toMatchObject({ code: "fulfilment_error" });
  });
});

describe("print.one file cleanup", () => {
  it("deletes the files of our finished items in the purge window only", async () => {
    const done = (id: string, status: string, files: string) => ({ ...ours(id, 0, status), mergeVariables: { ...ours(id, 0).mergeVariables, scpFiles: files } });
    const { fetch, calls } = fakeFetch({
      [`GET /v3/campaigns/${A6}/items`]: () => page([
        done("ord_p", "order_pdf_delivered", "cf_1,cf_2"),
        done("ord_w", "order_created", "cf_3,cf_4"),
        done("ord_c", "order_cancelled", "cf_5,../x"),
        item("foreign", "order_pdf_delivered", { mergeVariables: { back: "logo.png", scpFiles: "cf_9" } }),
      ]),
      [`GET /v3/campaigns/${SQ}/items`]: () => page([]),
      "DELETE /v3/custom-files/cf_2": () => json(404, { status: 404, message: "gone" }),
      "DELETE /v3/custom-files/*": () => json(200, { data: {} }),
    });
    await expect(provider(fetch).purgeOldFiles()).resolves.toEqual({ deleted: 2 });
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.url.pathname)).toEqual([
      "/v3/custom-files/cf_1", "/v3/custom-files/cf_2", "/v3/custom-files/cf_5",
    ]);
    const to = new Date(NOW.getTime() - 96 * 3_600_000);
    const from = new Date(to.getTime() - 30 * 60_000);
    expect(calls[0].url.searchParams.get("filter.createdAt")).toBe(`$btw:${from.toISOString()},${to.toISOString()}`);
  });
});
