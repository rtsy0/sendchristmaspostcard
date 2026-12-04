import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { languageForPath, LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { getMarkdownPage, MARKDOWN_PAGES } from "@/server/seo/content";
import { markdownResponse } from "@/server/seo/responses";
import { DISCOVERY_PATHS as PATHS } from "@/server/seo/site";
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

/** Every two-segment HTML page. Anything else of that shape would hit the `[lang]/[slug]` (or `docs/[kind]`) catch and,
 *  with cacheComponents, stream a soft 404 with status 200, so the proxy answers it with a real 404 instead. */
const KNOWN_TWO_SEGMENT_PAGES = new Set([
  ...LOCALIZED_ROUTES.map(({ lang, slug }) => `/${lang}/${slug}`),
  "/legal/imprint",
  "/legal/privacy",
  "/legal/terms",
  "/docs/api",
  "/docs/mcp",
]);
/** First segments whose two-segment paths are served by route handlers or have their own guard. */
const TWO_SEGMENT_PASSTHROUGH = new Set(["api", "o", "admin", "create", "_next"]);

function isUnknownTwoSegmentPage(pathname: string) {
  const match = /^\/([^/.]+)\/([^/.]+)\/?$/.exec(pathname);
  if (!match || TWO_SEGMENT_PASSTHROUGH.has(match[1])) return false;
  return !KNOWN_TWO_SEGMENT_PAGES.has(`/${match[1]}/${match[2]}`);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isUnknownTwoSegmentPage(pathname)) {
    return new Response("# Not found\n\nThis page does not exist. Start at https://sendchristmaspostcard.com/ or read /llms.txt.\n", {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  if (pathname.startsWith("/o/") && !/^\/o\/scp_(test|live)_[a-f0-9]{32}$/.test(pathname)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && !isAdmin(request.headers)) {
    const configured = Boolean(process.env.ADMIN_TOKEN);
    const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    if (configured) headers.set("WWW-Authenticate", 'Basic realm="Postcard administration", charset="UTF-8"');
    return new Response(null, { status: configured ? 401 : 503, headers });
  }
  const page = getMarkdownPage(pathname);
  const isRead = request.method === "GET" || request.method === "HEAD";
  const accept = request.headers.get("accept") ?? "";
  const serveMarkdown = page && isRead
    && (prefersMarkdown(accept) || agentWantsMarkdown(request.headers.get("user-agent") ?? "", accept));
  const mayRenderHtml = !serveMarkdown && pathname !== PATHS.mcp && !pathname.startsWith("/api/")
    && !pathname.startsWith("/.well-known/") && !pathname.startsWith("/_next/") && !/\.[^/]+$/.test(pathname);
  const nonce = mayRenderHtml ? randomBytes(16).toString("base64") : undefined;
  const csp = contentSecurityPolicy(nonce);

  let response: Response;
  if (serveMarkdown) {
    response = markdownResponse(page, request.method === "HEAD");
  } else if (nonce) {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("x-site-lang", languageForPath(pathname));
    headers.set("Content-Security-Policy", csp);
    response = NextResponse.next({ request: { headers } });
  } else {
    response = NextResponse.next();
  }

  if (page) {
    const twin = MARKDOWN_PAGES[page].twin;
    response.headers.append("Link", `<${twin}>; rel="alternate"; type="text/markdown"`);
    response.headers.append("Link", discoveryLinks);
    if (!serveMarkdown) response.headers.append("Vary", "Accept, User-Agent");
  }
  if (page || nonce) {
    // The App Router can replace Vary on HTML, and a response nonce must stay request-specific.
    response.headers.set("Cache-Control", "private, no-store");
  }

  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), tools=(self)");
  response.headers.set("Content-Security-Policy", csp);
  return response;
}
