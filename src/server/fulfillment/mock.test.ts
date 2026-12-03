import { describe, expect, it } from "vitest";
import type { FulfilmentOrder } from "@/server/contracts";
import { createMockProvider } from "./mock";

const order = (ref = "scp_test_aaaa", n = 3): FulfilmentOrder => ({
  ref,
  mode: "test",
  format: "a6",
  orientation: "landscape",
  printProfile: "printone_a6",
  items: Array.from({ length: n }, (_, i) => ({
    recipientIndex: i,
    address: { name: `R${i}`, line1: `Street ${i + 1}`, postalCode: "10115", city: "Berlin", country: "DE" },
    frontKey: "f",
    backKey: `b${i}`,
  })),
});

describe("mock fulfilment provider", () => {
  it("is deterministic: ids are mock_{ref}_{index} and status is submitted", async () => {
    const a = createMockProvider();
    const b = createMockProvider();
    const ra = await a.submit(order());
    const rb = await b.submit(order());
    expect(ra).toEqual(rb);
    expect(ra).toEqual([
      { recipientIndex: 0, providerOrderId: "mock_scp_test_aaaa_0", status: "submitted", raw: "order_created" },
      { recipientIndex: 1, providerOrderId: "mock_scp_test_aaaa_1", status: "submitted", raw: "order_created" },
      { recipientIndex: 2, providerOrderId: "mock_scp_test_aaaa_2", status: "submitted", raw: "order_created" },
    ]);
    expect(a.name).toBe("mock");
  });

  it("is idempotent on (ref, recipientIndex)", async () => {
    const p = createMockProvider();
    const first = await p.submit(order());
    const again = await p.submit(order());
    expect(again).toEqual(first);
    expect(p.submittedCount()).toBe(3);
  });

  it("progresses submitted → printed → mailed over time (clock injected)", async () => {
    let t = Date.parse("2026-12-03T20:00:00Z");
    const p = createMockProvider({ now: () => new Date(t), printAfterMs: 60_000, mailAfterMs: 120_000 });
    const [item] = await p.submit(order("scp_test_clock", 1));
    expect(await p.status(item.providerOrderId)).toEqual({ status: "submitted", raw: "order_created" });
    t += 60_000;
    expect(await p.status(item.providerOrderId)).toEqual({ status: "printed", raw: "order_pdf_delivered" });
    t += 60_000;
    expect(await p.status(item.providerOrderId)).toEqual({ status: "mailed", raw: "mock_mailed" });
  });

  it("can cancel before printing but not after", async () => {
    let t = 0;
    const p = createMockProvider({ now: () => new Date(t), printAfterMs: 1000, mailAfterMs: 2000 });
    const [a, b] = await p.submit(order("scp_test_cancel", 2));
    await expect(p.cancel(a.providerOrderId)).resolves.toEqual({ cancelled: true });
    expect((await p.status(a.providerOrderId)).status).toBe("cancelled");
    t = 1500;
    await expect(p.cancel(b.providerOrderId)).resolves.toEqual({ cancelled: false });
    expect((await p.status(b.providerOrderId)).status).toBe("printed");
    // A cancelled item stays cancelled on resubmit.
    const again = await p.submit(order("scp_test_cancel", 2));
    expect(again[0].status).toBe("cancelled");
  });

  it("answers status for ids it has not seen (another serverless instance) as submitted", async () => {
    const p = createMockProvider();
    await expect(p.status("mock_scp_test_zzz_4")).resolves.toEqual({ status: "submitted", raw: "order_created" });
  });

  it("validates addresses with print.one's documented rules", async () => {
    const p = createMockProvider();
    const base = { name: "N", line1: "Kerkstraat 1", city: "Amsterdam", country: "NL" };
    await expect(p.validateAddress!({ ...base, postalCode: "1234 ab" })).resolves.toEqual({ valid: true });
    expect((await p.validateAddress!({ ...base, postalCode: "123" })).valid).toBe(false);
    expect((await p.validateAddress!({ ...base, country: "DE", postalCode: "1011" })).valid).toBe(false);
    expect((await p.validateAddress!({ ...base, country: "BE", postalCode: "1000" })).valid).toBe(true);
    expect((await p.validateAddress!({ ...base, line1: "Kerkstraat", postalCode: "1234AB" })).reason).toMatch(/house number/);
  });

  it("rejects an invalid address on submit with address_invalid, like print.one", async () => {
    const p = createMockProvider();
    const o = order("scp_test_bad", 1);
    o.items[0].address.postalCode = "abc";
    await expect(p.submit(o)).rejects.toMatchObject({ code: "address_invalid", opts: { field: "recipients.0.address" } });
  });

  it("refuses live orders", async () => {
    const p = createMockProvider();
    await expect(p.submit({ ...order(), mode: "live" })).rejects.toMatchObject({ code: "fulfilment_error" });
  });
});
