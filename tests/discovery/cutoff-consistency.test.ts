import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { agentsGuide } from "@/content/agents";
import { FAQ_ENTRIES, MARKDOWN_PAGES, SKILL_MARKDOWN, llmsText } from "@/server/seo/content";
import { catalogCutoffs } from "@/server/http/catalog";
import { cutoffRows, homepageCutoffRows, longDate } from "@/lib/display";

const rows = cutoffRows();
const linesWith = (text: string, label: string) => text.split("\n").filter((line) => line.includes(`| ${label}`) || line.includes(`**${label}:**`));
const lineWith = (text: string, label: string) => linesWith(text, label)[0] ?? "";
/** The order-by row for a label; other tables (such as prices by destination) may repeat the label. */
const orderByLine = (text: string, label: string) => linesWith(text, label).find((line) => /\d{4}-\d{2}-\d{2}/.test(line)) ?? "";

describe("order-by dates come from one source", () => {
  it("the homepage rows are an exact subset of the pricing rows", () => {
    const home = homepageCutoffRows();
    expect(home.length).toBeGreaterThan(0);
    for (const row of home) {
      const match = rows.find((candidate) => candidate.key === row.key);
      expect(match, `homepage row ${row.label} is not on the pricing table`).toBeDefined();
      expect(row.label).toBe(match!.label);
      expect(row.orderBy).toBe(match!.orderBy);
      expect(row.deliveryDays).toEqual(match!.deliveryDays);
    }
  });

  const agentTexts: Record<string, () => string> = {
    "llms.txt": () => llmsText(),
    "llms-full.txt": () => llmsText(true),
    "pricing.md": () => MARKDOWN_PAGES["/pricing"].body(),
    "agents guide": () => agentsGuide,
    "SKILL.md": () => SKILL_MARKDOWN,
  };

  for (const [name, text] of Object.entries(agentTexts)) {
    it(`${name} lists every row with the same label and date`, () => {
      const body = text();
      for (const row of rows) {
        const line = orderByLine(body, row.label);
        expect(line, `${name} has no order-by row for ${row.label}`).toContain(row.orderBy);
      }
    });
    it(`${name} names no other order-by date`, () => {
      const known = new Set(rows.map((row) => row.orderBy));
      const found = text().match(/2026-12-\d{2}/g) ?? [];
      for (const date of found) expect(known.has(date), `${name} shows ${date}`).toBe(true);
    });
  }

  it("the FAQ lists every row with the same label and date", () => {
    const answer = FAQ_ENTRIES.find((entry) => entry.question.startsWith("When do I need to order"))!.answer;
    for (const row of rows) expect(lineWith(answer, row.label)).toContain(longDate(row.orderBy));
  });

  it("the cutoffs API returns the same rows, labels and dates as the pricing table", () => {
    const api = catalogCutoffs().rows;
    expect(api.map(({ label, orderBy, deliveryDays }) => ({ label, orderBy, deliveryDays })))
      .toEqual(rows.map(({ label, orderBy, deliveryDays }) => ({ label, orderBy, deliveryDays })));
  });

  it("the homepage has no hand-typed order-by date", () => {
    const source = readFileSync(join(process.cwd(), "src/app/(site)/page.tsx"), "utf8");
    expect(source).not.toMatch(/order by Dec(ember)? \d/i);
  });
});
