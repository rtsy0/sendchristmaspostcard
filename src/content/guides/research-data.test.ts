/**
 * The published competitor prices, stamp prices and carrier dates are hand-copied from the research files in
 * docs/gtm/research. These tests tie each figure back to its research row, so a typo, a non-publishable row or a
 * date the operator never gave fails here instead of going live.
 */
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

describe("competitor prices match publishable research rows", () => {
  const services: ResearchService[] = research("competitors.json");

  it.each(COMPETITOR_OFFERS.map((o) => [`${o.service} ${o.market} ${o.product}`, o] as const))("%s", (_, offer) => {
    const base = offer.service.replace(/ membership$/, "").replace(/ \(app\)$/, "");
    const service = services.find((s) => s.name === base || s.name.startsWith(`${base} (`) || s.name.startsWith(`${base}:`));
    expect(service, base).toBeDefined();
    const route = offer.market === "uk" ? "domestic" : offer.market;
    const products = offer.product === "postcard" ? ["postcard"] : ["greeting card", "card"];
    const match = service!.prices.find((p) =>
      p.route === route && products.includes(p.product) && p.currency === offer.currency && Math.round(p.amount * 100) === offer.amount);
    expect(match, `${base}: no research row for ${offer.amount} ${offer.currency} (${route}, ${offer.product})`).toBeDefined();
    expect(match!.publishable).toBe(true);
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

describe("carrier dates are dates the operator published", () => {
  const operators: { country: string; domestic?: { lastDate: string }[]; international?: { lastDate: string }[] }[] = research("posting-deadlines-2026.json").operators;

  it.each(CARRIER_DEADLINES.map((c) => [c.operator, c] as const))("%s", (_, carrier) => {
    const op = operators.find((o) => o.country === carrier.code)!;
    const published = new Set([...(op.domestic ?? []), ...(op.international ?? [])].map((r) => r.lastDate));
    for (const row of [...carrier.domestic, ...(carrier.abroad ?? [])]) expect(published.has(row.date), `${row.service}: ${row.date}`).toBe(true);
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

  it("never says nobody we checked is cheaper", () => {
    for (const guide of allGuides()) expect(guide.body, guide.path).not.toMatch(/no single postcard .* cost less than ours|more than our whole card/i);
  });
});
