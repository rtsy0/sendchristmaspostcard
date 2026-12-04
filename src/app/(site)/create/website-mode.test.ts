import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { webContext } from "@/server/http/web-context";
import { prepareOrder } from "@/server/orders/service";
import { createUpload } from "@/server/uploads/service";
import { prepareFromForm } from "./actions";
import CreatePage from "./page";

vi.mock("next/headers", () => ({
  headers: () => new Headers(),
  cookies: () => ({ set: vi.fn() }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(),
}));
vi.mock("@/server/http/web-context", () => ({ webContext: vi.fn(async () => ({ surface: "web" })) }));
vi.mock("@/server/uploads/service", () => ({ createUpload: vi.fn() }));
vi.mock("@/server/orders/service", () => ({ prepareOrder: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

function enableLive() {
  vi.stubEnv("LIVE_MODE_ENABLED", "true");
  vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_fixture");
  vi.stubEnv("PRINTONE_LIVE_API_KEY", "fixture");
}

async function renderPage() {
  return renderToStaticMarkup(await CreatePage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve({ mode: "test" }),
  }));
}

describe("website order modes", () => {
  it("submits an explicit live mode on the production website", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    enableLive();
    const html = await renderPage();
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="mode"[^>]*value="live"/);
    expect(html).not.toContain("Order mode");
    expect(html).not.toContain("Test mode");
  });

  it.each(["preview", "development", undefined])("keeps test orders available in %s", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment);
    enableLive();
    const html = await renderPage();
    expect(html).toContain("Test mode");
    expect(html).toContain("Live mode");
    expect(html).toMatch(/<input[^>]*id="mode-test"[^>]*checked/);
  });

  it("shows an unavailable message while live ordering is paused in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LIVE_MODE_ENABLED", "false");
    const html = await renderPage();
    expect(html).toContain("Ordering is temporarily unavailable");
    expect(html).not.toContain("Prepare previews");
    expect(html).not.toContain("Test mode");
  });

  it.each(["test", "", "invalid"])("rejects production form mode %j before preparing or uploading", async (mode) => {
    vi.stubEnv("VERCEL_ENV", "production");
    enableLive();
    const form = new FormData();
    if (mode) form.set("mode", mode);
    const result = await prepareFromForm({}, form);
    expect(result.field).toBe("mode");
    expect(webContext).not.toHaveBeenCalled();
    expect(prepareOrder).not.toHaveBeenCalled();
  });

  it("uses the same explicit live mode for photo uploads submitted with the form", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    enableLive();
    const form = new FormData();
    form.set("mode", "live");
    form.set("frontType", "photo");
    form.set("photo", new File(["photo"], "postcard.png", { type: "image/png" }));
    vi.mocked(createUpload).mockResolvedValueOnce({
      uploadId: "test-upload-id", width: 1200, height: 800, warnings: [],
      previewUrl: "https://example.com/preview", expiresAt: "2026-12-10T00:00:00Z",
    });
    vi.mocked(prepareOrder).mockRejectedValueOnce(new Error("stop after preparation"));
    await prepareFromForm({}, form);
    expect(createUpload).toHaveBeenCalledWith(expect.objectContaining({ mode: "live" }), { surface: "web" });
    expect(prepareOrder).toHaveBeenCalledWith(expect.objectContaining({
      mode: "live", card: expect.objectContaining({ front: expect.objectContaining({ uploadId: "test-upload-id" }) }),
    }), { surface: "web" });
  });

  it("halts a stale production form when live orders are disabled", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LIVE_MODE_ENABLED", "false");
    const form = new FormData();
    form.set("mode", "live");
    const result = await prepareFromForm({}, form);
    expect(result.error).toBe("Live orders are currently unavailable.");
    expect(webContext).not.toHaveBeenCalled();
  });

  it.each([["production", "live"], ["preview", "test"], ["development", "live"]])("passes the submitted mode to the order service in %s", async (environment, mode) => {
    vi.stubEnv("VERCEL_ENV", environment);
    enableLive();
    const form = new FormData();
    form.set("mode", mode);
    vi.mocked(prepareOrder).mockRejectedValueOnce(new Error("stop after preparation"));
    await prepareFromForm({}, form);
    expect(prepareOrder).toHaveBeenCalledWith(expect.objectContaining({ mode }), { surface: "web" });
  });
});
