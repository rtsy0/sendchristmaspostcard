import { describe, expect, it } from "vitest";
import { cutoffFor, nextPrintRun } from "./cutoffs";
import { quote } from "./pricing";
import { AppError } from "@/server/contracts";
import { LOCAL_CUTOFF_RULES } from "./constants";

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
    expect(c.orderBy.toISOString()).toBe("2026-12-14T22:59:59.000Z");
  });

  it("stannp uses LOCAL_CUTOFF_RULES for GB", () => {
    const rule = LOCAL_CUTOFF_RULES.stannp.find((r) => r.countries.includes("GB"))!;
    const c = cutoffFor("gb", "stannp");
    expect(c.orderBy.toISOString().slice(0, 10)).toBe(rule.orderBy);
    expect(c.deliveryDays).toEqual(rule.deliveryDays);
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
