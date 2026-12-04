import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareOrder } from "@/server/orders/service";
import { prepareFromForm } from "./actions";
import CreatePage from "./page";

const requestHeaders = vi.hoisted(() => ({ current: new Headers() }));
vi.mock("next/headers", () => ({
  headers: () => requestHeaders.current,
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
  requestHeaders.current = new Headers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

async function renderPage() {
  return renderToStaticMarkup(await CreatePage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
}

describe("create form checkout details", () => {
  it.each(["PL", "US", "GB", "SE"])("offers no currency choice to a visitor from %s", async (country) => {
    vi.stubEnv("VERCEL_ENV", "preview");
    requestHeaders.current = new Headers({ "x-vercel-ip-country": country, "accept-language": `en-${country}` });
    const html = await renderPage();
    expect(html).toContain("Prepare previews");
    expect(html).not.toMatch(/name="currency"/);
    expect(html).not.toMatch(/>Currency</);
    expect(html).not.toMatch(/\b(PLN|CHF|CZK|DKK|SEK)\b/);
  });

  it("says Stripe asks for an email for the receipt and that giving it here fills it in", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const html = await renderPage();
    expect(html).toMatch(/<input[^>]*id="buyerEmail"[^>]*aria-describedby="buyerEmail-hint"/);
    expect(html).toMatch(/id="buyerEmail-hint"[^>]*>Stripe asks for an email for your receipt when you pay\. Enter it here and it is filled in for you\.</);
  });

  it("does not pass a currency from a stale form to the order", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const form = new FormData();
    form.set("mode", "test");
    form.set("currency", "PLN");
    form.set("buyerEmail", "payer@example.com");
    vi.mocked(prepareOrder).mockRejectedValueOnce(new Error("stop after preparation"));
    await prepareFromForm({}, form);
    const [input] = vi.mocked(prepareOrder).mock.calls[0];
    expect(input).toMatchObject({ mode: "test", buyerEmail: "payer@example.com" });
    expect(input).not.toHaveProperty("currency");
  });
});
