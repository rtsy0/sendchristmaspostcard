import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync } from "node:fs";
import path from "node:path";
import { isUnknownPage, proxy } from "@/proxy";

const origin = "https://sendchristmaspostcard.com";

describe("discovery proxy", () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each([
    ["/", "/index.md"],
    ["/pricing", "/pricing.md"],
    ["/faq", "/faq.md"],
    ["/docs/api", "/docs/api.md"],
  ])("returns markdown for %s when preferred", async (path, twin) => {
    const response = proxy(new NextRequest(origin + path, { headers: { Accept: "text/markdown" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("vary")).toContain("Accept");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("link")).toContain(`<${twin}>; rel="alternate"; type="text/markdown"`);
    expect(await response.text()).toContain("#");
  });

  it.each([
    "text/markdown;q=0, */*;q=1",
    "text/html, text/markdown;q=0.5",
    "text/*",
    "application/json",
  ])("passes through HTML navigation when Accept is %s", (accept) => {
    const response = proxy(new NextRequest(origin, { headers: { Accept: accept } }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("vary")).toContain("Accept");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("link")).toContain('</openapi.json>; rel="service-desc"');
    expect(response.headers.get("link")).toContain('</.well-known/api-catalog>; rel="api-catalog"');
  });

  it.each(["/legal/nope", "/designs/nope", "/docs/nope", "/mcp/nope", "/pricing/x", "/fr/wrong-slug", "/.well-known/mcp.json", "/.well-known/ai-plugin.json", "/fr/x.png"])(
    "returns a real 404 for unknown two-segment page %s",
    (path) => {
      const response = proxy(new NextRequest(origin + path, { headers: { Accept: "application/json" } }));
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    },
  );

  it.each(["/legal/terms", "/docs/mcp", "/fr/cartes-de-noel", "/legal/terms.md", "/create/measure", "/api/v1/prices", "/.well-known/ard.json", "/.well-known/api-catalog", "/.well-known/mcptry-verify.txt", "/.well-known/glama.json", "/designs/robin.png", "/llms.txt", "/favicon.ico", "/og-image.jpg"])(
    "does not 404 known path %s",
    (path) => {
      const response = proxy(new NextRequest(origin + path));
      expect(response.status).not.toBe(404);
    },
  );

  it.each([
    ["GET", "/_vercel/insights/script.js"],
    ["POST", "/_vercel/insights/view"],
    ["POST", "/_vercel/insights/event"],
  ])("lets Vercel Web Analytics %s %s through", (method, path) => {
    const response = proxy(new NextRequest(origin + path, { method, headers: { Accept: "*/*" } }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets pages load the same-origin analytics script and send its beacons", () => {
    const csp = proxy(new NextRequest(origin + "/pricing", { headers: { Accept: "text/html" } })).headers.get("content-security-policy") ?? "";
    const directive = (name: string) => csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";
    expect(directive("script-src")).toContain("'self'");
    expect(directive("script-src")).not.toContain("'strict-dynamic'");
    expect(directive("connect-src")).toContain("'self'");
  });

  it("lets the print partner reach signed print-file URLs", () => {
    const path = `/api/fulfilment/files/a6.live.${"a".repeat(32)}.1799999999.${"s".repeat(43)}/scp-${"1".repeat(24)}-0-back-${"2".repeat(12)}.png`;
    expect(isUnknownPage(path)).toBe(false);
    const response = proxy(new NextRequest(origin + path, { headers: { Accept: "image/*" } }));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("serves the print example images but 404s unknown print-examples pages", () => {
    expect(isUnknownPage("/print-examples/a6-front.png")).toBe(false);
    expect(isUnknownPage("/print-examples/nope")).toBe(true);
  });

  it("never treats a real page or route handler as unknown", () => {
    const samples: Record<string, string> = { "[lang]": "pl", "[slug]": "kartki-swiateczne", "[kind]": "api", "[ref]": "scp_test_" + "0".repeat(32), "[id]": "robin", "[image]": "thumb.png", "[provider]": "lob", "[mode]": "test", "[...path]": "x" };
    const root = path.join(process.cwd(), "src/app");
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(path.join(dir, entry.name)) : /^(page\.tsx|route\.ts)$/.test(entry.name) ? [dir] : []);
    const paths = walk(root).map((dir) => "/" + path.relative(root, dir).split(path.sep)
      .filter((segment) => segment && !/^\(.*\)$/.test(segment)).map((segment) => samples[segment] ?? segment).join("/"));
    expect(paths.length).toBeGreaterThan(30);
    for (const route of paths) expect(isUnknownPage(route), route).toBe(false);
  });

  it("serves localized markdown twins and agent-friendly 404s", async () => {
    const twin = proxy(new NextRequest(origin + "/pl/kartki-swiateczne.md"));
    expect(twin.status).toBe(200);
    expect(twin.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await twin.text()).toContain("# Kartki świąteczne wysyłane pocztą");
    const negotiated = proxy(new NextRequest(origin + "/de/weihnachtskarten-verschicken", { headers: { Accept: "text/markdown" } }));
    expect(negotiated.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const html = proxy(new NextRequest(origin + "/pl/kartki-swiateczne", { headers: { Accept: "text/html" } }));
    expect(html.headers.get("link")).toContain('</pl/kartki-swiateczne.md>; rel="alternate"; type="text/markdown"');
    const agent404 = proxy(new NextRequest(origin + "/no-such-page", { headers: { Accept: "*/*" } }));
    expect(agent404.status).toBe(404);
    expect(await agent404.text()).toContain("/llms.txt");
    expect(proxy(new NextRequest(origin + "/pl/nope.md", { headers: { Accept: "text/html" } })).status).toBe(404);
    const browser404 = proxy(new NextRequest(origin + "/legal/nope", { headers: { Accept: "text/html" } }));
    expect(browser404.headers.get("x-middleware-rewrite")).toContain("/__not-found");
    expect(browser404.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("keeps the query and method of unrelated requests on their normal path", () => {
    const response = proxy(new NextRequest(origin + "/api/v1/orders?test=true", {
      method: "POST",
      headers: { Accept: "text/markdown" },
    }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("content-type")).toBeNull();
  });

  it("applies security headers to discovery and pass-through responses", () => {
    for (const path of ["/", "/pricing.md", "/api/v1/designs", "/_next/static/chunk.js"]) {
      const response = proxy(new NextRequest(origin + path, { headers: { Accept: "text/markdown" } }));
      expect(response.headers.get("strict-transport-security")).toContain("max-age=");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      expect(response.headers.get("permissions-policy")).toContain("tools=(self)");
      const csp = response.headers.get("content-security-policy");
      expect(csp).toMatch(/script-src 'self'[^;]*https:\/\/js\.stripe\.com/);
      expect(csp).toContain("https://checkout.stripe.com");
      expect(csp).toContain("https://api.stripe.com");
      expect(csp).toContain("https://*.public.blob.vercel-storage.com");
      expect(csp).toContain("data:");
    }
  });

  it("serves the private Checkout return capability without caching or referring it", () => {
    const response = proxy(new NextRequest(origin + "/checkout/return?session_id=cs_test_fixture"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("uses no-referrer on a capability-bearing order page", () => {
    const response = proxy(new NextRequest(`${origin}/o/scp_test_${"0".repeat(32)}?paid=1`));
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it.each([
    ["/no-such-page", 404, "strict-origin-when-cross-origin"],
    ["/pl/kartki-swiateczne.md", 200, "strict-origin-when-cross-origin"],
    ["/admin", 401, "strict-origin-when-cross-origin"],
    ["/admin", 503, "strict-origin-when-cross-origin"],
    ["/o/invalid-format", 404, "no-referrer"],
  ])("includes security headers on %s (%i)", (path, status, referrer) => {
    vi.stubEnv("ADMIN_TOKEN", status === 401 ? "admin-fixture" : undefined);
    const response = proxy(new NextRequest(origin + path, { headers: { Accept: "text/markdown" } }));
    expect(response.status).toBe(status);
    expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe(referrer);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    if (path === "/admin") expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("creates a fresh framework nonce for HTML responses", () => {
    const first = proxy(new NextRequest(origin));
    const second = proxy(new NextRequest(origin));
    const csp = first.headers.get("content-security-policy");
    const nonce = csp?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(second.headers.get("content-security-policy")).not.toBe(csp);
  });
});
