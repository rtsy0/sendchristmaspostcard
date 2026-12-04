/** Machine Payments Protocol (MPP) rules for paying a prepared order. Pure. */
import { createHash } from "node:crypto";
import { LIMITS, type Currency } from "./constants";
import { formatMoney, minorDigits } from "./money";
import { MARGIN_FX_EUR_PER_UNIT } from "./pricing";
import { AppError } from "@/server/contracts";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** MPP amounts are decimal strings with the currency's precision: 650 EUR minor units → "6.50". */
export function mppAmount(minor: number, currency: Currency): { amount: string; decimals: number } {
  if (!Number.isSafeInteger(minor) || minor <= 0) throw new RangeError(`MPP amount must be positive integer minor units, got ${minor}`);
  const decimals = minorDigits(currency);
  if (decimals === 0) return { amount: String(minor), decimals };
  const digits = String(minor).padStart(decimals + 1, "0");
  return { amount: `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`, decimals };
}

/**
 * LIMITS.mppMaxOrderMinor is a EUR-cent cap. Other currencies are compared by their EUR equivalent at the fixed
 * planning rates, so a CZK or SEK order is not capped at 100 crowns.
 */
export function mppCapExceeded(total: number, currency: Currency): boolean {
  return total * MARGIN_FX_EUR_PER_UNIT[currency] > LIMITS.mppMaxOrderMinor;
}

/** Refuses a machine payment above the agent's approved maxAmount or above the autonomous payment cap. */
export function assertMppAmountAllowed({ total, currency, maxAmount }: { total: number; currency: Currency; maxAmount?: number }) {
  if (maxAmount !== undefined && total > maxAmount) {
    throw new AppError("amount_exceeds_max", `The order total (${formatMoney(total, currency)}) is higher than maxAmount.`, {
      status: 422, field: "maxAmount",
      hint: `Ask the user to approve the full total, then retry with maxAmount of at least ${total} (minor units).`,
    });
  }
  if (mppCapExceeded(total, currency)) {
    throw new AppError("amount_exceeds_max", `Machine payments are limited to orders up to ${formatMoney(LIMITS.mppMaxOrderMinor, "EUR")} or the equivalent.`, {
      status: 409, hint: "Send the user the checkout link to pay this order instead.",
    });
  }
}

/** Stripe idempotency key for charging one Shared Payment Token for one order. The token itself is hashed. */
export function mppPaymentKey(orderId: string, spt: string): string {
  return `scp-mpp-${orderId}-${sha256(spt).slice(0, 32)}`;
}

/** Challenge scope binding a credential to one order, so it cannot pay another order with the same total. */
export function mppScope(ref: string): string {
  return `scp-order-${sha256(`mpp-scope:${ref}`).slice(0, 32)}`;
}
