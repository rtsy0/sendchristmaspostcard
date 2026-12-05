/**
 * The published competitor prices, stamp prices and carrier dates are hand-copied from the research files in
 * docs/gtm/research. These tests tie each figure back to its research row, so a typo, a non-publishable row or a
 * date the operator never gave fails here instead of going live.
 */
import { PRICES } from "@/core/constants";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allGuides } from ".";
import { COMPETITOR_OFFERS } from "./competitor-prices";
import { CARRIER_DEADLINES } from "./posting-deadlines";
import { STAMP_ROWS } from "./stamp-prices";

const research = (file: string) => JSON.parse(readFileSync(join(process.cwd(), "docs/gtm/research", file), "utf8"));

type ResearchPrice = { route: string; product: string; amount: number; currency: string; publishable: boolean };
type ResearchService = { name: string; prices: ResearchPrice[] };

const baseName = (service: string) => service.replace(/ membership$/, "").replace(/ \(app\)$/, "");
const isService = (researchName: string, base: string) => researchName === base || researchName.startsWith(`${base} (`) || researchName.startsWith(`${base}:`);

describe("competitor prices match publishable research rows", () => {
  const services: ResearchService[] = research("competitors.json");

  it.each(COMPETITOR_OFFERS.map((o) => [`${o.service} ${o.market} ${o.product}`, o] as const))("%s", (_, offer) => {
    const base = baseName(offer.service);
    const service = services.find((s) => isService(s.name, base));
    expect(service, base).toBeDefined();
    const route = offer.market === "uk" ? "domestic" : offer.market;
    const products = offer.product === "postcard" ? ["postcard"] : ["greeting card", "card"];
    const match = service!.prices.find((p) =>
      p.route === route && products.includes(p.product) && p.currency === offer.currency && Math.round(p.amount * 100) === offer.amount);
    expect(match, `${base}: no research row for ${offer.amount} ${offer.currency} (${route}, ${offer.product})`).toBeDefined();
    expect(match!.publishable).toBe(true);
  });

  // The other direction: a publishable postcard price at or below ours can't be left off the comparison. Only the
  // currencies the comparison tables show are checked; CHF and PLN rows (Swiss Post's PostCard Creator) have no table.
  it("lists every publishable postcard price at or below ours in EUR, GBP or USD", () => {
    const shown = ["EUR", "GBP", "USD"] as const;
    for (const service of services) {
      for (const price of service.prices) {
        const currency = shown.find((c) => c === price.currency);
        if (!currency || !price.publishable || price.product !== "postcard") continue;
        if (Math.round(price.amount * 100) > Math.max(...Object.values(PRICES[currency]))) continue;
        const listed = COMPETITOR_OFFERS.some((o) =>
          isService(service.name, baseName(o.service)) && o.currency === currency && o.amount === Math.round(price.amount * 100));
        expect(listed, `${service.name}: ${price.amount} ${currency} (${price.route})`).toBe(true);
      }
    }
  });
});

describe("stamp prices match the operators' research rows", () => {
  const operators: { operator: string; prices: { item: string; amount: number; currency: string }[] }[] = research("stamp-prices-2026.json").operators;

  it.each(STAMP_ROWS.map((r) => [r.operator, r] as const))("%s", (_, row) => {
    const op = operators.find((o) => o.operator === row.operator)!;
    expect(op, row.operator).toBeDefined();
    const amount = (pattern: RegExp) => op.prices.find((p) => pattern.test(p.item) && p.currency === row.currency)?.amount;
    expect(Math.round(amount(/to Europe$/)! * 100)).toBe(row.toEurope);
    expect(Math.round(amount(/to rest of world$/)! * 100)).toBe(row.toWorld);
    if (row.toUS !== null) expect(Math.round(amount(/to USA$/)! * 100)).toBe(row.toUS);
  });
});

type ResearchDate = { service: string; to?: string; lastDate: string; conflict?: string };

/** Words that every row shares, so they say nothing about which service or destination a row is. */
const FILLER = new Set(["and", "the", "of", "for", "with", "within", "mail", "post", "cards", "card", "letters", "rest", "sending", "tab"]);
const words = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !FILLER.has(w)));
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;
const likeness = (a: Set<string>, b: Set<string>) => overlap(a, b) / new Set([...a, ...b]).size || 0;

/** The research rows a page row stands for: the closest service by name and, abroad, every research destination the row names in full. */
function researchRowsFor(rows: ResearchDate[], service: string, to?: string) {
  const wanted = words(service);
  const best = Math.max(...rows.map((r) => likeness(wanted, words(r.service))));
  const sameService = best > 0 ? rows.filter((r) => likeness(wanted, words(r.service)) === best) : rows;
  if (to === undefined) return sameService;
  const named = words(to);
  const inRow = sameService.filter((r) => [...words(r.to ?? "")].every((w) => named.has(w)));
  // "Outside Europe" names "Europe" too: keep the most specific research destination.
  const within = (a: ResearchDate, b: ResearchDate) => words(b.to ?? "").size > words(a.to ?? "").size && [...words(a.to ?? "")].every((w) => words(b.to ?? "").has(w));
  return inRow.filter((r) => !inRow.some((other) => within(r, other)));
}

/** A date the research row allows: its own, or one named in a conflict the operator's own page contains. */
const allowedDates = (row: ResearchDate) =>
  [row.lastDate, ...[...(row.conflict ?? "").matchAll(/(\d{1,2}) December/g)].map(([, day]) => `2026-12-${day.padStart(2, "0")}`)];

describe("carrier dates are dates the operator published", () => {
  const operators: { country: string; domestic?: ResearchDate[]; international?: ResearchDate[] }[] = research("posting-deadlines-2026.json").operators;

  it.each(CARRIER_DEADLINES.map((c) => [c.operator, c] as const))("%s", (_, carrier) => {
    const op = operators.find((o) => o.country === carrier.code)!;
    const check = (rows: ResearchDate[], service: string, date: string, to?: string) => {
      const matches = researchRowsFor(rows, service, to);
      const label = `${service}${to ? ` to ${to}` : ""}: ${date}`;
      expect(matches.length, label).toBeGreaterThan(0);
      for (const row of matches) expect(allowedDates(row), `${label} vs research "${row.service}"${row.to ? ` to ${row.to}` : ""}`).toContain(date);
    };
    for (const row of carrier.domestic) check(op.domestic ?? [], row.service, row.date);
    for (const row of carrier.abroad ?? []) check(op.international ?? [], row.service, row.date, row.to);
  });

  it("compares a carrier row naming several countries with a zone, never with one country's date", () => {
    for (const carrier of CARRIER_DEADLINES) {
      for (const row of carrier.abroad ?? []) {
        if (row.ours && row.ours !== "europe" && row.ours !== "world") expect(row.to, `${carrier.operator}: ${row.to}`).not.toMatch(/,| and /);
      }
    }
  });
});

describe("guide text that isn't rendered as markdown", () => {
  it("keeps titles, leads and descriptions free of markdown", () => {
    for (const guide of allGuides()) {
      for (const text of [guide.title, guide.lead, guide.description, guide.metaTitle ?? ""]) expect(text, guide.path).not.toMatch(/\*\*|\]\(|`/);
    }
  });

  it("keeps link labels plain, since Prose prints them as text", () => {
    for (const guide of allGuides()) {
      for (const [, label] of guide.body.matchAll(/\[([^\]]+)\]\(/g)) expect(label, guide.path).not.toMatch(/\*\*|`/);
    }
  });

  it("never says nobody we checked is cheaper", () => {
    for (const guide of allGuides()) expect(guide.body, guide.path).not.toMatch(/no single postcard .* cost less than ours|more than our whole card/i);
  });
});
