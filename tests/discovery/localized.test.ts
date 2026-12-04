import { expect, it } from "vitest";
import { languageAlternates, localizedPath, LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { sitemapXml } from "@/server/seo/discovery";
import { localizedMarkdown } from "@/server/seo/localized";

it("lists every localized URL and all twelve language alternatives in the sitemap", () => {
  expect(LOCALIZED_ROUTES).toHaveLength(10);
  expect(localizedPath("pl")).toBe("/pl/kartki-swiateczne");
  expect(localizedPath("de")).toBe("/de/weihnachtskarten-verschicken");
  expect(languageAlternates()).toMatchObject({ en: "/", "x-default": "/" });
  expect(Object.keys(languageAlternates())).toHaveLength(12);
  const sitemap = sitemapXml();
  expect(sitemap).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  for (const { lang } of LOCALIZED_ROUTES) expect(sitemap).toContain(`hreflang="${lang}"`);
});

it("shows whole localized prices without decimals and keeps cents otherwise", () => {
  const price = (lang: string) => localizedMarkdown(LOCALIZED_ROUTES.find((route) => route.lang === lang)!).match(/\*\*([^*]+)\*\*/)?.[1];
  expect(price("cs")).toMatch(/^89\sKč$/);
  expect(price("da")).toMatch(/^29\skr\.$/);
  expect(price("sv")).toMatch(/^39\skr$/);
  expect(price("de")).toMatch(/^3,25\s€$/);
  expect(price("pl")).toMatch(/^13,99\szł$/);
});
