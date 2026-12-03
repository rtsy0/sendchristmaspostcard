/**
 * Idempotency-Key support (24 h), stored in Postgres.
 *
 *  - no key          → just run fn
 *  - new key         → claim it (INSERT ... ON CONFLICT DO NOTHING), run fn, store the response
 *  - same key + hash → replay the stored response (replayed: true); fn is NOT run again
 *  - different hash  → AppError("idempotency_conflict", 409)
 *  - still in flight → AppError("idempotency_conflict", 409, retryable)
 *  - fn throws / 5xx → the claim is released so the client can retry with the same key
 *
 * Bodies are stored as JSON: T must be JSON-serialisable (Dates come back as strings on replay).
 */
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { AppError } from "@/server/contracts";
import { db } from "@/server/db/client";
import { idempotencyKeys } from "@/server/db/schema";

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** A claim with no response after this long is treated as abandoned (crashed function). */
const STALE_CLAIM_MS = 5 * 60 * 1000;
const KEY_RE = /^[\x21-\x7e]{1,255}$/; // printable ASCII, no spaces (Stripe-style)

async function release(scope: string, key: string): Promise<void> {
  await db
    .delete(idempotencyKeys)
    .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key), isNull(idempotencyKeys.statusCode)));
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

  for (let attempt = 0; attempt < 3; attempt++) {
    const claimed = await db
      .insert(idempotencyKeys)
      .values({ scope, key, requestHash })
      .onConflictDoNothing()
      .returning({ key: idempotencyKeys.key });

    if (claimed.length > 0) {
      let result: { status: number; body: T };
      try {
        result = await fn();
      } catch (err) {
        await release(scope, key).catch(() => undefined);
        throw err;
      }
      if (result.status >= 500) {
        await release(scope, key).catch(() => undefined);
      } else {
        await db
          .update(idempotencyKeys)
          .set({ response: sql`${JSON.stringify(result.body ?? null)}::jsonb`, statusCode: result.status })
          .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)));
      }
      return { ...result, replayed: false };
    }

    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)));
    if (!existing) continue; // released between our insert and select: try to claim again

    const age = Date.now() - existing.createdAt.getTime();
    if (age > IDEMPOTENCY_TTL_MS || (existing.statusCode === null && age > STALE_CLAIM_MS)) {
      // Expired entry or abandoned claim: remove exactly that row (by created_at) and retry.
      await db
        .delete(idempotencyKeys)
        .where(
          and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key), eq(idempotencyKeys.createdAt, existing.createdAt)),
        );
      continue;
    }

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
  await db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, new Date(Date.now() - IDEMPOTENCY_TTL_MS)));
}
