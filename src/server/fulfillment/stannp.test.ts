import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FulfilmentOrder } from "@/server/contracts";
import { createStannpProvider } from "./stannp";
import { providerReference } from "./local-common";

const REF = "scp_test_mocked-private-capability";
const order: FulfilmentOrder = {
  ref: REF,
  mode: "test",
  format: "a6",
  orientation: "landscape",
  printProfile: "stannp_a6",
  items: [{
    recipientIndex: 2,
    address: { name: "Ada Lovelace", line1: "123 Sample Street", line2: "Flat 1", city: "London", state: "Greater London", postalCode: "SW1A 1AA", country: "GB" },
    frontKey: "front.png",
    backKey: "back.png",
  }],
};

let png: Buffer;
beforeAll(async () => {
  png = await sharp({ create: { width: 1819, height: 1311, channels: 3, background: "#fff" } }).png().toBuffer();
});

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function setup({ test = true, firstClass = false } = {}) {
  const fetchImpl = vi.fn<typeof fetch>();
  const provider = createStannpProvider({ apiKey: "mock-key", test, firstClass, readBlob: async () => png, fetchImpl });
  return { provider, fetchImpl };
}

describe("Stannp postcards", () => {
  it("uploads both sides with safe test mode and the UK recipient fields", async () => {
    const { provider, fetchImpl } = setup({ firstClass: true });
    fetchImpl.mockResolvedValueOnce(json({ success: true, data: { id: 0, status: "test" } }));
    const [item] = await provider.submit(order);
    expect(item).toMatchObject({ recipientIndex: 2, status: "submitted", raw: "test" });
    expect(item.providerOrderId).toMatch(/^test-[a-f0-9]{64}$/);
    const [[url, request]] = fetchImpl.mock.calls;
    expect(url).toBe("https://api-eu1.stannp.com/v1/postcards/create");
    expect(request?.method).toBe("POST");
    const headers = new Headers(request?.headers);
    expect(headers.get("authorization")).toBe(`Basic ${Buffer.from("mock-key:").toString("base64")}`);
    expect(headers.get("x-idempotency-key")).toMatch(/^scp-[a-f0-9]{64}$/);
    const form = await new Response(request?.body, { headers }).formData();
    expect(Object.fromEntries(form)).toMatchObject({
      size: "A6", test: "true", padding: "0", clearzone: "true", post_unverified: "false", addons: "FIRST_CLASS",
      "recipient[firstname]": "Ada", "recipient[lastname]": "Lovelace", "recipient[address1]": "123 Sample Street",
      "recipient[address2]": "Flat 1", "recipient[city]": "London", "recipient[county]": "Greater London",
      "recipient[postcode]": "SW1A 1AA", "recipient[country]": "GB",
    });
    expect(Buffer.from(request?.body as Uint8Array).includes(REF)).toBe(false);
    for (const side of ["front", "back"]) {
      const file = form.get(side) as File;
      expect(file.type).toBe("image/png");
      expect(Buffer.from(await file.arrayBuffer())).toEqual(png);
    }
    await expect(provider.status(item.providerOrderId)).resolves.toEqual({ status: "submitted", raw: "test" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("replays a 409 success with the same idempotency key and bytes", async () => {
    const { provider, fetchImpl } = setup({ test: false });
    const response = { success: true, data: { id: 12345, status: "printing" } };
    fetchImpl.mockResolvedValueOnce(json(response)).mockResolvedValueOnce(json(response, 409));
    const liveOrder: FulfilmentOrder = { ...order, ref: "scp_live_mocked-private-capability", mode: "live" };
    const first = await provider.submit(liveOrder);
    expect(first).toEqual([{ recipientIndex: 2, providerOrderId: "12345", status: "submitted", raw: "printing" }]);
    await expect(provider.submit(liveOrder)).resolves.toEqual(first);
    const [[, initial], [, retry]] = fetchImpl.mock.calls;
    expect(retry?.body).toEqual(initial?.body);
    expect(new Headers(retry?.headers).get("x-idempotency-key")).toBe(new Headers(initial?.headers).get("x-idempotency-key"));
    const form = await new Response(initial?.body, { headers: initial?.headers }).formData();
    expect(form.get("test")).toBeNull();
    expect(form.get("addons")).toBeNull();
  });

  it("maps address verification failure and suppresses other provider error details", async () => {
    const { provider, fetchImpl } = setup();
    fetchImpl.mockResolvedValueOnce(json({ success: false, error: "Recipient address could not be verified" }));
    await expect(provider.submit(order)).rejects.toMatchObject({ code: "address_invalid", opts: { field: "recipients.2.address", retryable: false } });
    fetchImpl.mockResolvedValueOnce(json({ success: false, error: "Private value in provider error" }, 503));
    await expect(provider.submit(order)).rejects.toMatchObject({
      code: "fulfilment_error", message: "stannp request failed (503): Postcard submission failed.", opts: { retryable: true },
    });
  });

  it("blocks a test order on a live provider and rejects bad local addresses before sending", async () => {
    const live = setup({ test: false });
    await expect(live.provider.submit(order)).rejects.toMatchObject({ code: "fulfilment_error" });
    expect(live.fetchImpl).not.toHaveBeenCalled();
    const { provider, fetchImpl } = setup();
    await expect(provider.submit({ ...order, items: [{ ...order.items[0], address: { ...order.items[0].address, postalCode: "" } }] }))
      .rejects.toMatchObject({ code: "address_invalid", opts: { field: "recipients.2.address.postalCode" } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("tags live postcards so a lost create response can be reconciled in reporting", async () => {
    const { provider, fetchImpl } = setup({ test: false });
    const ref = "scp_live_fixture";
    const tag = providerReference(ref, "stannp", 2);
    const card = { id: 42, type: "postcard", status: "printing", tags: tag };
    fetchImpl.mockResolvedValueOnce(json({ success: true, data: card }));
    await provider.submit({ ...order, mode: "live", ref });
    const [, request] = fetchImpl.mock.calls[0];
    const form = await new Response(request?.body, { headers: request?.headers }).formData();
    expect(form.get("tags")).toBe(tag);
    fetchImpl.mockResolvedValueOnce(json({ success: true, data: { success: true, data: { singles: [card] } } }));
    const dispatchedAt = new Date("2026-12-01T10:00:00Z");
    await expect(provider.lookupSubmission({ mode: "live", ref, index: 2, dispatchedAt, now: new Date("2026-12-02T10:00:00Z") }))
      .resolves.toMatchObject({ providerOrderId: "42", status: "submitted" });
    expect(fetchImpl.mock.calls[1][0]).toContain(`/reporting/list/2026-12-01/2026-12-02//${tag}`);
  });

  it("gets status and cancels using the documented mailpiece endpoints", async () => {
    const { provider, fetchImpl } = setup({ test: false });
    fetchImpl.mockResolvedValueOnce(json({ success: true, data: { id: 42, status: "dispatched", dispatched: "2026-12-10 12:00:00" } }));
    await expect(provider.status("42")).resolves.toEqual({ status: "mailed", raw: "dispatched" });
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api-eu1.stannp.com/v1/postcards/get/42");
    fetchImpl.mockResolvedValueOnce(json({ success: true, data: 1 }));
    await expect(provider.cancel("42")).resolves.toEqual({ cancelled: true });
    expect(fetchImpl.mock.calls[1]).toEqual(["https://api-eu1.stannp.com/v1/postcards/cancel", expect.objectContaining({ method: "POST", body: "id=42" })]);
    fetchImpl.mockResolvedValueOnce(json({ success: false, error: "The postcard cannot be cancelled" }, 422));
    await expect(provider.cancel("42")).resolves.toEqual({ cancelled: false });
  });
});
