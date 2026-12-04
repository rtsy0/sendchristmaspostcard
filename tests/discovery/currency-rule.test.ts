import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PricingPage, { metadata as pricingMetadata } from "@/app/(site)/pricing/page";
import { agentsGuide } from "@/content/agents";
import { faq } from "@/content/faq";
import { LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { legalDocs } from "@/content/legal";
import { CURRENCY_NOTE, DESTINATION_PRICES } from "@/lib/display";
import { catalogPrices, PricesResultSchema } from "@/server/http/catalog";
import { buildOpenApi } from "@/server/http/openapi";
import { llmsText, pageMarkdown, SKILL_MARKDOWN } from "@/server/seo/content";
import { localizedMarkdown } from "@/server/seo/localized";

/** The rule every agent-facing surface states, word for word. */
const RULE = "The currency follows the destinations: USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR.";
/** Currencies and claims that must no longer appear where prices are offered. */
const RETIRED = /\b(PLN|CHF|CZK|DKK|SEK)\b|zł|Kč|\d\s?kr\b|8 currencies|in each currency|buyer currency|choose the currency/i;
const nbsp = (s: string) => s.replace(/\s/g, " ");

describe("one currency rule on every surface", () => {
  it("prices each destination in the currency an order to it alone is charged in", () => {
    expect(DESTINATION_PRICES.map(({ label, price, currency }) => [label, price, currency])).toEqual([
      ["United States", "$3.49", "USD"],
      ["United Kingdom", "£2.99", "GBP"],
      ["Europe", "€3.25", "EUR"],
      ["Rest of the world", "€3.49", "EUR"],
    ]);
    expect(CURRENCY_NOTE).toBe("If every card goes to the US you pay in US dollars, and if every card goes to the UK in pounds; any other order is in euros, and at checkout Stripe can show you the total in your own currency.");
  });

  it("shows destination prices and the rule on the pricing page", () => {
    const html = renderToStaticMarkup(PricingPage());
    for (const price of ["$3.49", "£2.99", "€3.25", "€3.49"]) expect(html).toContain(price);
    expect(html).toContain(CURRENCY_NOTE);
    expect(html).toContain("a card to the US costs €3.49 and a card to the UK €3.25");
    expect(html).not.toMatch(RETIRED);
    const description = String(pricingMetadata.description);
    expect(description).not.toMatch(RETIRED);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("states the rule in the pricing twin, llms.txt and llms-full.txt", () => {
    for (const text of [pageMarkdown("/pricing"), llmsText(), llmsText(true)]) {
      expect(text).toContain(RULE);
      expect(text).toMatch(/\| United States \| \$3\.49 \|/);
      expect(text).toMatch(/\| United Kingdom \| £2\.99 \|/);
      expect(text).not.toMatch(RETIRED);
    }
  });

  it("answers the price question in the FAQ with the rule and no retired currencies", () => {
    const answer = faq.find(({ q }) => q === "How much does a postcard cost?")!.a;
    expect(answer).toContain("$3.49");
    expect(answer).toContain("£2.99");
    expect(answer).toContain("own currency");
    expect(answer).not.toMatch(RETIRED);
  });

  it("tells agents the rule and that the checkout page asks for an email", () => {
    for (const text of [SKILL_MARKDOWN, pageMarkdown("/agents"), pageMarkdown("/docs/api"), pageMarkdown("/docs/mcp"), agentsGuide]) {
      expect(text).toContain(RULE);
      expect(text).toContain("The checkout page asks the payer for an email");
      expect(text).not.toMatch(RETIRED);
      expect(text).not.toContain('"currency"');
    }
  });

  it("marks the request currency deprecated and ignored in OpenAPI and drops it from the examples", () => {
    const document = buildOpenApi();
    for (const path of ["/api/v1/quotes", "/api/v1/orders"] as const) {
      const body = document.paths[path].post.requestBody.content["application/json"];
      expect(body.schema.properties?.currency).toEqual({ deprecated: true, description: `Ignored. ${RULE}`, type: "string" });
      expect(body.schema.required ?? []).not.toContain("currency");
      expect(body.example).not.toHaveProperty("currency");
    }
    expect(document.paths["/api/v1/prices"].get.summary).not.toMatch(RETIRED);
  });

  it("lists only the offered currencies in the price catalog, with the rule", () => {
    const catalog = PricesResultSchema.parse(catalogPrices());
    expect(catalog.prices.map(({ currency }) => currency)).toEqual(["EUR", "USD", "GBP"]);
    expect(catalog.currencyRule).toBe(RULE);
  });

  it("states the rule and the payer's own-currency option in the terms", () => {
    const { body } = legalDocs.terms;
    expect(body).toContain("in US dollars if every card goes to the US, in pounds sterling if every card goes to the UK, and in euros otherwise");
    expect(body).toMatch(/Stripe may offer to show and charge the total in your own currency/);
    expect(body).not.toContain("in the currency shown when you prepare the order");
  });

  it("prices every localized landing page in euros", () => {
    for (const route of LOCALIZED_ROUTES) {
      const price = localizedMarkdown(route).match(/\*\*([^*]+)\*\*/)?.[1] ?? "";
      expect(nbsp(price), route.lang).toMatch(/^(3,25 €|€ 3,25|€3,25|€3.25)$/);
    }
  });

  it("describes payment without the retired currencies in the ChatGPT plugin listing", () => {
    const plugin = readFileSync(join(process.cwd(), "plugins/chatgpt/plugin.json"), "utf8");
    expect(plugin).not.toMatch(RETIRED);
    expect(plugin).toContain("own currency");
  });
});
