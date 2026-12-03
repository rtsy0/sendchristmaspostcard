import { hasDb } from "@/server/test-support/env";
import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/contracts";
import { withIdempotency } from "./idempotency";

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof AppError ? e.code : `non-AppError: ${String(e)}`;
  }
}

describe("withIdempotency without a key", () => {
  it("just runs fn", async () => {
    const fn = vi.fn(async () => ({ status: 201, body: { a: 1 } }));
    expect(await withIdempotency("test", undefined, "h", fn)).toEqual({ status: 201, body: { a: 1 }, replayed: false });
    expect(await withIdempotency("test", undefined, "h", fn)).toEqual({ status: 201, body: { a: 1 }, replayed: false });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed keys", async () => {
    const fn = vi.fn(async () => ({ status: 200, body: {} }));
    expect(await codeOf(withIdempotency("test", "x".repeat(300), "h", fn))).toBe("validation_failed");
    expect(await codeOf(withIdempotency("test", "bad\nkey", "h", fn))).toBe("validation_failed");
    expect(fn).not.toHaveBeenCalled();
  });
});

describe.skipIf(!hasDb)("withIdempotency (Postgres)", () => {
  const scope = "test";

  it("same key + same hash replays the stored response without re-running", async () => {
    const key = `k-${randomUUID()}`;
    const fn = vi.fn(async () => ({ status: 201, body: { ref: "abc", n: 1 } }));
    const first = await withIdempotency(scope, key, "hash-1", fn);
    const second = await withIdempotency(scope, key, "hash-1", fn);
    expect(first).toEqual({ status: 201, body: { ref: "abc", n: 1 }, replayed: false });
    expect(second).toEqual({ status: 201, body: { ref: "abc", n: 1 }, replayed: true });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("same key + different hash → idempotency_conflict", async () => {
    const key = `k-${randomUUID()}`;
    await withIdempotency(scope, key, "hash-1", async () => ({ status: 200, body: { ok: true } }));
    const fn = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    expect(await codeOf(withIdempotency(scope, key, "hash-2", fn))).toBe("idempotency_conflict");
    expect(fn).not.toHaveBeenCalled();
  });

  it("keys are scoped", async () => {
    const key = `k-${randomUUID()}`;
    await withIdempotency("scope-a", key, "h", async () => ({ status: 200, body: "a" }));
    const r = await withIdempotency("scope-b", key, "other", async () => ({ status: 200, body: "b" }));
    expect(r).toEqual({ status: 200, body: "b", replayed: false });
  });

  it("concurrent duplicates run fn once; the loser gets a retryable conflict", async () => {
    const key = `k-${randomUUID()}`;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fn = vi.fn(async () => {
      await gate;
      return { status: 201, body: { once: true } };
    });
    const a = withIdempotency(scope, key, "h", fn);
    await new Promise((r) => setTimeout(r, 300));
    const bErr = await withIdempotency(scope, key, "h", fn).then(
      () => null,
      (e: unknown) => e,
    );
    release();
    expect(await a).toMatchObject({ replayed: false });
    expect(bErr).toBeInstanceOf(AppError);
    expect((bErr as AppError).code).toBe("idempotency_conflict");
    expect((bErr as AppError).opts.retryable).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(await withIdempotency(scope, key, "h", fn)).toMatchObject({ replayed: true, body: { once: true } });
  });

  it("a thrown error releases the key so the client can retry", async () => {
    const key = `k-${randomUUID()}`;
    const boom = new AppError("payment_provider_error", "down", { retryable: true });
    expect(await codeOf(withIdempotency(scope, key, "h", async () => Promise.reject(boom)))).toBe("payment_provider_error");
    expect(await withIdempotency(scope, key, "h", async () => ({ status: 200, body: 1 }))).toEqual({
      status: 200,
      body: 1,
      replayed: false,
    });
  });

  it("5xx results are not stored", async () => {
    const key = `k-${randomUUID()}`;
    await withIdempotency(scope, key, "h", async () => ({ status: 503, body: "busy" }));
    expect(await withIdempotency(scope, key, "h", async () => ({ status: 200, body: "fine" }))).toMatchObject({
      replayed: false,
      body: "fine",
    });
  });
});
