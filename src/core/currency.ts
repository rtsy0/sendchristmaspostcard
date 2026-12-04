/**
 * Which currency an order is charged in. Buyers never choose: the destinations decide, one rule per order.
 * It follows the suppliers: Lob prints the US, Stannp the UK, print.one everywhere else. Pure.
 */
import type { OfferedCurrency } from "./constants";

/** The rule in one sentence, for docs, schema descriptions and tool specs. */
export const CURRENCY_RULE = "The currency follows the destinations: USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR.";

const SINGLE_COUNTRY_CURRENCY: Partial<Record<string, OfferedCurrency>> = { US: "USD", GB: "GBP" };

/** USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR (including any mix). */
export function orderCurrency(countries: readonly string[]): OfferedCurrency {
  const destinations = new Set(countries.map((country) => country.trim().toUpperCase()));
  if (destinations.size !== 1) return "EUR";
  const [only] = destinations;
  return SINGLE_COUNTRY_CURRENCY[only] ?? "EUR";
}
