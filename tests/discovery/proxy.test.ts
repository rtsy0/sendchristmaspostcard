import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync } from "node:fs";
import path from "node:path";
import { KNOWN_PAGES } from "@/agent-front";
import { allGuides } from "@/content/guides";
import { LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { isUnknownPage, proxy } from "@/proxy";
import { MARKDOWN_PAGES } from "@/server/seo/content";
import { DISCOVERY_PATHS } from "@/server/seo/site";

const origin = "https://sendchristmaspostcard.com";

describe("discovery proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ["/", "/index.md"],
    ["/pricing", "/pricing.md"],
    ["/faq", "/faq.md"],
    ["/docs/api", "/docs/api.md"],
  ])("returns markdown for %s when preferred", async (path, twin) => {
    const response = await proxy(new NextRequest(origin + path, { headers: { Accept: "text/markdown" } }));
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
  ])("passes through HTML navigation when Accept is %s", async (accept) => {
    const response = await proxy(new NextRequest(origin, { headers: { Accept: accept } }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("vary")).toContain("Accept");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("link")).toContain('</openapi.json>; rel="service-desc"');
    expect(response.headers.get("link")).toContain('</.well-known/api-catalog>; rel="api-catalog"');
  });

  it.each(["/legal/nope", "/designs/nope", "/docs/nope", "/mcp/nope", "/pricing/x", "/fr/wrong-slug", "/.well-known/mcp.json", "/.well-known/ai-plugin.json", "/fr/x.png"])(
    "returns a real 404 for unknown two-segment page %s",
    async (path) => {
      const response = await proxy(new NextRequest(origin + path, { headers: { Accept: "application/json" } }));
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    },
  );

  it.each(["/legal/terms", "/docs/mcp", "/fr/cartes-de-noel", "/legal/terms.md", "/create/measure", "/api/v1/prices", "/.well-known/ard.json", "/.well-known/api-catalog", "/.well-known/mcptry-verify.txt", "/.well-known/glama.json", "/designs/robin.png", "/llms.txt", "/favicon.ico", "/og-image.jpg"])(
    "does not 404 known path %s",
    async (path) => {
      const response = await proxy(new NextRequest(origin + path));
      expect(response.status).not.toBe(404);
    },
  );

  it.each([
    ["GET", "/_vercel/insights/script.js"],
    ["POST", "/_vercel/insights/view"],
    ["POST", "/_vercel/insights/event"],
  ])("lets Vercel Web Analytics %s %s through", async (method, path) => {
    const response = await proxy(new NextRequest(origin + path, { method, headers: { Accept: "*/*" } }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets pages load the same-origin analytics script and send its beacons", async () => {
    const csp = (await proxy(new NextRequest(origin + "/pricing", { headers: { Accept: "text/html" } }))).headers.get("content-security-policy") ?? "";
    const directive = (name: string) => csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";
    expect(directive("script-src")).toContain("'self'");
    expect(directive("script-src")).not.toContain("'strict-dynamic'");
    expect(directive("connect-src")).toContain("'self'");
  });

  it("lets the print partner reach signed print-file URLs", async () => {
    const path = `/api/fulfilment/files/a6.live.${"a".repeat(32)}.1799999999.${"s".repeat(43)}/scp-${"1".repeat(24)}-0-back-${"2".repeat(12)}.png`;
    expect(isUnknownPage(path)).toBe(false);
    const response = await proxy(new NextRequest(origin + path, { headers: { Accept: "image/*" } }));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("serves the print example images but 404s unknown print-examples pages", () => {
    expect(isUnknownPage("/print-examples/a6-front.png")).toBe(false);
    expect(isUnknownPage("/print-examples/nope")).toBe(true);
  });

  it("never treats a real page or route handler as unknown", () => {
    const samples: Record<string, string> = { "[lang]": "pl", "[slug]": "kartki-swiateczne", "[kind]": "api", "[ref]": "scp_test_" + "0".repeat(32), "[id]": "robin", "[image]": "thumb.png", "[provider]": "lob", "[mode]": "test", "[...path]": "x", "[country]": "germany", "[rival]": "touchnote", "[guide]": "send-a-postcard-with-claude", "[design]": "robin" };
    const root = path.join(process.cwd(), "src/app");
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(path.join(dir, entry.name)) : /^(page\.tsx|route\.ts)$/.test(entry.name) ? [dir] : []);
    const paths = walk(root).map((dir) => "/" + path.relative(root, dir).split(path.sep)
      .filter((segment) => segment && !/^\(.*\)$/.test(segment)).map((segment) => samples[segment] ?? segment).join("/"));
    expect(paths.length).toBeGreaterThan(30);
    for (const route of paths) expect(isUnknownPage(route), route).toBe(false);
  });

  it("serves localized markdown twins and agent-friendly 404s", async () => {
    const twin = await proxy(new NextRequest(origin + "/pl/kartki-swiateczne.md"));
    expect(twin.status).toBe(200);
    expect(twin.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await twin.text()).toContain("# Kartki świąteczne wysyłane pocztą");
    const negotiated = await proxy(new NextRequest(origin + "/de/weihnachtskarten-verschicken", { headers: { Accept: "text/markdown" } }));
    expect(negotiated.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const html = await proxy(new NextRequest(origin + "/pl/kartki-swiateczne", { headers: { Accept: "text/html" } }));
    expect(html.headers.get("link")).toContain('</pl/kartki-swiateczne.md>; rel="alternate"; type="text/markdown"');
    const agent404 = await proxy(new NextRequest(origin + "/no-such-page", { headers: { Accept: "*/*" } }));
    expect(agent404.status).toBe(404);
    expect(await agent404.text()).toContain("/llms.txt");
    expect((await proxy(new NextRequest(origin + "/pl/nope.md", { headers: { Accept: "text/html" } }))).status).toBe(404);
    const browser404 = await proxy(new NextRequest(origin + "/legal/nope", { headers: { Accept: "text/html" } }));
    expect(browser404.headers.get("x-middleware-rewrite")).toContain("/__not-found");
    expect(browser404.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("keeps the query and method of unrelated requests on their normal path", async () => {
    const response = await proxy(new NextRequest(origin + "/api/v1/orders?test=true", {
      method: "POST",
      headers: { Accept: "text/markdown" },
    }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("content-type")).toBeNull();
  });

  it("applies security headers to discovery and pass-through responses", async () => {
    for (const path of ["/", "/pricing.md", "/api/v1/designs", "/_next/static/chunk.js"]) {
      const response = await proxy(new NextRequest(origin + path, { headers: { Accept: "text/markdown" } }));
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

  it("serves the private Checkout return capability without caching or referring it", async () => {
    const response = await proxy(new NextRequest(origin + "/checkout/return?session_id=cs_test_fixture"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("uses no-referrer on a capability-bearing order page", async () => {
    const response = await proxy(new NextRequest(`${origin}/o/scp_test_${"0".repeat(32)}?paid=1`));
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it.each([
    ["/no-such-page", 404, "strict-origin-when-cross-origin"],
    ["/pl/kartki-swiateczne.md", 200, "strict-origin-when-cross-origin"],
    ["/admin", 401, "strict-origin-when-cross-origin"],
    ["/admin", 503, "strict-origin-when-cross-origin"],
    ["/o/invalid-format", 404, "no-referrer"],
  ])("includes security headers on %s (%i)", async (path, status, referrer) => {
    vi.stubEnv("ADMIN_TOKEN", status === 401 ? "admin-fixture" : undefined);
    const response = await proxy(new NextRequest(origin + path, { headers: { Accept: "text/markdown" } }));
    expect(response.status).toBe(status);
    expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe(referrer);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    if (path === "/admin") expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("creates a fresh framework nonce for HTML responses", async () => {
    const first = await proxy(new NextRequest(origin));
    const second = await proxy(new NextRequest(origin));
    const csp = first.headers.get("content-security-policy");
    const nonce = csp?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(second.headers.get("content-security-policy")).not.toBe(csp);
  });

  it("answers /__ora/status without env vars and keeps security headers", async () => {
    const response = await proxy(new NextRequest(origin + "/__ora/status"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(await response.json()).toMatchObject({
      reporting: false,
      autopilot: false,
      passthroughReporting: true,
      domainId: null,
    });
  });

  it("lists every public page, twin, and discovery route in KNOWN_PAGES and excludes private paths", () => {
    for (const [page, { twin }] of Object.entries(MARKDOWN_PAGES)) {
      expect(KNOWN_PAGES.has(page), page).toBe(true);
      expect(KNOWN_PAGES.has(twin), twin).toBe(true);
    }
    for (const { lang, slug } of LOCALIZED_ROUTES) {
      expect(KNOWN_PAGES.has(`/${lang}/${slug}`), lang).toBe(true);
      expect(KNOWN_PAGES.has(`/${lang}/${slug}.md`), `${lang}.md`).toBe(true);
    }
    for (const [name, route] of Object.entries(DISCOVERY_PATHS)) {
      if (name === "mcp") continue;
      expect(KNOWN_PAGES.has(route), route).toBe(true);
    }
    for (const guide of allGuides()) {
      expect(KNOWN_PAGES.has(guide.path), guide.path).toBe(true);
      expect(KNOWN_PAGES.has(`${guide.path}.md`), `${guide.path}.md`).toBe(true);
    }
    for (const privatePath of ["/admin", "/o/scp_live_123", "/checkout/return", "/mcp", "/no-such-page"]) {
      expect(KNOWN_PAGES.has(privatePath), privatePath).toBe(false);
    }
  });

  it("reports public traffic in Monitor mode, preserves app routes, and never leaks private routes to ora", async () => {
    const requests: Array<{ url: string; method: string; body: string | null }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const body = typeof init?.body === "string" ? init.body : null;
      requests.push({ url, method: init?.method ?? "GET", body });
      if (url.startsWith("https://edge.ora.ai/v1/policy")) {
        return new Response(JSON.stringify({
          schemaVersion: 1,
          mode: "monitor",
          ttlSeconds: 60,
          blockedAgentUa: [],
          blockedServeHumanUa: [],
          detection: {
            traditionalBots: [],
            agentUa: [],
            signatureAgentDomains: [],
            botLikePattern: "bot|crawler",
          },
        }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ accepted: 1, rejected: 0 }), {
        status: 202,
        headers: { "content-type": "application/json" },
      });
    });

    vi.resetModules();
    vi.stubEnv("ORA_INGEST_KEY", "ora_sk_test_fixture");
    vi.stubEnv("ORA_SALT", "test-salt-fixture");
    vi.stubEnv("ORA_DOMAIN_ID", "af1b1199-7f2d-4b93-b0a7-7f49cf913ff6");
    vi.stubGlobal("fetch", fetchMock);

    const { proxy: configuredProxy } = await import("@/proxy");
    const pending: Promise<unknown>[] = [];
    const event = { waitUntil: (job: Promise<unknown>) => { pending.push(job); } } as unknown as NextFetchEvent;

    const statusRes = await configuredProxy(new NextRequest(origin + "/__ora/status"), event);
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toMatchObject({
      reporting: true,
      autopilot: true,
      passthroughReporting: true,
      domainId: "af1b1199-7f2d-4b93-b0a7-7f49cf913ff6",
    });

    const homeRes = await configuredProxy(new NextRequest(origin + "/", {
      headers: { Accept: "text/html", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "x-forwarded-for": "203.0.113.10" },
    }), event);
    expect(homeRes.headers.get("x-middleware-next")).toBe("1");
    expect(homeRes.headers.get("content-security-policy")).toContain("nonce-");

    const mdRes = await configuredProxy(new NextRequest(origin + "/pricing", { headers: { Accept: "text/markdown" } }), event);
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toBe("text/markdown; charset=utf-8");

    const notFoundRes = await configuredProxy(new NextRequest(origin + "/no-such-page", { headers: { Accept: "*/*" } }), event);
    expect(notFoundRes.status).toBe(404);

    const mcpRes = await configuredProxy(new NextRequest(origin + "/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }), event);
    expect(mcpRes.headers.get("x-middleware-next")).toBe("1");

    await Promise.all(pending);

    const ingestCalls = requests.filter((r) => r.url === "https://ingest.ora.ai/v1/events");
    const reportedPaths = ingestCalls.map((r) => JSON.parse(r.body!.trim()).path);
    expect(reportedPaths).toEqual(["/", "/pricing"]);
    const homeEvent = JSON.parse(ingestCalls[0].body!.trim());
    expect(homeEvent.status).toBe(200);
    expect(homeEvent.vh).toMatch(/^[a-f0-9]{64}$/);
    expect(ingestCalls[0].body).not.toContain("203.0.113.10");

    const beforePrivateCount = requests.length;
    const orderRef = `scp_live_${"a".repeat(32)}`;
    const privateResponses = await Promise.all([
      configuredProxy(new NextRequest(origin + "/admin"), event),
      configuredProxy(new NextRequest(`${origin}/o/${orderRef}`), event),
      configuredProxy(new NextRequest(origin + "/checkout/return?session_id=cs_live_secret"), event),
      configuredProxy(new NextRequest(`${origin}/api/v1/orders/${orderRef}`), event),
      configuredProxy(new NextRequest(origin + "/api/v1/previews/prev_secret"), event),
      configuredProxy(new NextRequest(origin + "/api/fulfilment/files/tok/back.png"), event),
      configuredProxy(new NextRequest(origin + "/_vercel/insights/view", { method: "POST" }), event),
    ]);
    await Promise.all(pending);

    expect(privateResponses[0].status).toBe(503);
    expect(privateResponses[1].headers.get("referrer-policy")).toBe("no-referrer");
    expect(privateResponses[2].headers.get("referrer-policy")).toBe("no-referrer");
    expect(requests.length).toBe(beforePrivateCount);
  });
});
