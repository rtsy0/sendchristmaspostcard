import { describe, expect, it } from "vitest";
import { CURRENCIES, OFFERED_CURRENCIES } from "./constants";
import { CURRENCY_RULE, orderCurrency } from "./currency";

describe("orderCurrency", () => {
  it("charges USD when every card goes to the US", () => {
    expect(orderCurrency(["US"])).toBe("USD");
    expect(orderCurrency(["US", "us", " US "])).toBe("USD");
  });

  it("charges GBP when every card goes to the UK", () => {
    expect(orderCurrency(["GB"])).toBe("GBP");
    expect(orderCurrency(["gb", "GB"])).toBe("GBP");
  });

  it("charges EUR for every other country", () => {
    for (const country of ["DE", "NL", "PL", "CH", "SE", "DK", "CZ", "CA", "AU", "JP", "IE", "JE", "PR"]) {
      expect(orderCurrency([country]), country).toBe("EUR");
    }
  });

  it("charges EUR for any mix, including the US with the UK", () => {
    expect(orderCurrency(["US", "GB"])).toBe("EUR");
    expect(orderCurrency(["US", "DE"])).toBe("EUR");
    expect(orderCurrency(["GB", "FR", "GB"])).toBe("EUR");
  });

  it("falls back to EUR for an empty list", () => {
    expect(orderCurrency([])).toBe("EUR");
  });

  it("only ever returns an offered currency", () => {
    expect(OFFERED_CURRENCIES).toEqual(["EUR", "USD", "GBP"]);
    for (const c of OFFERED_CURRENCIES) expect(CURRENCIES).toContain(c);
  });
});

describe("CURRENCY_RULE", () => {
  it("states the rule in one sentence", () => {
    expect(CURRENCY_RULE).toBe("The currency follows the destinations: USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR.");
  });
});
