/** Canonical payload hashing: binds price and content of a prepared order. */
import { createHash } from "node:crypto";
import type { z } from "zod";
import { orderCurrency } from "./currency";
import { PrepareInputSchema } from "./schemas";
import { AppError } from "@/server/contracts";

/** JSON with object keys sorted recursively and undefined values dropped. Array order is preserved. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}

/**
 * sha256 hex of the canonical JSON of the input after schema parsing (defaults applied, countries upper-cased).
 * An input `currency` is ignored; the currency derived from the destinations is bound instead, which keeps
 * the hash of an EUR order identical to the one computed while buyers still sent a currency.
 */
export function canonicalPayloadHash(input: z.input<typeof PrepareInputSchema>): string {
  const parsed = PrepareInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("validation_failed", "Order payload failed validation.", {
      status: 400,
      details: parsed.error.issues,
    });
  }
  const payload = { ...parsed.data, currency: orderCurrency(parsed.data.recipients.map(({ address }) => address.country)) };
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}
