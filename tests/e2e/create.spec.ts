import { expect, test } from "@playwright/test";

test("renders an addressable postcard form without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/create?design=gilded-greeting&lang=pl");
  await expect(page.getByRole("heading", { level: 1, name: "Create a Christmas postcard" })).toBeVisible();
  await expect(page.locator("form")).toHaveAttribute("method", /post/i);
  await expect(page.locator('input[name="designId"][value="gilded-greeting"]')).toBeChecked();
  await expect(page.getByLabel("Greeting language")).toHaveValue("pl");
  await expect(page.getByLabel("Orientation")).toBeVisible();
  await expect(page.locator('[name="format"]')).toHaveCount(0); // A6 only: no size picker
  await expect(page.locator("body")).not.toContainText(/square/i);
  await expect(page.getByLabel("Recipient name", { exact: true }).first()).toHaveAttribute("autocomplete", /name$/);
  await expect(page.getByRole("button", { name: "Prepare previews" })).toBeVisible();
  await context.close();
});

test("shows the character count as a message is entered", async ({ page }) => {
  await page.route("**/create/measure", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ message: "Merry Christmas!", font: "handwritten" });
    await route.fulfill({ json: { fits: true, lines: 1, maxLines: 8 } });
  });
  await page.goto("/create");
  await page.getByLabel("Message", { exact: true }).fill("Merry Christmas!");
  await expect(page.getByText("16 / 600 characters")).toBeVisible();
  await expect(page.getByText("1 / 8 lines in the selected layout")).toBeVisible();
});

test("blocks unauthenticated access to the admin page", async ({ request }) => {
  const response = await request.get("/admin");
  expect([401, 503]).toContain(response.status());
});

test("challenges before showing moderation tools and accepts configured Basic authentication", async ({ request }) => {
  const token = process.env.ADMIN_TOKEN;
  test.skip(!token, "Requires the development admin token and database");
  const unauthenticated = await request.get("/admin");
  expect(unauthenticated.status()).toBe(401);
  expect(unauthenticated.headers()["www-authenticate"]).toMatch(/^Basic /);
  const auth = Buffer.from(`admin:${token}`).toString("base64");
  const response = await request.get("/admin?status=held_for_review", { headers: { authorization: `Basic ${auth}` } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.text()).toContain("Postcard administration");
  expect(await response.text()).toContain("Awaiting review");
});

test("returns 404 for a malformed order capability", async ({ request }) => {
  expect((await request.get("/o/invalid-ref")).status()).toBe(404);
});

test("serves a neutral 404 for an unknown checkout link", async ({ request }) => {
  const response = await request.get("/checkout/cs_test_missing_checkout");
  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  expect(await response.text()).toContain("Checkout link unavailable");
});
