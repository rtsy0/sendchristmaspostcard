import { expect, it } from "vitest";
import { languageAlternates, localizedPath, LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { sitemapXml } from "@/server/seo/discovery";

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
