import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Address } from "@/core/schemas";
import { AppError, type FulfilmentOrder } from "@/server/contracts";
import { createLobProvider } from "./lob";
import { providerReference } from "./local-common";

const US: Address = {
  name: "Ada Lovelace",
  line1: "210 King St",
  line2: "Apt 6100",
  postalCode: "94107",
  city: "San Francisco",
  state: "CA",
  country: "US",
};

let landscape: Buffer;
let portrait: Buffer;
let colored: Buffer;
beforeAll(async () => {
  landscape = await sharp({ create: { width: 1875, height: 1275, channels: 3, background: "#fff" } }).png().toBuffer();
  portrait = await sharp({ create: { width: 1275, height: 1875, channels: 3, background: "#fff" } }).png().toBuffer();
  colored = await sharp({ create: { width: 1875, height: 1275, channels: 3, background: "#cfeaff" } }).png().toBuffer();
});

const REF = "scp_test_mocked-private-capability";

function order(over: Partial<FulfilmentOrder> = {}): FulfilmentOrder {
  return {
    ref: REF,
    mode: "test",
    format: "a6",
    orientation: "landscape",
    printProfile: "lob_4x6",
    items: [{ recipientIndex: 0, address: US, frontKey: "front.png", backKey: "back-0.png" }],
    ...over,
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function setup(respond: (url: string, init: RequestInit) => Response = () => json(200, { id: "psc_123", status: "processed" })) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init! });
    return respond(String(url), init!);
  }) as unknown as typeof fetch;
  const blobs: Record<string, Buffer> = { "front.png": landscape, "back-0.png": landscape, "portrait.png": portrait, "colored.png": colored };
  const readBlob = vi.fn(async (key: string) => blobs[key]);
  const provider = createLobProvider({ apiKey: "test_key123", readBlob, fetchImpl });
  return { provider, calls, readBlob };
}

async function formOf(init: RequestInit): Promise<FormData> {
  const headers = new Headers(init.headers);
  return new Response(init.body as BodyInit, { headers: { "content-type": headers.get("content-type")! } }).formData();
}

it("looks up an accepted postcard by its persisted metadata reference", async () => {
  const ref = "scp_test_fixture";
  const metadata = { ref: providerReference(ref, "lob"), index: "0" };
  const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: [{ id: "psc_recovered", metadata }], next_url: null }));
  const provider = createLobProvider({ apiKey: "test_fixture", readBlob: vi.fn(), fetchImpl });
  const dispatchedAt = new Date();
  await expect(provider.lookupSubmission({ mode: "test", ref, index: 0, dispatchedAt, now: dispatchedAt }))
    .resolves.toMatchObject({ providerOrderId: "psc_recovered", status: "submitted" });
  expect(new URL(String(fetchImpl.mock.calls[0][0])).searchParams.get("metadata[ref]")).toBe(metadata.ref);
});

describe("lob submit", () => {
  it("posts multipart with front/back files, basic auth, idempotency key and First-Class", async () => {
    const { provider, calls } = setup();
    const result = await provider.submit(order());
    expect(result).toEqual([{ recipientIndex: 0, providerOrderId: "psc_123", status: "submitted", raw: "processed" }]);

    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe("https://api.lob.com/v1/postcards");
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe(`Basic ${Buffer.from("test_key123:").toString("base64")}`);
    expect(headers.get("idempotency-key")).toMatch(/^scp-[a-f0-9]{64}$/);
    expect(headers.get("content-type")).toMatch(/^multipart\/form-data; boundary=/);

    const form = await formOf(init);
    expect(form.get("size")).toBe("4x6");
    expect(form.get("mail_type")).toBe("usps_first_class");
    expect(form.get("use_type")).toBe("operational");
    expect(form.get("metadata[ref]")).toMatch(/^scp-[a-f0-9]{64}$/);
    expect(Buffer.from(init.body as Uint8Array).includes(REF)).toBe(false);
    expect(form.get("metadata[index]")).toBe("0");
    expect(form.get("to[name]")).toBe("Ada Lovelace");
    expect(form.get("to[address_line1]")).toBe("210 King St");
    expect(form.get("to[address_line2]")).toBe("Apt 6100");
    expect(form.get("to[address_city]")).toBe("San Francisco");
    expect(form.get("to[address_state]")).toBe("CA");
    expect(form.get("to[address_zip]")).toBe("94107");
    expect(form.get("to[address_country]")).toBe("US");
    const front = form.get("front") as File;
    const back = form.get("back") as File;
    expect(front.type).toBe("image/png");
    expect(back.type).toBe("image/png");
    expect(await sharp(Buffer.from(await back.arrayBuffer())).metadata()).toMatchObject({ width: 1875, height: 1275 });
  });

  it("keeps the Lob address and postage area ink-free on the back", async () => {
    const { provider, calls } = setup();
    await provider.submit(order({ items: [{ ...order().items[0], backKey: "colored.png" }] }));
    const back = (await formOf(calls[0].init)).get("back") as File;
    const bytes = Buffer.from(await back.arrayBuffer());
    const pixel = (left: number, top: number) => sharp(bytes).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    expect(await pixel(807, 487)).toEqual(Buffer.from([255, 255, 255]));
    expect(await pixel(1792, 1200)).toEqual(Buffer.from([255, 255, 255]));
    expect(await pixel(806, 487)).toEqual(Buffer.from([207, 234, 255]));
    expect(await pixel(807, 486)).toEqual(Buffer.from([207, 234, 255]));
  });

  it("uses one idempotency key per recipient", async () => {
    const { provider, calls } = setup();
    const submission = order({
        items: [
          { recipientIndex: 0, address: US, frontKey: "front.png", backKey: "back-0.png" },
          { recipientIndex: 3, address: US, frontKey: "front.png", backKey: "back-0.png" },
        ],
    });
    await provider.submit(submission);
    await provider.submit(submission);
    const [first, second, firstRetry, secondRetry] = calls.map((c) => new Headers(c.init.headers).get("idempotency-key"));
    expect(first).not.toBe(second);
    expect([firstRetry, secondRetry]).toEqual([first, second]);
  });

  it("refuses a live key for a test order before making a request", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const provider = createLobProvider({ apiKey: "live_mock", readBlob: vi.fn(), fetchImpl });
    await expect(provider.submit(order())).rejects.toMatchObject({ code: "fulfilment_error" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rotates a portrait front to the landscape 4x6 sheet", async () => {
    const { provider, calls } = setup();
    await provider.submit(order({ orientation: "portrait", items: [{ recipientIndex: 0, address: US, frontKey: "portrait.png", backKey: "back-0.png" }] }));
    const front = (await formOf(calls[0].init)).get("front") as File;
    const meta = await sharp(Buffer.from(await front.arrayBuffer())).metadata();
    expect(meta).toMatchObject({ width: 1875, height: 1275, density: 300 });
  });

  it("keeps high-entropy portrait artwork within Lob's cap after rotation", async () => {
    const raw = { width: 1275, height: 1875, channels: 3 } as const;
    const photo = await sharp(randomBytes(raw.width * raw.height * raw.channels), { raw }).png().toBuffer();
    const { provider, calls, readBlob } = setup();
    readBlob.mockImplementation(async (key) => key === "front.png" ? photo : landscape);

    await provider.submit(order({ orientation: "portrait" }));

    const front = (await formOf(calls[0].init)).get("front") as File;
    expect(front.size).toBeLessThanOrEqual(5_000_000);
    expect(await sharp(Buffer.from(await front.arrayBuffer())).metadata()).toMatchObject({
      width: 1875, height: 1275, density: 300,
    });
  });

  it("rejects non-PNG and unreadable artwork before calling Lob", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const jpeg = await sharp(landscape).jpeg().toBuffer();
    for (const artwork of [jpeg, Buffer.from("unreadable artwork")]) {
      const provider = createLobProvider({ apiKey: "test_mock", readBlob: async () => artwork, fetchImpl });
      await expect(provider.submit(order())).rejects.toMatchObject({ code: "fulfilment_error", opts: { retryable: false } });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps a 422 address verification error to address_invalid", async () => {
    const { provider } = setup(() =>
      json(422, { error: { message: "the to address does not meet strictness requirements", status_code: 422, code: "failed_deliverability_strictness" } }),
    );
    const err = await provider.submit(order()).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe("address_invalid");
    expect(err.opts.retryable).toBe(false);
  });

  it("maps other errors to fulfilment_error (5xx retryable, 4xx not)", async () => {
    const e500 = await setup(() => json(500, { error: { message: "boom", status_code: 500, code: "internal_server_error" } }))
      .provider.submit(order())
      .catch((e) => e);
    expect(e500.code).toBe("fulfilment_error");
    expect(e500.opts.retryable).toBe(true);

    const e401 = await setup(() => json(401, { error: { message: "no payment", status_code: 401, code: "payment_method_unverified" } }))
      .provider.submit(order())
      .catch((e) => e);
    expect(e401.code).toBe("fulfilment_error");
    expect(e401.opts.retryable).toBe(false);
  });

  it("maps a network failure to a retryable fulfilment_error", async () => {
    const { provider } = setup(() => {
      throw new TypeError("fetch failed");
    });
    const err = await provider.submit(order()).catch((e) => e);
    expect(err.code).toBe("fulfilment_error");
    expect(err.opts.retryable).toBe(true);
  });

  it("rejects invalid US addresses before calling Lob", async () => {
    const cases: Array<[Partial<Address>, string]> = [
      [{ state: undefined }, "state"],
      [{ state: "California" }, "state"],
      [{ postalCode: "9410" }, "postalCode"],
      [{ line1: "1".repeat(40), line2: "2".repeat(11) }, "line1"],
    ];
    for (const [patch, field] of cases) {
      const { provider, calls } = setup();
      const err = await provider.submit(order({ items: [{ recipientIndex: 2, address: { ...US, ...patch }, frontKey: "front.png", backKey: "back-0.png" }] })).catch((e) => e);
      expect(err.code, JSON.stringify(patch)).toBe("address_invalid");
      expect(err.opts.field).toBe(`recipients.2.address.${field}`);
      expect(calls).toHaveLength(0);
    }
  });

  it("accepts ZIP+4 and a long name split over name + company", async () => {
    const { provider, calls } = setup();
    const name = "Bartholomew Maximilian Fitzgerald-Wolfe of the Greater Valley";
    await provider.submit(order({ items: [{ recipientIndex: 0, address: { ...US, name, postalCode: "94107-1234" }, frontKey: "front.png", backKey: "back-0.png" }] }));
    const form = await formOf(calls[0].init);
    expect(form.get("to[address_zip]")).toBe("94107-1234");
    const n = form.get("to[name]") as string;
    const c = form.get("to[company]") as string;
    expect(n.length).toBeLessThanOrEqual(40);
    expect(c.length).toBeLessThanOrEqual(40);
    expect(`${n} ${c}`).toBe(name);
  });

  it("refuses non-US recipients and the wrong print profile", async () => {
    const gb = await setup().provider.submit(order({ items: [{ recipientIndex: 0, address: { ...US, country: "GB" }, frontKey: "front.png", backKey: "back-0.png" }] })).catch((e) => e);
    expect(gb.code).toBe("fulfilment_error");
    const prof = await setup().provider.submit(order({ printProfile: "printone_a6" })).catch((e) => e);
    expect(prof.code).toBe("fulfilment_error");
  });
});

describe("lob status mapping", () => {
  it.each([
    [{ status: "processed" }, "submitted"],
    [{ status: "rendered", send_date: "2026-12-09T00:00:00Z" }, "submitted"],
    [{ status: "failed" }, "failed"],
    [{ status: "rendered", tracking_events: [{ name: "In Transit" }] }, "mailed"],
    [{ status: "rendered", tracking_events: [{ name: "In Transit" }, { name: "Returned to Sender" }] }, "failed"],
    [{ deleted: true }, "cancelled"],
  ])("maps provider state %j to %s", async (body, status) => {
    await expect(setup(() => json(200, body)).provider.status("psc_1")).resolves.toMatchObject({ status });
  });
});

describe("lob cancel and status", () => {
  it("cancels with DELETE and reports not_deletable as not cancelled", async () => {
    const ok = setup(() => json(200, { id: "psc_1", deleted: true }));
    expect(await ok.provider.cancel("psc_1")).toEqual({ cancelled: true });
    expect(ok.calls[0].url).toBe("https://api.lob.com/v1/postcards/psc_1");
    expect(ok.calls[0].init.method).toBe("DELETE");

    const late = setup(() => json(422, { error: { message: "not deletable", status_code: 422, code: "not_deletable" } }));
    expect(await late.provider.cancel("psc_1")).toEqual({ cancelled: false });
  });

  it("fetches status with GET", async () => {
    const s = setup(() => json(200, { id: "psc_1", status: "rendered", tracking_events: [{ name: "Mailed" }] }));
    expect(await s.provider.status("psc_1")).toEqual({ status: "mailed", raw: "Mailed" });
    expect(s.calls[0].init.method ?? "GET").toBe("GET");
  });

  it("rejects ids that are not Lob postcard ids", async () => {
    await expect(setup().provider.status("../accounts")).rejects.toBeInstanceOf(AppError);
  });
});

describe("lob validateAddress", () => {
  it("checks the US format locally", async () => {
    const { provider, calls } = setup();
    expect(await provider.validateAddress!(US)).toEqual({ valid: true });
    expect((await provider.validateAddress!({ ...US, state: undefined })).valid).toBe(false);
    expect(calls).toHaveLength(0);
  });
});
