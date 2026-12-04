import type { BeforeSendEvent } from "@vercel/analytics/next";

/** Checkout pages whose path holds no identifier. Anything else under /checkout/ is redacted. */
const CHECKOUT_PAGES = new Set(["/checkout/return"]);

/** A `?ref=` referral tag we hand out (`producthunt`, `mcpservers`). Anything longer or freer could be personal text. */
const REF_TAG = /^[a-z0-9][a-z0-9._-]{0,39}$/i;

const keepParam = ([key, value]: [string, string]) => key.toLowerCase().startsWith("utm_") || (key === "ref" && REF_TAG.test(value));

/**
 * Vercel Web Analytics `beforeSend` hook. Keeps order references, Stripe session ids and other
 * query values out of analytics: order pages collapse to `/o/[ref]`, only `utm_*` tags and a short
 * `ref` referral tag survive in the query, the fragment is dropped, and admin pages are not reported at all.
 */
export function redactAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  let url: URL;
  try {
    url = new URL(event.url);
  } catch {
    return null;
  }
  const path = url.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  if (path.startsWith("/o/")) url.pathname = "/o/[ref]";
  else if (path.startsWith("/checkout/") && !CHECKOUT_PAGES.has(path)) url.pathname = "/checkout/[path]";

  const kept = [...url.searchParams].filter(keepParam);
  url.search = new URLSearchParams(kept).toString();
  url.hash = "";
  // URL encodes the brackets; decode them so the dashboard shows a readable route.
  return { ...event, url: url.toString().replace("%5Bref%5D", "[ref]").replace("%5Bpath%5D", "[path]") };
}
