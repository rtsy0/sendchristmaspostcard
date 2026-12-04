import { expect, test } from "@playwright/test";
import { languageAlternates, LOCALIZED_ROUTES, localizedPath } from "../../src/content/i18n/routes";

for (const { lang } of LOCALIZED_ROUTES) {
  test(`${lang} renders localized content and reciprocal language links`, async ({ page }) => {
    expect((await page.goto(localizedPath(lang)))?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator(`a[href="/create?lang=${lang}"]`)).toBeVisible();
    await expect(page.locator("#local-faq + div details")).toHaveCount(5);
    for (const [alternate, path] of Object.entries(languageAlternates())) {
      const link = page.locator(`link[hreflang="${alternate}"]`);
      await expect(link).toHaveCount(1);
      expect(await link.evaluate((element: HTMLLinkElement) => element.href))
        .toBe(new URL(path, "https://sendchristmaspostcard.com").href);
    }
  });
}

for (const path of ["/docs/api", "/docs/mcp", "/auth"]) {
  test(`${path} serves the indexed documentation`, async ({ page }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });
}
