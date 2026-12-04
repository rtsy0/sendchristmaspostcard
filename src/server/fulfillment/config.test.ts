import { describe, expect, it } from "vitest";
import { lobApiKey, printoneCampaignIds, providerConfigured, stannpSettings } from "./config";

describe("providerConfigured", () => {
  it("print.one always counts as configured (it is the fallback)", () => {
    expect(providerConfigured("printone", "test", {})).toBe(true);
    expect(providerConfigured("printone", "live", {})).toBe(true);
  });

  it("lob needs the key for the mode", () => {
    const env = { LOB_TEST_API_KEY: "test_abc" };
    expect(providerConfigured("lob", "test", env)).toBe(true);
    expect(providerConfigured("lob", "live", env)).toBe(false);
    expect(providerConfigured("lob", "live", { LOB_LIVE_API_KEY: "live_abc" })).toBe(true);
  });

  it("ignores blank keys", () => {
    expect(providerConfigured("lob", "test", { LOB_TEST_API_KEY: "  " })).toBe(false);
    expect(providerConfigured("stannp", "test", { STANNP_API_KEY: "" })).toBe(false);
  });

  it("stannp uses one key for both modes", () => {
    const env = { STANNP_API_KEY: "k" };
    expect(providerConfigured("stannp", "test", env)).toBe(true);
    expect(providerConfigured("stannp", "live", env)).toBe(true);
    expect(providerConfigured("stannp", "live", {})).toBe(false);
  });
});

describe("settings helpers", () => {
  it("lobApiKey picks the key for the mode and throws when missing", () => {
    expect(lobApiKey("test", { LOB_TEST_API_KEY: "test_x", LOB_LIVE_API_KEY: "live_y" })).toBe("test_x");
    expect(lobApiKey("live", { LOB_TEST_API_KEY: "test_x", LOB_LIVE_API_KEY: "live_y" })).toBe("live_y");
    expect(() => lobApiKey("live", {})).toThrow();
  });

  it("stannpSettings sets test=true in test mode and reads the first-class switch", () => {
    expect(stannpSettings("test", { STANNP_API_KEY: "k" })).toEqual({ apiKey: "k", test: true, firstClass: false });
    expect(stannpSettings("live", { STANNP_API_KEY: "k", STANNP_FIRST_CLASS: "true" })).toEqual({
      apiKey: "k",
      test: false,
      firstClass: true,
    });
    expect(() => stannpSettings("live", {})).toThrow();
  });
});

describe("printoneCampaignIds", () => {
  it("reads one trimmed campaign id per card format and skips blanks", () => {
    expect(printoneCampaignIds({ PRINTONE_CAMPAIGN_A6: " cmp_a6 ", PRINTONE_CAMPAIGN_SQUARE: "" })).toEqual({ a6: "cmp_a6" });
    expect(printoneCampaignIds({ PRINTONE_CAMPAIGN_A6: "cmp_a6", PRINTONE_CAMPAIGN_SQUARE: "cmp_sq" })).toEqual({ a6: "cmp_a6", square: "cmp_sq" });
    expect(printoneCampaignIds({})).toEqual({});
  });
});
