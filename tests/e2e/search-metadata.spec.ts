import { expect, test } from "@playwright/test";

test.use({
  userAgent: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  javaScriptEnabled: false,
});

test("sitemap pages serve concise titles and descriptions to Bing", async ({ page, request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const paths = await page.evaluate((source) => {
    const xml = new DOMParser().parseFromString(source, "application/xml");
    return Array.from(xml.querySelectorAll("url > loc"), (loc) => new URL(loc.textContent!).pathname);
  }, await sitemap.text());
  expect(paths).toContain("/");

  for (const path of paths) {
    await test.step(path, async () => {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status()).toBe(200);
      const title = await page.title();
      const description = await page.locator('head meta[name="description"]').getAttribute("content");
      expect.soft(title.length, path).toBeGreaterThan(0);
      expect.soft(title.length, path).toBeLessThanOrEqual(70);
      expect.soft(description?.length, path).toBeGreaterThanOrEqual(25);
      expect.soft(description?.length, path).toBeLessThanOrEqual(160);
    });
  }
});
