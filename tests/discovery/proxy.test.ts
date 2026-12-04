import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

const origin = "https://sendchristmaspostcard.com";

describe("discovery proxy", () => {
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

  it.each(["/legal/nope", "/designs/nope", "/docs/nope", "/mcp/nope", "/pricing/x", "/fr/wrong-slug"])(
    "returns a real 404 for unknown two-segment page %s",
    (path) => {
      const response = proxy(new NextRequest(origin + path));
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    },
  );

  it.each(["/legal/terms", "/docs/mcp", "/fr/cartes-de-noel", "/legal/terms.md", "/create/measure", "/api/v1/prices", "/.well-known/ard.json"])(
    "does not 404 known path %s",
    (path) => {
      const response = proxy(new NextRequest(origin + path));
      expect(response.status).not.toBe(404);
    },
  );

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
