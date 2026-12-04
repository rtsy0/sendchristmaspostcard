import { describe, expect, it } from "vitest";
import { getFulfilmentProvider } from "./index";

const readBlob = async () => Buffer.alloc(0);

describe("getFulfilmentProvider", () => {
  it("test mode without a print.one test key uses the mock", () => {
    expect(getFulfilmentProvider("test", { env: {} }).name).toBe("mock");
  });

  it("test mode with PRINTONE_TEST_API_KEY uses print.one", () => {
    expect(getFulfilmentProvider("test", { env: { PRINTONE_TEST_API_KEY: "t" }, readBlob }).name).toBe("printone");
  });

  it("test mode with a key but no blob reader fails loudly instead of silently mocking", () => {
    expect(() => getFulfilmentProvider("test", { env: { PRINTONE_TEST_API_KEY: "t" } })).toThrowError(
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
