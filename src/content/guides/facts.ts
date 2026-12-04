/**
 * Facts every guide reads, computed from the shared tables so a guide can never contradict the pricing page,
 * the quotes or llms.txt. Pure: no I/O.
 */
import { CHRISTMAS_YEAR, LIMITS, PRICES, type ProviderName } from "@/core/constants";
import { zoneFor } from "@/core/countries";
import { cutoffFor, plannedProvider } from "@/core/cutoffs";
import { cardPriceTo, longDate, PRINTED_IN, priceFor } from "@/lib/display";

/** The day guides were last fact-checked. Bump it when you re-check prices, dates or competitor facts. */
export const GUIDES_UPDATED = "2026-12-04";

export { CHRISTMAS_YEAR, LIMITS };

const WARSAW_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" });

/** Who posts the cards each supplier prints. */
export const POSTED_WITH: Record<ProviderName, string> = {
  printone: "PostNL",
  lob: "USPS First-Class Mail",
  stannp: "Royal Mail",
};

export type DestinationFacts = {
  country: string;
  provider: ProviderName;
  /** Price of one card in an order whose cards all go to this country, in that order's currency. */
  price: string;
  currency: string;
  /** Price of a card to this country inside an order that also has cards elsewhere (always EUR). */
  mixedPrice: string;
  /** "2026-12-16". */
  orderByDay: string;
  /** "Wednesday 16 December". */
  orderByLong: string;
  deliveryDays: [number, number];
  printedIn: string;
  postedWith: string;
};

export function destinationFacts(country: string): DestinationFacts {
  const provider = plannedProvider(country);
  const { orderBy, deliveryDays } = cutoffFor(country, provider);
  const orderByDay = WARSAW_DAY.format(orderBy);
  const { price, currency } = cardPriceTo(country);
  return {
    country,
    provider,
    price,
    currency,
    mixedPrice: priceFor("EUR", zoneFor(country)),
    orderByDay,
    orderByLong: longDate(orderByDay),
    deliveryDays,
    printedIn: PRINTED_IN[provider],
    postedWith: POSTED_WITH[provider],
  };
}

/** Cheapest card anywhere, for "from €3.25" lines. */
export const FROM_EUR = priceFor("EUR", "europe");
export const WORLD_EUR = priceFor("EUR", "world");
export const US_PRICE = cardPriceTo("US").price;
export const UK_PRICE = cardPriceTo("GB").price;
export const MAX_RECIPIENTS = LIMITS.maxRecipients;
export const EUR_EUROPE_MINOR = PRICES.EUR.europe;
/** Original designs (photo frames not counted). Kept in step with src/designs/registry.ts by a test. */
export const DESIGN_COUNT = 12;
