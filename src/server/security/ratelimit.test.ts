import { hasDb } from "@/server/test-support/env";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";
import { RATE_LIMITS, rateLimit, rateLimitHeaders } from "./ratelimit";

describe("rate limit table", () => {
  it("matches the spec", () => {
    expect(RATE_LIMITS).toEqual({ quote: 60, upload: 10, prepare: 10, checkout: 10, status: 120, mcp: 120, pay: 5 });
  });
});

describe("rateLimitHeaders", () => {
  it("sets RateLimit-* and no Retry-After when ok", () => {
    const h = rateLimitHeaders({ ok: true, limit: 10, remaining: 7, resetSeconds: 42 });
    expect(h.get("RateLimit-Limit")).toBe("10");
    expect(h.get("RateLimit-Remaining")).toBe("7");
    expect(h.get("RateLimit-Reset")).toBe("42");
    expect(h.has("Retry-After")).toBe(false);
  });
  it("adds Retry-After when limited", () => {
    const h = rateLimitHeaders({ ok: false, limit: 10, remaining: 0, resetSeconds: 13 });
    expect(h.get("Retry-After")).toBe("13");
  });
});

describe.skipIf(!hasDb)("rateLimit (Postgres)", () => {
  const keys: string[] = [];

  function newKey(...buckets: Array<"prepare" | "pay" | "quote">): string {
    const key = `test-${randomUUID()}`;
    keys.push(...buckets.map((bucket) => `${bucket}:${key}`));
    return key;
  }

  beforeEach(() => vi.setSystemTime(new Date()));
  afterEach(async () => {
    vi.useRealTimers();
    await db.delete(rateLimits).where(inArray(rateLimits.key, keys.splice(0)));
  });

  it("the 11th prepare in a window is refused", async () => {
    const key = newKey("prepare");
    const results = [];
    for (let i = 0; i < 11; i++) results.push(await rateLimit("prepare", key));
    expect(results.slice(0, 10).every((r) => r.ok)).toBe(true);
    expect(results[0]).toMatchObject({ ok: true, limit: 10, remaining: 9 });
    expect(results[9]).toMatchObject({ ok: true, remaining: 0 });
    expect(results[10]).toMatchObject({ ok: false, limit: 10, remaining: 0 });
    for (const r of results) {
      expect(r.resetSeconds).toBeGreaterThanOrEqual(1);
      expect(r.resetSeconds).toBeLessThanOrEqual(60);
    }
  });

  it("counts concurrent hits atomically", async () => {
    const key = newKey("pay");
    const results = await Promise.all(Array.from({ length: 8 }, () => rateLimit("pay", key)));
    expect(results.filter((r) => r.ok).length).toBe(5);
    expect(results.filter((r) => !r.ok).length).toBe(3);
  });

  it("buckets and keys are independent", async () => {
    const key = newKey("pay", "quote");
    for (let i = 0; i < 5; i++) await rateLimit("pay", key);
    expect((await rateLimit("pay", key)).ok).toBe(false);
    expect((await rateLimit("quote", key)).ok).toBe(true);
    expect((await rateLimit("pay", newKey("pay"))).ok).toBe(true);
  });
});
