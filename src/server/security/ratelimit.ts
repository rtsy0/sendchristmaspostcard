/**
 * Fixed 60-second window rate limiting in Postgres (one atomic upsert per hit).
 * Callers pick the key, normally `ipHash(clientIp(req))` or an order ref.
 */
import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import type { RateLimitBucket, RateLimitResult } from "@/server/contracts";
import { db } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";

/** Requests per 60 s window, per bucket and key. */
export const RATE_LIMITS: Record<RateLimitBucket, number> = {
  quote: 60,
  upload: 10,
  prepare: 10,
  checkout: 10,
  status: 120,
  mcp: 120,
  pay: 5,
};

const WINDOW_MS = 60_000;
const RETENTION_MS = 10 * 60_000;

function storageKey(bucket: RateLimitBucket, key: string): string {
  // Bound the key size; long/odd keys are hashed.
  const k = key.length <= 128 && /^[\w.:@-]+$/.test(key) ? key : `h:${createHash("sha256").update(key).digest("hex")}`;
  return `${bucket}:${k}`;
}

export async function rateLimit(bucket: RateLimitBucket, key: string): Promise<RateLimitResult> {
  const limit = RATE_LIMITS[bucket];
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / WINDOW_MS) * WINDOW_MS);

  const [row] = await db
    .insert(rateLimits)
    .values({ key: storageKey(bucket, key), windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });

  // Opportunistic cleanup (~1% of hits); a cron can also call purgeRateLimits().
  if (Math.random() < 0.01) await purgeRateLimits().catch(() => undefined);

  const count = row?.count ?? 1;
  const resetSeconds = Math.max(1, Math.ceil((windowStart.getTime() + WINDOW_MS - now) / 1000));
  return { ok: count <= limit, limit, remaining: Math.max(0, limit - count), resetSeconds };
}

/** Delete windows older than 10 minutes. */
export async function purgeRateLimits(): Promise<void> {
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(Date.now() - RETENTION_MS)));
}

/** IETF RateLimit headers (draft-ietf-httpapi-ratelimit-headers) + Retry-After when limited. */
export function rateLimitHeaders(r: RateLimitResult): Headers {
  const h = new Headers();
  h.set("RateLimit-Limit", String(r.limit));
  h.set("RateLimit-Remaining", String(r.remaining));
  h.set("RateLimit-Reset", String(r.resetSeconds));
  if (!r.ok) h.set("Retry-After", String(r.resetSeconds));
  return h;
}
