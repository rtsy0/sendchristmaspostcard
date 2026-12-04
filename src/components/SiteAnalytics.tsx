"use client";

import { Analytics } from "@vercel/analytics/next";
import { redactAnalyticsEvent } from "@/lib/analytics";

/**
 * Vercel Web Analytics with order references and query values redacted before anything is sent.
 * The script and beacons are pinned to Vercel's fixed `/_vercel/insights` routes. The default
 * build-time random prefix is a two-segment path that `src/proxy.ts` would answer with a 404.
 */
const INSIGHTS = "/_vercel/insights";

export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={redactAnalyticsEvent}
      scriptSrc={`${INSIGHTS}/script.js`}
      endpoint={INSIGHTS}
      viewEndpoint={`${INSIGHTS}/view`}
      eventEndpoint={`${INSIGHTS}/event`}
    />
  );
}
