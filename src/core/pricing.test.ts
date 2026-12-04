import { describe, expect, it } from "vitest";
import { CURRENCIES, PRICES, ZONES } from "./constants";
import { formatMoney, money } from "./money";
import { marginCheck, quote } from "./pricing";
import { AppError } from "@/server/contracts";

const NOW = new Date("2026-12-03T12:00:00Z");
const nbsp = (s: string) => s.replace(/\s/g, " ");

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : `non-AppError: ${String(e)}`;
  }
  return undefined;
}

describe("quote", () => {
  it("prices DE (europe) + US (world) in EUR", () => {
    const q = quote({ countries: ["DE", "US"] }, NOW);
    expect(q.total.amount).toBe(674);
    expect(q.total.currency).toBe("EUR");
    expect(q.total.formatted).toBe("€6.74");
    expect(q.lines[0].zone).toBe("europe");
    expect(q.lines[0].unitPrice.amount).toBe(325);
    expect(q.lines[1].zone).toBe("world");
    expect(q.lines[1].unitPrice.amount).toBe(349);
    expect(q.taxIncluded).toBe(true);
    expect(q.notes).toContain("Prices include VAT");
  });

  it("returns one line per card, in input order, with duplicates", () => {
    const q = quote({ countries: ["NL", "NL", "JP"] }, NOW);
    expect(q.lines.map((l) => l.country)).toEqual(["NL", "NL", "JP"]);
    expect(q.total.amount).toBe(325 + 325 + 349);
  });

  it("normalizes lowercase country codes", () => {
    const q = quote({ countries: ["de"] }, NOW);
    expect(q.lines[0].country).toBe("DE");
    expect(q.lines[0].zone).toBe("europe");
  });

  it("throws country_not_supported for a blocked country", () => {
    expect(codeOf(() => quote({ countries: ["RU"] }, NOW))).toBe("country_not_supported");
  });

  it("throws country_not_supported for an unknown ISO code", () => {
    expect(codeOf(() => quote({ countries: ["QQ"] }, NOW))).toBe("country_not_supported");
  });

  it("formats a quote for Poland in euros with locale pl", () => {
    const q = quote({ countries: ["PL"] }, NOW, { locale: "pl" });
    expect(q.total.currency).toBe("EUR");
    expect(nbsp(q.lines[0].unitPrice.formatted)).toBe("3,25 €");
    expect(nbsp(q.total.formatted)).toBe("3,25 €");
  });

  it("charges an order to the US alone in USD", () => {
    const q = quote({ countries: ["US", "us"] }, NOW);
    expect(q.total).toEqual({ amount: 2 * PRICES.USD.world, currency: "USD", formatted: "$6.98" });
    expect(q.lines.map((l) => [l.zone, l.unitPrice.amount, l.unitPrice.currency])).toEqual([["world", 349, "USD"], ["world", 349, "USD"]]);
  });

  it("charges an order to the UK alone in GBP", () => {
    const q = quote({ countries: ["GB"] }, NOW);
    expect(q.total).toEqual({ amount: PRICES.GBP.europe, currency: "GBP", formatted: "£2.99" });
    expect(q.lines[0].zone).toBe("europe");
  });

  it("charges a mixed order in EUR: a US card at the world price and a UK card at the europe price", () => {
    const q = quote({ countries: ["US", "GB"] }, NOW);
    expect(q.total.currency).toBe("EUR");
    expect(q.lines.map((l) => [l.country, l.zone, l.unitPrice.formatted])).toEqual([["US", "world", "€3.49"], ["GB", "europe", "€3.25"]]);
    expect(q.total.amount).toBe(PRICES.EUR.world + PRICES.EUR.europe);
  });

  it("ignores a currency in the input", () => {
    for (const currency of CURRENCIES) {
      expect(quote({ countries: ["FR", "US"], currency }, NOW).total).toMatchObject({ currency: "EUR", amount: 325 + 349 });
      expect(quote({ countries: ["US"], currency }, NOW).total).toMatchObject({ currency: "USD", amount: 349 });
      expect(quote({ countries: ["GB"], currency }, NOW).total).toMatchObject({ currency: "GBP", amount: 299 });
    }
  });

  it("has no late note before the cutoffs and reports the next print run", () => {
    const q = quote({ countries: ["DE"] }, NOW);
    expect(q.lines[0].likelyArrivesBeforeChristmas).toBe(true);
    expect(q.notes).toEqual(["Prices include VAT"]);
    // Thu 2026-12-03 12:00Z is after Thursday's 06:00 Amsterdam run → Fri 06:00 CET = 05:00Z
    expect(q.nextPrintRun).toBe("2026-12-04T05:00:00.000Z");
  });

  it("reports the print run that covers every card when suppliers differ", () => {
    const routeFor = (c: string) => (c === "US" ? "lob" as const : "printone" as const);
    // Thu 12:00Z: print.one next runs Fri 05:00Z; Lob's Thu 10:00 PST run (18:00Z) is still open.
    expect(quote({ countries: ["US"] }, NOW, { routeFor }).nextPrintRun).toBe("2026-12-03T18:00:00.000Z");
    expect(quote({ countries: ["DE", "US"] }, NOW, { routeFor }).nextPrintRun).toBe("2026-12-04T05:00:00.000Z");
  });
});

describe("money", () => {
  it("builds a Money value with a formatted string", () => {
    expect(money(325, "EUR")).toEqual({ amount: 325, currency: "EUR", formatted: "€3.25" });
  });

  it("formats with Intl for the given locale", () => {
    expect(formatMoney(399, "USD")).toBe("$3.99");
    expect(nbsp(formatMoney(1399, "PLN", "pl"))).toBe("13,99 zł");
    expect(nbsp(formatMoney(7900, "CZK", "cs"))).toBe("79,00 Kč");
  });

  it("rejects non-integer minor units", () => {
    expect(() => money(3.5, "EUR")).toThrow();
  });
});

describe("marginCheck", () => {
  it("covers every currency and zone", () => {
    const rows = marginCheck();
    expect(rows).toHaveLength(CURRENCIES.length * ZONES.length);
    for (const c of CURRENCIES) for (const z of ZONES) expect(rows.some((r) => r.currency === c && r.zone === z)).toBe(true);
  });

  it("every currency and zone nets at least €0.25 per single card", () => {
    for (const row of marginCheck()) {
      expect(row.netEurCents, `${row.currency}/${row.zone}`).toBeGreaterThanOrEqual(25);
    }
  });

  it("matches the worked example (EUR europe at 23% VAT, EUR settlement ≈ €0.46)", () => {
    const row = marginCheck().find((r) => r.currency === "EUR" && r.zone === "europe")!;
    expect(row.netEurCents).toBeGreaterThan(40);
    expect(row.netEurCents).toBeLessThan(50);
  });
});

describe("quote with provider routing", () => {
  const localRoute = (country: string) => country === "US" ? "lob" : country === "GB" ? "stannp" : "printone";

  it("uses the Lob cutoff for a US line routed to lob", () => {
    const q = quote({ countries: ["US", "FR"] }, NOW, { routeFor: localRoute });
    expect(q.lines[0].orderBy).toBe("2026-12-11T22:59:59.000Z");
    expect(q.lines[1].orderBy).toBe("2026-12-15T22:59:59.000Z");
  });

  it("is on time for a US card on Dec 10 via lob but late via print.one", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(quote({ countries: ["US"] }, now, { routeFor: localRoute }).lines[0].likelyArrivesBeforeChristmas).toBe(true);
    expect(quote({ countries: ["US"] }, now).lines[0].likelyArrivesBeforeChristmas).toBe(false);
  });

  it("passes the normalized country code to routeFor and keeps prices and the public shape", () => {
    const seen: string[] = [];
    const q = quote({ countries: [" us "] }, NOW, {
      routeFor: (c) => {
        seen.push(c);
        return "lob";
      },
    });
    expect(seen).toEqual(["US"]);
    expect(q.lines[0].unitPrice).toMatchObject({ amount: PRICES.USD.world, currency: "USD" });
    expect(Object.keys(q.lines[0]).sort()).toEqual(
      ["country", "estimatedDeliveryDays", "likelyArrivesBeforeChristmas", "orderBy", "unitPrice", "zone"].sort(),
    );
  });
});

describe("marginCheck with local routes", () => {
  it("accounts for local-route costs in the zones they serve", () => {
    const local = { lob: 10_000, stannp: 50 };
    const rows = marginCheck({ localCosts: local });
    // A huge Lob cost must drag every world row negative; europe rows are unaffected by Lob.
    for (const r of rows.filter((r) => r.zone === "world")) expect(r.netEurCents).toBeLessThan(0);
    for (const r of rows.filter((r) => r.zone === "europe")) expect(r.netEurCents).toBeGreaterThan(0);
  });

  it("stays at least €0.25 per card with the configured local costs", () => {
    for (const row of marginCheck()) expect(row.netEurCents, `${row.currency}/${row.zone}`).toBeGreaterThanOrEqual(25);
  });
});
