import { describe, expect, it } from "vitest";
import { LIMITS, PRICES } from "./constants";
import { assertMppAmountAllowed, mppAmount, mppCapExceeded, mppPaymentKey, mppScope } from "./mpp";

describe("mppAmount", () => {
  it.each([
    [325, "EUR", "3.25"], [650, "EUR", "6.50"], [1000, "EUR", "10.00"], [5, "EUR", "0.05"], [8900, "CZK", "89.00"], [112_500, "SEK", "1125.00"],
  ] as const)("turns %i %s minor units into the decimal string %s", (minor, currency, amount) => {
    expect(mppAmount(minor, currency)).toEqual({ amount, decimals: 2 });
  });

  it.each([0, -1, 3.5, Number.NaN])("refuses %s", (minor) => {
    expect(() => mppAmount(minor, "EUR")).toThrow(RangeError);
  });
});

describe("mppCapExceeded", () => {
  it("allows exactly the EUR cap and refuses one cent more", () => {
    expect(mppCapExceeded(LIMITS.mppMaxOrderMinor, "EUR")).toBe(false);
    expect(mppCapExceeded(LIMITS.mppMaxOrderMinor + 1, "EUR")).toBe(true);
  });

  it("compares other currencies by their EUR equivalent, not their minor units", () => {
    // Two cards in CZK are 17,800 minor units but only about EUR 7.
    expect(mppCapExceeded(2 * PRICES.CZK.world, "CZK")).toBe(false);
    expect(mppCapExceeded(25 * PRICES.CZK.world, "CZK")).toBe(true);
    expect(mppCapExceeded(25 * PRICES.PLN.world, "PLN")).toBe(false);
    expect(mppCapExceeded(25 * PRICES.CHF.world, "CHF")).toBe(true);
  });
});

describe("assertMppAmountAllowed", () => {
  it("accepts a total within maxAmount and the cap", () => {
    expect(() => assertMppAmountAllowed({ total: 650, currency: "EUR", maxAmount: 650 })).not.toThrow();
    expect(() => assertMppAmountAllowed({ total: 650, currency: "EUR" })).not.toThrow();
  });

  it("refuses a total above the agent's maxAmount", () => {
    expect(() => assertMppAmountAllowed({ total: 650, currency: "EUR", maxAmount: 649 }))
      .toThrow(expect.objectContaining({ code: "amount_exceeds_max", opts: expect.objectContaining({ field: "maxAmount", status: 422 }) }));
  });

  it("refuses a total above the machine payment cap even when maxAmount allows it", () => {
    const total = 25 * PRICES.CHF.world;
    expect(() => assertMppAmountAllowed({ total, currency: "CHF", maxAmount: total }))
      .toThrow(expect.objectContaining({ code: "amount_exceeds_max", opts: expect.objectContaining({ status: 409 }) }));
  });
});

describe("mppPaymentKey", () => {
  it("is stable for one order and token, and differs per order and per token", () => {
    const key = mppPaymentKey("order-a", "spt_1");
    expect(key).toBe(mppPaymentKey("order-a", "spt_1"));
    expect(key).not.toBe(mppPaymentKey("order-b", "spt_1"));
    expect(key).not.toBe(mppPaymentKey("order-a", "spt_2"));
    expect(key).toMatch(/^scp-mpp-order-a-[a-f0-9]{32}$/);
    expect(key).not.toContain("spt_1");
  });
});

describe("mppScope", () => {
  it("binds a challenge to one order without repeating its reference", () => {
    const ref = `scp_test_${"a".repeat(32)}`;
    expect(mppScope(ref)).toBe(mppScope(ref));
    expect(mppScope(ref)).not.toBe(mppScope(`scp_test_${"b".repeat(32)}`));
    expect(mppScope(ref)).not.toContain(ref);
  });
});
