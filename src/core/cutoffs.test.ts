import { describe, expect, it } from "vitest";
import { christmasCutoffs, cutoffFor, nextPrintRun, plannedProvider } from "./cutoffs";
import { quote } from "./pricing";
import { AppError } from "@/server/contracts";

describe("cutoffFor", () => {
  it("NL orders by 2026-12-20 23:59:59 Warsaw", () => {
    const c = cutoffFor("NL");
    expect(c.orderBy.toISOString()).toBe("2026-12-20T22:59:59.000Z");
    expect(c.deliveryDays).toEqual([1, 2]);
  });

  it("US uses the world-rest rule", () => {
    const c = cutoffFor("US");
    expect(c.orderBy.toISOString()).toBe("2026-12-08T22:59:59.000Z");
    expect(c.deliveryDays).toEqual([5, 14]);
  });

  it("FR uses the europe-rest rule", () => {
    const c = cutoffFor("FR");
    expect(c.orderBy.toISOString()).toBe("2026-12-15T22:59:59.000Z");
    expect(c.deliveryDays).toEqual([3, 6]);
  });

  it("explicit rules win over europe-rest", () => {
    expect(cutoffFor("DE").orderBy.toISOString()).toBe("2026-12-16T22:59:59.000Z");
    expect(cutoffFor("GB").deliveryDays).toEqual([2, 4]);
    expect(cutoffFor("CH").orderBy.toISOString()).toBe("2026-12-15T22:59:59.000Z");
    expect(cutoffFor("CH").deliveryDays).toEqual([2, 4]);
  });

  it("is case-insensitive and rejects blocked countries", () => {
    expect(cutoffFor("nl").deliveryDays).toEqual([1, 2]);
    expect(() => cutoffFor("RU")).toThrow(AppError);
  });
});

describe("late orders", () => {
  it("after the DE cutoff, quote flags the line and adds a late note", () => {
    const q = quote({ countries: ["DE"], currency: "EUR" }, new Date("2026-12-17T12:00:00Z"));
    expect(q.lines[0].likelyArrivesBeforeChristmas).toBe(false);
    expect(q.lines[0].orderBy).toBe("2026-12-16T22:59:59.000Z");
    expect(q.notes).toContain("Prices include VAT");
    expect(q.notes.some((n) => /after Christmas/i.test(n) && n.includes("DE"))).toBe(true);
  });

  it("is still on time exactly at the cutoff second", () => {
    const q = quote({ countries: ["NL"], currency: "EUR" }, new Date("2026-12-20T22:59:59.000Z"));
    expect(q.lines[0].likelyArrivesBeforeChristmas).toBe(true);
  });

  it("only flags the lines that missed their cutoff", () => {
    const q = quote({ countries: ["NL", "US"], currency: "EUR" }, new Date("2026-12-10T12:00:00Z"));
    expect(q.lines.map((l) => l.likelyArrivesBeforeChristmas)).toEqual([true, false]);
    const late = q.notes.find((n) => /after Christmas/i.test(n))!;
    expect(late).toContain("US");
    expect(late).not.toContain("NL");
  });
});

describe("nextPrintRun", () => {
  it("Friday after the run → Monday 06:00 Amsterdam", () => {
    expect(nextPrintRun(new Date("2026-12-04T06:30:00Z")).toISOString()).toBe("2026-12-07T05:00:00.000Z");
  });

  it("before the run on a weekday → same day", () => {
    expect(nextPrintRun(new Date("2026-12-03T04:59:59Z")).toISOString()).toBe("2026-12-03T05:00:00.000Z");
  });

  it("exactly at the run → next working day (strictly after)", () => {
    expect(nextPrintRun(new Date("2026-12-03T05:00:00Z")).toISOString()).toBe("2026-12-04T05:00:00.000Z");
  });

  it("weekend → Monday", () => {
    expect(nextPrintRun(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe("2026-12-07T05:00:00.000Z");
    expect(nextPrintRun(new Date("2026-12-06T23:30:00Z")).toISOString()).toBe("2026-12-07T05:00:00.000Z");
  });

  it("uses the Amsterdam local date near UTC midnight", () => {
    // Sun 23:30Z = Mon 00:30 Amsterdam → Mon 06:00
    expect(nextPrintRun(new Date("2026-12-06T23:30:00Z")).toISOString()).toBe("2026-12-07T05:00:00.000Z");
    // Thu 23:30Z = Fri 00:30 Amsterdam → Fri 06:00
    expect(nextPrintRun(new Date("2026-12-03T23:30:00Z")).toISOString()).toBe("2026-12-04T05:00:00.000Z");
  });

  it("handles summer time (CEST, UTC+2)", () => {
    expect(nextPrintRun(new Date("2026-07-01T12:00:00Z")).toISOString()).toBe("2026-07-02T04:00:00.000Z");
  });
});

describe("cutoffFor with a provider", () => {
  it("lob uses LOCAL_CUTOFF_RULES for US", () => {
    const c = cutoffFor("US", "lob");
    expect(c.orderBy.toISOString()).toBe("2026-12-11T22:59:59.000Z");
    // Lob: postcards by USPS First-Class take 5-7 business days.
    expect(c.deliveryDays).toEqual([5, 7]);
  });

  it("stannp uses LOCAL_CUTOFF_RULES for GB", () => {
    const c = cutoffFor("gb", "stannp");
    expect(c.orderBy.toISOString()).toBe("2026-12-16T22:59:59.000Z");
    expect(c.deliveryDays).toEqual([3, 5]);
  });

  it("defaults to print.one rules (US unchanged on Dec 8)", () => {
    expect(cutoffFor("US").orderBy.toISOString()).toBe("2026-12-08T22:59:59.000Z");
    expect(cutoffFor("US", "printone").orderBy.toISOString()).toBe("2026-12-08T22:59:59.000Z");
  });

  it("falls back to print.one rules when the local provider has no rule for the country", () => {
    expect(cutoffFor("DE", "lob").orderBy.toISOString()).toBe("2026-12-16T22:59:59.000Z");
    expect(cutoffFor("US", "stannp").orderBy.toISOString()).toBe("2026-12-08T22:59:59.000Z");
  });

  it("still rejects blocked countries", () => {
    expect(() => cutoffFor("RU", "lob")).toThrow(AppError);
  });
});

describe("plannedProvider", () => {
  it("routes US to Lob, GB to Stannp and everything else to print.one", () => {
    expect(plannedProvider("US")).toBe("lob");
    expect(plannedProvider(" gb ")).toBe("stannp");
    expect(plannedProvider("DE")).toBe("printone");
    expect(plannedProvider("CA")).toBe("printone");
  });
});

describe("christmasCutoffs", () => {
  it("lists one row per destination group with the planned supplier's dates, latest first", () => {
    expect(christmasCutoffs().map(({ countries, provider, orderBy, deliveryDays }) => ({ countries, provider, orderBy, deliveryDays })))
      .toEqual([
        { countries: ["NL"], provider: "printone", orderBy: "2026-12-20", deliveryDays: [1, 2] },
        { countries: ["BE", "LU", "DE", "IE"], provider: "printone", orderBy: "2026-12-16", deliveryDays: [2, 4] },
        { countries: ["GB"], provider: "stannp", orderBy: "2026-12-16", deliveryDays: [3, 5] },
        { countries: ["CH", "AT"], provider: "printone", orderBy: "2026-12-15", deliveryDays: [2, 4] },
        { countries: "europe-rest", provider: "printone", orderBy: "2026-12-15", deliveryDays: [3, 6] },
        { countries: ["US"], provider: "lob", orderBy: "2026-12-11", deliveryDays: [5, 7] },
        { countries: "world-rest", provider: "printone", orderBy: "2026-12-08", deliveryDays: [5, 14] },
      ]);
  });

  it("keeps a country on the print.one rule when it is routed to print.one", () => {
    const rows = christmasCutoffs(() => "printone");
    expect(rows.some((r) => r.provider !== "printone")).toBe(false);
    expect(rows.find((r) => Array.isArray(r.countries) && r.countries.includes("GB"))?.orderBy).toBe("2026-12-16");
  });

  it("agrees with cutoffFor for every explicitly listed country", () => {
    for (const row of christmasCutoffs()) {
      if (!Array.isArray(row.countries)) continue;
      for (const country of row.countries) {
        const c = cutoffFor(country, row.provider);
        expect(c.deliveryDays).toEqual(row.deliveryDays);
        expect(c.orderBy.toISOString().slice(0, 10)).toBe(row.orderBy);
      }
    }
  });
});

describe("nextPrintRun per supplier", () => {
  it("print.one skips Christmas Day and Boxing Day in the Netherlands", () => {
    // Thu 24 Dec after 06:00 → Fri 25 and Sat 26 are off → Mon 28 Dec 06:00 CET
    expect(nextPrintRun(new Date("2026-12-24T08:00:00Z"), "printone").toISOString()).toBe("2026-12-28T05:00:00.000Z");
    // Thu 31 Dec after 06:00 → Fri 1 Jan is a holiday → Mon 4 Jan
    expect(nextPrintRun(new Date("2026-12-31T08:00:00Z"), "printone").toISOString()).toBe("2027-01-04T05:00:00.000Z");
  });

  it("Lob closes each business day's run at 10:00 Pacific time", () => {
    // Fri 4 Dec 14:00Z = 06:00 PST → today's 10:00 PST run (18:00Z)
    expect(nextPrintRun(new Date("2026-12-04T14:00:00Z"), "lob").toISOString()).toBe("2026-12-04T18:00:00.000Z");
    // Fri 11 Dec 22:59Z (US order-by) = 14:59 PST → Monday's run
    expect(nextPrintRun(new Date("2026-12-11T22:59:59Z"), "lob").toISOString()).toBe("2026-12-14T18:00:00.000Z");
  });

  it("Lob has no production on 24, 25 and 31 December", () => {
    // Wed 23 Dec after the run → 24 and 25 off → Mon 28 Dec
    expect(nextPrintRun(new Date("2026-12-23T19:00:00Z"), "lob").toISOString()).toBe("2026-12-28T18:00:00.000Z");
    // Wed 30 Dec after the run → 31 Dec and 1 Jan off → Mon 4 Jan
    expect(nextPrintRun(new Date("2026-12-30T19:00:00Z"), "lob").toISOString()).toBe("2027-01-04T18:00:00.000Z");
  });

  it("Stannp prints on the next UK working day", () => {
    // Wed 16 Dec 22:59Z (GB order-by) → Thu 17 Dec
    expect(nextPrintRun(new Date("2026-12-16T22:59:59Z"), "stannp").toISOString()).toBe("2026-12-17T09:00:00.000Z");
    // Mon 7 Dec 08:00 → Tue 8 Dec, even before 09:00
    expect(nextPrintRun(new Date("2026-12-07T08:00:00Z"), "stannp").toISOString()).toBe("2026-12-08T09:00:00.000Z");
    // Sat 5 Dec → Mon 7 Dec
    expect(nextPrintRun(new Date("2026-12-05T12:00:00Z"), "stannp").toISOString()).toBe("2026-12-07T09:00:00.000Z");
  });

  it("Stannp skips the UK Christmas bank holidays (25 Dec, 28 Dec substitute for Boxing Day)", () => {
    // Thu 24 Dec → Fri 25 off, weekend, Mon 28 off → Tue 29 Dec
    expect(nextPrintRun(new Date("2026-12-24T12:00:00Z"), "stannp").toISOString()).toBe("2026-12-29T09:00:00.000Z");
  });

  it("defaults to print.one", () => {
    expect(nextPrintRun(new Date("2026-12-04T06:30:00Z")).toISOString()).toBe("2026-12-07T05:00:00.000Z");
  });
});
