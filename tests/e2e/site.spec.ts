import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/faq",
  "/pricing",
  "/agents",
  "/contact",
  "/legal/terms",
  "/legal/privacy",
  "/legal/imprint",
];

for (const path of PAGES) {
  test(`${path} renders with an h1 and canonical metadata`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
    const html = await page.content();
    expect(html).not.toMatch(/reagentio/i);
  });
}

test("landing shows the price and links into the create flow", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toContainText("€3.25");
  await expect(page.locator("body")).toContainText(/postage included/i);
  await expect(page.locator("body")).toContainText(/Order by Dec 16 for Germany & UK/);
  const cta = page.locator('a[href^="/create?design="]').first();
  await expect(cta).toHaveAttribute("href", /\/create\?design=[\w-]+&lang=en/);
});

test("landing content is server-rendered (no JS needed)", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator("body")).toContainText("€3.25");
  await expect(page.locator("#faq details").first()).toBeAttached();
  await ctx.close();
});

test("gallery language picker switches greeting and CTA language", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Polski" }).check();
  const card = page.locator('#designs a[href="/create?design=gilded-greeting&lang=pl"]');
  await expect(card).toBeVisible();
  const preview = card.getByRole("img", { name: /Wesołych Świąt/ });
  await expect(preview).toHaveAttribute("src", /gilded-greeting%2Fpl\.png/);
  await preview.scrollIntoViewIfNeeded();
  await expect.poll(() => preview.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test("landing scripts use the request CSP nonce and expose structured data", async ({ page }) => {
  const response = await page.goto("/");
  const policy = response?.headers()["content-security-policy"];
  const nonce = policy?.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  const inlineNonces = await page.locator("script:not([src])").evaluateAll((scripts) =>
    scripts.map((script) => (script as HTMLScriptElement).nonce),
  );
  expect(inlineNonces.length).toBeGreaterThan(0);
  expect(new Set(inlineNonces)).toEqual(new Set([nonce]));
  const entities = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    scripts.map((script) => JSON.parse(script.textContent ?? "{}")["@type"]),
  );
  expect(entities).toEqual(expect.arrayContaining(["Organization", "WebSite", "Service"]));
});

test("FAQ covers refunds, return address, trying without paying and retention", async ({ page }) => {
  await page.goto("/faq");
  const body = page.locator("body");
  await expect(body).toContainText(/refund/i);
  await expect(body).toContainText(/return address/i);
  await expect(body).toContainText(/without paying/i);
  await expect(body).toContainText(/60 days/);
  await expect(body).toContainText(/prohibited|not allowed/i);
});

test("legal pages show the operator's registered details", async ({ page }) => {
  await page.goto("/legal/imprint");
  await expect(page.locator("body")).toContainText("Tax ID (NIP)");
  await expect(page.locator("body")).toContainText("CEIDG");
  await expect(page.locator("body")).not.toContainText("[[OWNER");
  await page.goto("/legal/terms");
  await expect(page.locator("body")).toContainText("Art. 16(c)");
});

test("pricing lists cutoffs with country names", async ({ page }) => {
  await page.goto("/pricing");
  await expect(page.locator("body")).toContainText("Germany");
  await expect(page.locator("body")).toContainText("Netherlands");
  await expect(page.locator("body")).toContainText("£2.99");
  await expect(page.locator("body")).toContainText("$3.49");
  await expect(page.locator("body")).not.toContainText("zł");
  await expect(page.locator("body")).toContainText("148 × 105 mm");
  await expect(page.locator("body")).not.toContainText(/square/i);
});
