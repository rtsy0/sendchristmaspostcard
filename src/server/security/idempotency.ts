/**
 * Idempotency-Key support (24 h), stored in Postgres.
 *
 *  - no key          → just run fn
 *  - new/expired key → reserve it atomically, run fn, store the response
 *  - same key + hash → replay the stored response (replayed: true); fn is NOT run again
 *  - different hash  → AppError("idempotency_conflict", 409)
 *  - still in flight → AppError("idempotency_conflict", 409, retryable), for up to 24 h
 *  - fn throws / 5xx → the claim is released so the client can retry with the same key
 *
 * Bodies are stored as JSON: T must be JSON-serialisable (Dates come back as strings on replay).
 */
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { AppError } from "@/server/contracts";
import { db } from "@/server/db/client";
import { idempotencyKeys } from "@/server/db/schema";

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const KEY_RE = /^[\x21-\x7e]{1,255}$/; // printable ASCII, no spaces (Stripe-style)

function expired() {
  return lt(idempotencyKeys.createdAt, sql`now() - ${IDEMPOTENCY_TTL_MS}::double precision * interval '1 millisecond'`);
}

export async function withIdempotency<T>(
  scope: string,
  key: string | undefined,
  requestHash: string,
  fn: () => Promise<{ status: number; body: T }>,
): Promise<{ status: number; body: T; replayed: boolean }> {
  if (key === undefined || key === "") {
    const r = await fn();
    return { ...r, replayed: false };
  }
  if (!KEY_RE.test(key)) {
    throw new AppError("validation_failed", "Idempotency-Key must be 1–255 printable ASCII characters.", {
      status: 400,
      field: "Idempotency-Key",
      hint: "Use a UUID v4 per logical request.",
    });
  }

  const identity = and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key));
  for (let attempt = 0; attempt < 3; attempt++) {
    const [claim] = await db
      .insert(idempotencyKeys)
      .values({ scope, key, requestHash })
      .onConflictDoUpdate({
        target: [idempotencyKeys.scope, idempotencyKeys.key],
        set: { requestHash, response: null, statusCode: null, createdAt: sql`now()` },
        setWhere: expired(),
      })
      .returning({ createdAt: sql<string>`${idempotencyKeys.createdAt}::text` });

    if (claim) {
      // Keep Postgres timestamp precision when identifying this reservation.
      const pendingClaim = and(
        identity,
        eq(idempotencyKeys.createdAt, sql`${claim.createdAt}::timestamptz`),
        isNull(idempotencyKeys.statusCode),
      );
      const release = async () => db.delete(idempotencyKeys).where(pendingClaim).catch(() => undefined);
      let result: { status: number; body: T };
      try {
        result = await fn();
      } catch (err) {
        await release();
        throw err;
      }
      if (result.status >= 500) {
        await release();
      } else {
        await db
          .update(idempotencyKeys)
          .set({ response: sql`${JSON.stringify(result.body ?? null)}::jsonb`, statusCode: result.status })
          .where(pendingClaim);
      }
      return { ...result, replayed: false };
    }

    const [existing] = await db.select().from(idempotencyKeys).where(identity);
    if (!existing) continue; // released between our insert and select: try to claim again

    if (existing.requestHash !== requestHash) {
      throw new AppError("idempotency_conflict", "This Idempotency-Key was already used with a different request.", {
        status: 409,
        field: "Idempotency-Key",
        hint: "Use a new Idempotency-Key for a different request.",
      });
    }
    if (existing.statusCode === null) {
      throw new AppError("idempotency_conflict", "A request with this Idempotency-Key is still being processed.", {
        status: 409,
        field: "Idempotency-Key",
        hint: "Retry the same request in a few seconds.",
        retryable: true,
      });
    }
    return { status: existing.statusCode, body: existing.response as T, replayed: true };
  }

  throw new AppError("idempotency_conflict", "Could not acquire the Idempotency-Key; please retry.", {
    status: 409,
    retryable: true,
  });
}

/** Delete entries older than 24 h (call from a cron). */
export async function purgeIdempotencyKeys(): Promise<void> {
  await db.delete(idempotencyKeys).where(expired());
}
