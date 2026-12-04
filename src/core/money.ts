/** Money helpers. Amounts are always integer minor units. Pure. */
import type { Currency } from "./constants";
import type { Money } from "./schemas";

export const DEFAULT_MONEY_LOCALE = "en";

export function minorDigits(currency: Currency): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

/** Formats minor units with Intl, e.g. formatMoney(1399, "PLN", "pl") → "13,99 zł". */
export function formatMoney(amount: number, currency: Currency, locale: string = DEFAULT_MONEY_LOCALE): string {
  if (!Number.isInteger(amount)) throw new RangeError(`Money amount must be integer minor units, got ${amount}`);
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount / 10 ** digits);
}

export function money(amount: number, currency: Currency, locale?: string): Money {
  return { amount, currency, formatted: formatMoney(amount, currency, locale) };
}
