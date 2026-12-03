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
    const q = quote({ countries: ["DE", "US"], currency: "EUR" }, NOW);
    expect(q.total.amount).toBe(675);
    expect(q.total.currency).toBe("EUR");
    expect(q.total.formatted).toBe("€6.75");
    expect(q.lines[0].zone).toBe("europe");
    expect(q.lines[0].unitPrice.amount).toBe(325);
    expect(q.lines[1].zone).toBe("world");
    expect(q.lines[1].unitPrice.amount).toBe(350);
    expect(q.taxIncluded).toBe(true);
    expect(q.notes).toContain("Prices include VAT");
  });

  it("returns one line per card, in input order, with duplicates", () => {
    const q = quote({ countries: ["NL", "NL", "JP"], currency: "EUR" }, NOW);
    expect(q.lines.map((l) => l.country)).toEqual(["NL", "NL", "JP"]);
    expect(q.total.amount).toBe(325 + 325 + 350);
  });

  it("normalizes lowercase country codes", () => {
    const q = quote({ countries: ["de"], currency: "EUR" }, NOW);
    expect(q.lines[0].country).toBe("DE");
    expect(q.lines[0].zone).toBe("europe");
  });

  it("throws country_not_supported for a blocked country", () => {
    expect(codeOf(() => quote({ countries: ["RU"], currency: "EUR" }, NOW))).toBe("country_not_supported");
  });

  it("throws country_not_supported for an unknown ISO code", () => {
    expect(codeOf(() => quote({ countries: ["QQ"], currency: "EUR" }, NOW))).toBe("country_not_supported");
  });

  it("formats a PLN quote as 13,99 zł with locale pl", () => {
    const q = quote({ countries: ["PL"], currency: "PLN" }, NOW, { locale: "pl" });
    expect(nbsp(q.lines[0].unitPrice.formatted)).toBe("13,99 zł");
    expect(nbsp(q.total.formatted)).toBe("13,99 zł");
  });

  it("uses PRICES for every currency and zone", () => {
    for (const currency of CURRENCIES) {
      const q = quote({ countries: ["FR", "US"], currency }, NOW);
      expect(q.lines[0].unitPrice.amount).toBe(PRICES[currency].europe);
      expect(q.lines[1].unitPrice.amount).toBe(PRICES[currency].world);
      expect(q.total.amount).toBe(PRICES[currency].europe + PRICES[currency].world);
    }
  });

  it("has no late note before the cutoffs and reports the next print run", () => {
    const q = quote({ countries: ["DE"], currency: "EUR" }, NOW);
    expect(q.lines[0].likelyArrivesBeforeChristmas).toBe(true);
    expect(q.notes).toEqual(["Prices include VAT"]);
    // Thu 2026-12-03 12:00Z is after Thursday's 06:00 Amsterdam run → Fri 06:00 CET = 05:00Z
    expect(q.nextPrintRun).toBe("2026-12-04T05:00:00.000Z");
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

  it("matches the spec's worked example (EUR europe ≈ €0.45)", () => {
    const row = marginCheck().find((r) => r.currency === "EUR" && r.zone === "europe")!;
    expect(row.netEurCents).toBeGreaterThan(40);
    expect(row.netEurCents).toBeLessThan(50);
  });
});
