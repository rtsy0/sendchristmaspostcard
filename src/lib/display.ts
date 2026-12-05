/**
 * Display helpers for prices, countries and cutoffs. Pure functions over the shared
 * constants; every number shown on the site comes from PRICES and the per-supplier cutoff rules
 * (christmasCutoffs: US → Lob, GB → Stannp, everywhere else print.one).
 */
import {
  BLOCKED_COUNTRIES,
  PRICES,
  PRINT_PROFILES,
  type Currency,
  type Lang,
  type OfferedCurrency,
  type ProviderName,
  type Zone,
} from "@/core/constants";
import { zoneFor } from "@/core/countries";
import { orderCurrency } from "@/core/currency";
import { christmasCutoffs, cutoffFor, plannedProvider } from "@/core/cutoffs";

const trim = (profile: keyof typeof PRINT_PROFILES) => PRINT_PROFILES[profile].trimMm.map(Math.round).join(" × ");

/** The card as printed: A6 at print.one and Stannp, the American 4 × 6 in at Lob, which prints every US card. */
export const CARD_SIZE = `A6 (${trim("printone_a6")} mm), or the American 4 × 6 in (${trim("lob_4x6")} mm) for cards to the US`;

const CURRENCY_LOCALE: Record<Currency, string> = {
  EUR: "en-IE",
  USD: "en-US",
  GBP: "en-GB",
  PLN: "pl-PL",
  CHF: "de-CH",
  CZK: "cs-CZ",
  DKK: "da-DK",
  SEK: "sv-SE",
};

/** 325 EUR → "€3.25"; 7900 CZK → "79 Kč" (whole amounts drop the decimals). Defaults to the currency's home locale. */
export function formatPrice(minor: number, currency: Currency, locale: string = CURRENCY_LOCALE[currency]): string {
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(minor / 100);
}

export function priceFor(currency: Currency, zone: Zone): string {
  return formatPrice(PRICES[currency][zone], currency);
}

/** The headline price: cheapest EUR card. */
export const FROM_PRICE = priceFor("EUR", "europe");

/** The currency rule for people, with what Stripe shows at checkout. Agents get CURRENCY_RULE (core/currency). */
export const CURRENCY_NOTE = "If every card goes to the US you pay in US dollars, and if every card goes to the UK in pounds; any other order is in euros, and at checkout Stripe can show you the total in your own currency.";

export type DestinationPrice = { key: string; label: string; note: string; currency: OfferedCurrency; price: string };

/** The price of a card to `country` in an order whose cards all go there, optionally formatted for `locale`. */
export function cardPriceTo(country: string, locale?: string) {
  const currency = orderCurrency([country]);
  return { currency, price: formatPrice(PRICES[currency][zoneFor(country)], currency, locale) };
}

/** In an order with cards to several countries everything is in EUR at the card's zone price. */
function mixedNote(country: string) {
  return `${priceFor("EUR", zoneFor(country))} in an order that also has cards to other countries`;
}

/** Per-card price for each kind of destination, in the currency an order to it alone is charged in. */
export const DESTINATION_PRICES: DestinationPrice[] = [
  { key: "US", label: "United States", note: mixedNote("US"), ...cardPriceTo("US") },
  { key: "GB", label: "United Kingdom", note: mixedNote("GB"), ...cardPriceTo("GB") },
  { key: "europe", label: "Europe", note: "EU, EEA, Switzerland and the rest of Europe", currency: "EUR", price: priceFor("EUR", "europe") },
  { key: "world", label: "Rest of the world", note: "Canada, Australia and everywhere else we deliver", currency: "EUR", price: priceFor("EUR", "world") },
];

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** "DE" → "Germany". "GB" reads as "UK" in short lists when `short` is set. */
export function countryName(code: string, opts: { short?: boolean } = {}): string {
  if (opts.short && code === "GB") return "UK";
  if (opts.short && code === "US") return "US";
  return regionNames.of(code) ?? code;
}

/** Joins names as "A, B & C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

const MONTH_DAY = new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", timeZone: "UTC" });
const LONG_DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/** "2026-12-16" → "Dec 16". */
export function shortDate(isoDay: string): string {
  const parts = MONTH_DAY.formatToParts(new Date(`${isoDay}T12:00:00Z`));
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return `${month} ${day}`;
}

/** "2026-12-16" → "Wednesday 16 December". */
export function longDate(isoDay: string): string {
  return LONG_DATE.format(new Date(`${isoDay}T12:00:00Z`)).replace(",", "");
}

/**
 * End of the order-by day (23:59:59 Europe/Warsaw) as an ISO instant. December in Warsaw is
 * always CET (UTC+1), so the offset is fixed for every Christmas cutoff.
 */
export function orderByInstant(isoDay: string): string {
  return `${isoDay}T23:59:59+01:00`;
}

export type CutoffRow = {
  key: string;
  label: string;
  /** Country names, or for the "rest" rows a one-line description of what they cover. */
  countries: string[];
  /** Where the cards are printed. */
  printedIn: string;
  provider: ProviderName;
  orderBy: string;
  deliveryDays: [number, number];
};

const REST_LABELS = {
  "europe-rest": "Rest of Europe",
  "world-rest": "Rest of the world",
} as const;

const REST_NOTES = {
  "europe-rest": "Every other EU and EEA country, plus the rest of geographic Europe",
  "world-rest": "Canada, Australia, New Zealand and every other destination not listed above",
} as const;

export const PRINTED_IN: Record<ProviderName, string> = {
  printone: "the Netherlands",
  stannp: "the UK",
  lob: "the US",
};

/** Cutoff table rows with readable country names, each under the supplier that prints it. */
export function cutoffRows(): CutoffRow[] {
  return christmasCutoffs().map(({ countries, provider, orderBy, deliveryDays }) => {
    const common = { provider, printedIn: PRINTED_IN[provider], orderBy, deliveryDays };
    if (typeof countries === "string") {
      return { key: countries, label: REST_LABELS[countries], countries: [REST_NOTES[countries]], ...common };
    }
    const names = countries.map((c) => countryName(c));
    return { key: `${provider}-${countries.join("-")}`, label: joinNames(names), countries: names, ...common };
  });
}

/**
 * The rows the homepage dates section shows. Today that is every row; if it is ever shortened it must stay a
 * subset of `cutoffRows()` (same labels and dates) and link to /pricing, which tests/discovery checks.
 */
export function homepageCutoffRows(): CutoffRow[] {
  return cutoffRows();
}

/** Why the dates differ by destination. One sentence, shared by every agent-facing text. */
export const CUTOFF_EXPLANATION =
  "Each destination is printed by one supplier, so order-by dates differ by destination: the United States in the US (Lob, USPS First-Class), the United Kingdom in the UK (Stannp), everything else in the Netherlands (print.one, PostNL).";

/** The order-by table as Markdown, identical in pricing.md, llms.txt, the agent guide and SKILL.md. */
export function cutoffMarkdownTable(): string {
  const body = cutoffRows().map(({ label, countries, key, printedIn, orderBy, deliveryDays }) => {
    const destination = key.endsWith("-rest") ? `${label} (${countries[0]})` : label;
    return `| ${destination} | ${orderBy} | ${deliveryDays.join("–")} | ${printedIn} |`;
  });
  return ["| Destination | Order by | Delivery estimate (working days) | Printed in |", "| --- | --- | --- | --- |", ...body].join("\n");
}

/** The order-by day (YYYY-MM-DD, Europe/Warsaw) for `code` on its planned supplier. */
function orderByDay(code: string): string {
  const instant = cutoffFor(code, plannedProvider(code)).orderBy;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(instant);
}

/** The headline cutoff shown on the landing page: Germany, joined by the UK when the dates match. */
export const HEADLINE_CUTOFF = (() => {
  const orderBy = orderByDay("DE");
  return { label: orderByDay("GB") === orderBy ? "Germany & UK" : "Germany", orderBy };
})();

export const BLOCKED_COUNTRY_NAMES = BLOCKED_COUNTRIES.map((c) => countryName(c));

/** A language's own name, capitalised: "pl" → "Polski". */
export function nativeLanguageName(lang: Lang): string {
  const name = new Intl.DisplayNames([lang], { type: "language" }).of(lang) ?? lang;
  return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
}

export function englishLanguageName(lang: Lang): string {
  return new Intl.DisplayNames(["en"], { type: "language" }).of(lang) ?? lang;
}
