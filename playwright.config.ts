import { defineConfig, devices } from "@playwright/test";

/**
 * E2E config. Runs against a production build: `npm run build` first, then
 * `npx playwright test`. Set PLAYWRIGHT_BASE_URL to test a deployed site instead.
 */
const PORT = Number(process.env.E2E_PORT ?? 3103);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
