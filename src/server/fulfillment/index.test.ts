import { describe, expect, it } from "vitest";
import type { FulfilmentOrder } from "@/server/contracts";
import { getFulfilmentProvider } from "./index";
import { fakeFetch, json, png } from "./test-helpers";

const readBlob = async () => Buffer.alloc(0);

describe("getFulfilmentProvider", () => {
  it("test mode without a print.one test key uses the mock", () => {
    expect(getFulfilmentProvider("test", { env: {} }).name).toBe("mock");
  });

  it("simulates submission in test mode even when every print.one variable is set", async () => {
    const { fetch, calls } = fakeFetch({
      "GET /v3/campaigns/*/items": () => json(200, { data: [], meta: { totalPages: 0 } }),
      "POST /v3/campaigns/*/items": () => json(201, { data: { id: "unexpected_job", status: "order_created" } }),
    });
    const ref = "scp_test_mistyped_key";
    const order: FulfilmentOrder = {
      ref, mode: "test", format: "a6", orientation: "landscape", printProfile: "printone_a6",
      items: [{ recipientIndex: 0, address: { name: "Recipient", line1: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE" }, frontKey: "front", backKey: "back" }],
    };
    const image = await png(1819, 1311);
    const env = {
      LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "live_fixture", PRINTONE_TEST_API_KEY: "live_fixture", PRINTONE_CAMPAIGN_A6: "cmp_a6",
      PRINT_FILE_URL_SECRET: "print-file-url-secret-for-tests-0123456789",
    };
    for (const legacyTestOrder of [false, true]) {
      const adapter = getFulfilmentProvider("test", { env, readBlob: async () => image, fetch, legacyTestOrder });
      expect(adapter.name).toBe("mock");
      await expect(adapter.submit(order)).resolves.toMatchObject([{ providerOrderId: `mock_${ref}_0`, status: "submitted" }]);
    }
    expect(calls).toEqual([]);
  });

  it("passes the per-format campaign ids to the live print.one adapter", async () => {
    const { fetch, calls } = fakeFetch({ "GET /v3/campaigns/*/items/*": () => json(200, { data: { id: "ord_1", status: "order_created" } }) });
    const env = { LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "live_fixture", PRINTONE_CAMPAIGN_A6: " cmp_a6 ", PRINTONE_CAMPAIGN_SQUARE: "cmp_sq" };
    const adapter = getFulfilmentProvider("live", { env, readBlob, fetch });
    await expect(adapter.status("ord_1")).resolves.toMatchObject({ status: "submitted" });
    expect(calls.map(({ url }) => url.pathname)).toEqual(["/v3/campaigns/cmp_a6/items/ord_1"]);
    expect(calls[0].headers.get("x-api-key")).toBe("live_fixture");
  });

  it("passes PRINT_FILE_URL_SECRET to the live print.one adapter and fails closed without it", async () => {
    const order: FulfilmentOrder = {
      ref: "scp_live_0123456789abcdef0123456789abcdef", mode: "live", format: "a6", orientation: "landscape", printProfile: "printone_a6",
      items: [{ recipientIndex: 0, address: { name: "R", line1: "1 Road", city: "Berlin", postalCode: "10115", country: "DE" },
        frontKey: `live/print/${"f".repeat(32)}.png`, backKey: `live/print/${"b".repeat(32)}.png` }],
    };
    const env = { LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "live_fixture", PRINTONE_CAMPAIGN_A6: "cmp_a6" };
    const image = await png(1819, 1311);
    const routes = {
      "GET /v3/campaigns/*/items": () => json(200, { data: [], meta: { totalPages: 0 } }),
      "POST /v3/campaigns/*/items": () => json(201, { data: { id: "ord_1", status: "order_created" } }),
    };
    const unset = fakeFetch(routes);
    await expect(getFulfilmentProvider("live", { env, readBlob: async () => image, fetch: unset.fetch }).submit(order)).rejects.toMatchObject({
      code: "fulfilment_error", opts: { retryable: true, hint: expect.stringContaining("PRINT_FILE_URL_SECRET") },
    });
    expect(unset.calls).toEqual([]);

    const set = fakeFetch(routes);
    const adapter = getFulfilmentProvider("live", { env: { ...env, PRINT_FILE_URL_SECRET: "print-file-url-secret-for-tests-0123456789" }, readBlob: async () => image, fetch: set.fetch });
    await expect(adapter.submit(order)).resolves.toMatchObject([{ providerOrderId: "cmp_a6:ord_1" }]);
    const vars = (set.calls.at(-1)!.body as { mergeVariables: Record<string, string> }).mergeVariables;
    expect(vars.back).toMatch(/^https:\/\/[^/]+\/api\/fulfilment\/files\/a6\.live\.b{32}\./);
  });

  it("requires a blob reader for configured live printing", () => {
    expect(() => getFulfilmentProvider("live", { env: { LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "live_fixture" } })).toThrowError(
      expect.objectContaining({ code: "fulfilment_error" }),
    );
  });

  it("live mode requires LIVE_MODE_ENABLED=true and a live key", () => {
    expect(() => getFulfilmentProvider("live", { env: {}, readBlob })).toThrowError(expect.objectContaining({ code: "live_mode_unavailable" }));
    expect(() => getFulfilmentProvider("live", { env: { PRINTONE_LIVE_API_KEY: "l" }, readBlob })).toThrowError(
      expect.objectContaining({ code: "live_mode_unavailable" }),
    );
    expect(() => getFulfilmentProvider("live", { env: { LIVE_MODE_ENABLED: "true" }, readBlob })).toThrowError(
      expect.objectContaining({ code: "live_mode_unavailable" }),
    );
    expect(getFulfilmentProvider("live", { env: { LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "l" }, readBlob }).name).toBe("printone");
  });

  it("never uses the live key for test mode or the test key for live mode", () => {
    const env = { LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "live_key" };
    expect(getFulfilmentProvider("test", { env, readBlob }).name).toBe("mock");
  });

  it("returns the same mock instance across calls so in-memory state persists", () => {
    expect(getFulfilmentProvider("test", { env: {} })).toBe(getFulfilmentProvider("test", { env: {} }));
  });

  it("selects Lob or Stannp for a configured persisted test route", () => {
    expect(getFulfilmentProvider("test", { provider: "lob", env: { LOB_TEST_API_KEY: "test_key" }, readBlob }).name).toBe("lob");
    expect(getFulfilmentProvider("test", { provider: "stannp", env: { STANNP_API_KEY: "test_key" }, readBlob }).name).toBe("stannp");
  });

  it("keeps a mistyped Lob live key out of test mode", () => {
    const env = { PRINTONE_TEST_API_KEY: "test_key", LOB_TEST_API_KEY: "live_key" };
    expect(getFulfilmentProvider("test", { provider: "lob", env, readBlob }).name).toBe("mock");
  });

  it("requires both the live flag and the persisted route's key for live mode", () => {
    expect(() => getFulfilmentProvider("live", { provider: "stannp", env: { STANNP_API_KEY: "key" }, readBlob }))
      .toThrowError(expect.objectContaining({ code: "live_mode_unavailable" }));
    expect(() => getFulfilmentProvider("live", { provider: "lob", env: { LIVE_MODE_ENABLED: "true", PRINTONE_LIVE_API_KEY: "key" }, readBlob }))
      .toThrowError(expect.objectContaining({ code: "live_mode_unavailable" }));
  });
});
