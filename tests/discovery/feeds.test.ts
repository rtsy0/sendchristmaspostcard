import { describe, expect, it } from "vitest";
import { GET as getEur } from "@/app/feeds/google/products-eur.xml/route";
import { GET as getGbp } from "@/app/feeds/google/products-gbp.xml/route";
import { GET as getUsd } from "@/app/feeds/google/products-usd.xml/route";
import { DESIGN_FACTS, designGuidePath } from "@/content/guides/designs";
import { googleFeedXml } from "@/server/seo/feeds";

const site = "https://sendchristmaspostcard.com";
const items = (xml: string) => xml.split("<item>").slice(1).map((item) => item.split("</item>")[0]);
const field = (item: string, name: string) => item.match(new RegExp(`<g:${name}>([^<]*)</g:${name}>`))?.[1];
const shipping = (item: string) => [...item.matchAll(/<g:shipping><g:country>([A-Z]{2})<\/g:country><g:service>Standard<\/g:service><g:price>([^<]+)<\/g:price><\/g:shipping>/g)]
  .map(([, country, price]) => ({ country, price }));

describe("Google Merchant Center feeds", () => {
  it.each([
    ["EUR", getEur, "3.25 EUR", "Personalised"],
    ["GBP", getGbp, "2.99 GBP", "Personalised"],
    ["USD", getUsd, "3.49 USD", "Personalized"],
  ] as const)("lists every design in %s at the price its page shows", async (currency, get, price, adjective) => {
    const response = await get();
    expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    const xml = await response.text();
    expect(xml).toBe(googleFeedXml(currency));
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">')).toBe(true);
    const list = items(xml);
    expect(list.map((item) => field(item, "id"))).toEqual(DESIGN_FACTS.map((d) => d.id));
    for (const [i, item] of list.entries()) {
      const design = DESIGN_FACTS[i];
      expect(field(item, "price")).toBe(price);
      expect(field(item, "link")).toBe(`${site}${designGuidePath(design.id)}`);
      expect(field(item, "image_link")).toBe(`${site}/designs/${design.id}.png`);
      expect(field(item, "title")).toBe(`${adjective} ${design.name} Christmas postcard, printed with your message`);
      expect(field(item, "title")!.length).toBeLessThanOrEqual(150);
      expect(field(item, "description")!.length).toBeLessThanOrEqual(5000);
      expect(field(item, "description")).not.toMatch(/free shipping|postage included|€|£|\$/i);
      expect(field(item, "availability")).toBe("in_stock");
      expect(field(item, "condition")).toBe("new");
      expect(field(item, "brand")).toBe("Send Christmas Postcard");
      expect(field(item, "identifier_exists")).toBe("no");
      expect(field(item, "google_product_category")).toBe("95");
      expect(shipping(item).every((entry) => entry.price === `0.00 ${currency}`)).toBe(true);
    }
  });

  it("ships the euro feed to Europe only, never to the UK or the US, within Google's 100 shipping entries", () => {
    const [item] = items(googleFeedXml("EUR"));
    const countries = shipping(item).map((entry) => entry.country);
    expect(countries).toEqual(expect.arrayContaining(["DE", "NL", "PL", "FR", "IE", "CH", "NO"]));
    for (const country of ["GB", "US", "CA", "RU", "BY"]) expect(countries).not.toContain(country);
    expect(countries.length).toBeLessThanOrEqual(100);
  });

  it("ships the pound feed to the UK and the dollar feed to the US", () => {
    expect(shipping(items(googleFeedXml("GBP"))[0]).map((entry) => entry.country)).toEqual(["GB"]);
    expect(shipping(items(googleFeedXml("USD"))[0]).map((entry) => entry.country)).toEqual(["US"]);
  });

  it("escapes XML in the text it carries", () => {
    expect(googleFeedXml("EUR")).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
  });
});
