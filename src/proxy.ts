import { randomBytes } from "node:crypto";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { handleAgentFront, KNOWN_PAGES, reportAgentFront } from "./agent-front";
import { languageForPath, localizedPath, LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { guideRouteFor, guideTwinPath } from "@/content/guides";
import { getMarkdownPage, MARKDOWN_PAGES } from "@/server/seo/content";
import { guideMarkdown } from "@/server/seo/guides";
import { localizedMarkdown, localizedRouteFor, localizedTwinPath } from "@/server/seo/localized";
import { markdownResponse, textResponse } from "@/server/seo/responses";
import { DISCOVERY_PATHS as PATHS, publicUrl } from "@/server/seo/site";
import { isAdmin } from "@/server/security/admin";

const discoveryLinks = [
  `<${PATHS.openApi}>; rel="service-desc"; type="application/json"`,
  '</agents>; rel="service-doc"; type="text/html"',
  '</llms.txt>; rel="describedby"; type="text/plain"',
  `<${PATHS.apiCatalog}>; rel="api-catalog"; type="application/linkset+json"`,
  `<${PATHS.ard}>; rel="ard"; type="application/json"`,
  `<${PATHS.aiCatalog}>; rel="ai-catalog"; type="application/ai-catalog+json"`,
].join(", ");

function prefersMarkdown(accept: string) {
  const ranges = new Map<string, number>();
  for (const range of accept.toLowerCase().split(",")) {
    const [mediaType, ...parameters] = range.trim().split(";");
    const quality = parameters.map((parameter) => parameter.trim()).find((parameter) => parameter.startsWith("q="));
    const value = quality === undefined ? 1 : Number(quality.slice(2));
    ranges.set(mediaType.trim(), value >= 0 && value <= 1 ? value : 0);
  }
  const markdown = ranges.get("text/markdown") ?? 0;
  const html = ranges.get("text/html") ?? ranges.get("text/*") ?? ranges.get("*/*") ?? 0;
  return markdown > 0 && markdown >= html;
}

/** Known AI-agent fetchers. They get markdown when they don't explicitly ask for HTML. */
const AGENT_UA = /(ChatGPT-User|GPTBot|OAI-SearchBot|Claude-User|Claude-SearchBot|ClaudeBot|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|Applebot-Extended|Meta-ExternalAgent|MistralAI-User|DuckAssistBot|cohere-ai|YouBot)/i;

function agentWantsMarkdown(userAgent: string, accept: string) {
  if (!AGENT_UA.test(userAgent)) return false;
  const a = accept.toLowerCase();
  return !a.includes("text/html");
}

function contentSecurityPolicy(nonce?: string) {
  const dev = process.env.NODE_ENV === "development";
  const scriptNonce = nonce ? ` 'nonce-${nonce}'` : "";
  const stripe = "https://js.stripe.com https://checkout.stripe.com https://api.stripe.com";
  return [
    "default-src 'self'",
    `script-src 'self'${scriptNonce}${dev ? " 'unsafe-eval'" : ""} ${stripe}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.public.blob.vercel-storage.com ${stripe}`,
    "font-src 'self'",
    `connect-src 'self' ${stripe}`,
    "frame-src 'self' https://js.stripe.com https://checkout.stripe.com https://hooks.stripe.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** One-segment pages and route prefixes. Anything else of that shape is a 404. */
const KNOWN_ONE_SEGMENT = new Set(["agents", "auth", "contact", "create", "faq", "pricing", "admin", "mcp", "api"]);
/** Every two-segment page. Anything else of that shape would hit the `[lang]/[slug]` (or `docs/[kind]`) catch and,
 *  with cacheComponents, stream a soft 404 with status 200, so the proxy answers it with a real 404 instead. */
const KNOWN_TWO_SEGMENT = new Set([
  "/checkout/return",
  ...LOCALIZED_ROUTES.flatMap(({ lang, slug }) => [`/${lang}/${slug}`, `/${lang}/${slug}.md`]),
  ...["imprint", "privacy", "terms"].flatMap((doc) => [`/legal/${doc}`, `/legal/${doc}.md`]),
  ...["api", "mcp"].flatMap((kind) => [`/docs/${kind}`, `/docs/${kind}.md`]),
]);
/** First segments whose two-segment paths are served by route handlers or have their own guard. */
const TWO_SEGMENT_PASSTHROUGH = new Set(["api", "o", "admin", "create", "checkout"]);

/** Two-segment /.well-known documents (deeper ones such as mcp/server-card.json have no catch-all to fall into). */
const KNOWN_WELL_KNOWN = new Set(["agent-card.json", "ai-catalog.json", "api-catalog", "ard.json", "glama.json", "mcp-registry-auth", "mcptry-verify.txt"]);

/** True for paths no page serves. Deeper paths are left to the framework, which 404s them properly. */
export function isUnknownPage(pathname: string) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (guideRouteFor(path)) return false;
  const one = /^\/([^/.]+)$/.exec(path);
  if (one) return !KNOWN_ONE_SEGMENT.has(one[1]) && !one[1].startsWith("_");
  const two = /^\/([^/]+)\/([^/]+)$/.exec(path);
  if (!two || two[1].startsWith("_")) return false;
  const [, first, second] = two;
  // Otherwise `/.well-known/x` and `/xx/file.ext` fall into the `[lang]/[slug]` catch and stream a soft 404 (200).
  if (first === ".well-known") return !KNOWN_WELL_KNOWN.has(second);
  if (first === "designs" || first === "print-examples") return !second.includes("."); // static images: /designs/<id>.png, /print-examples/<side>.png
  if (TWO_SEGMENT_PASSTHROUGH.has(first) && !second.endsWith(".md")) return false;
  return !KNOWN_TWO_SEGMENT.has(path);
}

const NOT_FOUND_MARKDOWN = `# Not found

There is no page at this address.

- Home: https://sendchristmaspostcard.com/
- For AI agents: https://sendchristmaspostcard.com/llms.txt
- REST API: https://sendchristmaspostcard.com/openapi.json
- MCP server: https://sendchristmaspostcard.com/mcp
`;

/** Internal path with no route: rewriting to it renders the app's HTML not-found page with status 404. */
const NOT_FOUND_REWRITE = "/__not-found";

function withSecurityHeaders(response: Response, pathname: string, csp = "default-src 'none'; frame-ancestors 'none'") {
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", (pathname.startsWith("/o/") || pathname.startsWith("/checkout/")) ? "no-referrer" : "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), tools=(self)");
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

const PRIVATE_OR_INTERNAL_PREFIXES = [
  "/admin",
  "/o",
  "/checkout",
  "/api/v1/orders",
  "/api/v1/previews",
  "/api/v1/uploads",
  "/api/fulfilment",
  "/api/stripe",
  "/api/cron",
  "/_vercel",
  "/_next",
] as const;

function isPrivateOrInternal(pathname: string) {
  if (pathname === "/create/measure") return true;
  return PRIVATE_OR_INTERNAL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

const fallbackEvent = {
  waitUntil(promise: Promise<unknown>) {
    void promise.catch(() => undefined);
  },
} as NextFetchEvent;

/**
 * This app's own public content: every page, its markdown twin, the agent and discovery files, and the MCP server.
 * ora Agent Front reports these requests but never answers them, so agents always get the current version rather
 * than a copy ora made earlier, and MCP clients reach our server directly. ora still answers its own paths
 * (/ask, /.well-known/poppy.json, /__ora/status).
 */
function isOwnContent(pathname: string) {
  return KNOWN_PAGES.has(pathname) || Boolean(guideRouteFor(pathname))
    || pathname === "/mcp" || pathname === "/mcp/" || pathname.endsWith(".md");
}

export async function proxy(request: NextRequest, event?: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  if (!isPrivateOrInternal(pathname)) {
    if (isOwnContent(pathname)) {
      reportAgentFront(request, event ?? fallbackEvent);
    } else {
      const answer = await handleAgentFront(request, event ?? fallbackEvent);
      if (answer) return withSecurityHeaders(answer, pathname);
    }
  }
  const accept = request.headers.get("accept") ?? "";
  const isRead = request.method === "GET" || request.method === "HEAD";
  const unknown = isUnknownPage(pathname);
  // Agents (and dotted .md paths, which never render HTML) get a markdown 404; browsers get the HTML 404 page below.
  if (unknown && (!accept.toLowerCase().includes("text/html") || pathname.includes("."))) {
    return withSecurityHeaders(textResponse(request.method === "HEAD" ? null : NOT_FOUND_MARKDOWN, "text/markdown", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    }), pathname);
  }
  if (pathname.startsWith("/o/") && !/^\/o\/scp_(test|live)_[a-f0-9]{32}$/.test(pathname)) {
    return withSecurityHeaders(new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } }), pathname);
  }
  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && !isAdmin(request.headers)) {
    const configured = Boolean(process.env.ADMIN_TOKEN);
    const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    if (configured) headers.set("WWW-Authenticate", 'Basic realm="Postcard administration", charset="UTF-8"');
    return withSecurityHeaders(new Response(null, { status: configured ? 401 : 503, headers }), pathname);
  }
  const page = getMarkdownPage(pathname);
  const localized = unknown ? undefined : localizedRouteFor(pathname);
  const wantsMarkdown = isRead
    && (prefersMarkdown(accept) || agentWantsMarkdown(request.headers.get("user-agent") ?? "", accept));
  const serveMarkdown = Boolean(page && wantsMarkdown);
  if (localized && isRead && (localized.twin || wantsMarkdown)) {
    return withSecurityHeaders(textResponse(request.method === "HEAD" ? null : localizedMarkdown(localized.route), "text/markdown", {
      headers: {
        Vary: "Accept, User-Agent",
        Link: `<${publicUrl(localizedPath(localized.route.lang))}>; rel="canonical"`,
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    }), pathname);
  }
  const guide = unknown ? undefined : guideRouteFor(pathname);
  if (guide && isRead && (guide.twin || wantsMarkdown)) {
    return withSecurityHeaders(textResponse(request.method === "HEAD" ? null : guideMarkdown(guide.guide), "text/markdown", {
      headers: {
        Vary: "Accept, User-Agent",
        Link: `<${publicUrl(guide.guide.path)}>; rel="canonical"`,
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    }), pathname);
  }
  const mayRenderHtml = !serveMarkdown && pathname !== PATHS.mcp && !pathname.startsWith("/api/")
    && !pathname.startsWith("/.well-known/") && !pathname.startsWith("/_next/") && !/\.[^/]+$/.test(pathname);
  const nonce = mayRenderHtml ? randomBytes(16).toString("base64") : undefined;
  const csp = contentSecurityPolicy(nonce);

  let response: Response;
  if (serveMarkdown && page) {
    response = markdownResponse(page, request.method === "HEAD");
  } else if (nonce) {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("x-site-lang", languageForPath(pathname));
    headers.set("Content-Security-Policy", csp);
    response = unknown
      ? NextResponse.rewrite(new URL(NOT_FOUND_REWRITE, request.url), { request: { headers } })
      : NextResponse.next({ request: { headers } });
  } else {
    response = NextResponse.next();
  }

  if (localized) {
    response.headers.append("Link", `<${localizedTwinPath(localized.route)}>; rel="alternate"; type="text/markdown"`);
    response.headers.append("Vary", "Accept, User-Agent");
  }
  if (guide) {
    response.headers.append("Link", `<${guideTwinPath(guide.guide)}>; rel="alternate"; type="text/markdown"`);
    response.headers.append("Vary", "Accept, User-Agent");
  }
  if (page) {
    const twin = MARKDOWN_PAGES[page].twin;
    response.headers.append("Link", `<${twin}>; rel="alternate"; type="text/markdown"`);
    response.headers.append("Link", discoveryLinks);
    if (!serveMarkdown) response.headers.append("Vary", "Accept, User-Agent");
  }
  if (page || localized || guide || nonce) {
    // The App Router can replace Vary on HTML, and a response nonce must stay request-specific.
    response.headers.set("Cache-Control", "private, no-store");
  }

  return withSecurityHeaders(response, pathname, csp);
}
