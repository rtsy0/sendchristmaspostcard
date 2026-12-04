/**
 * Display helpers for prices, countries and cutoffs. Pure functions over the shared
 * constants; every number shown on the site comes from PRICES / CUTOFF_RULES.
 */
import {
  BLOCKED_COUNTRIES,
  CUTOFF_RULES,
  CURRENCIES,
  PRICES,
  type Currency,
  type Lang,
  type Zone,
} from "@/core/constants";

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

export const CURRENCY_LIST = CURRENCIES;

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
  countries: string[];
  orderBy: string;
  deliveryDays: [number, number];
};

const REST_LABELS = {
  "europe-rest": "Rest of Europe",
  "world-rest": "Rest of the world",
} as const;

const REST_NOTES = {
  "europe-rest": "Every other EU and EEA country, plus the rest of geographic Europe",
  "world-rest": "United States, Canada, Australia, New Zealand and everywhere else we deliver",
} as const;

/** Cutoff table rows with readable country names. */
export function cutoffRows(): CutoffRow[] {
  return CUTOFF_RULES.map((rule) => {
    if (typeof rule.countries === "string") {
      return {
        key: rule.countries,
        label: REST_LABELS[rule.countries],
        countries: [REST_NOTES[rule.countries]],
        orderBy: rule.orderBy,
        deliveryDays: rule.deliveryDays,
      };
    }
    const names = rule.countries.map((c) => countryName(c));
    return {
      key: rule.countries.join("-"),
      label: joinNames(names),
      countries: names,
      orderBy: rule.orderBy,
      deliveryDays: rule.deliveryDays,
    };
  });
}

/** The cutoff rule covering `code` (explicit lists first, then the Europe/world fallbacks). */
export function cutoffForCountry(code: string, zone: Zone) {
  const explicit = CUTOFF_RULES.find((r) => Array.isArray(r.countries) && (r.countries as readonly string[]).includes(code));
  if (explicit) return explicit;
  const fallback = zone === "europe" ? "europe-rest" : "world-rest";
  return CUTOFF_RULES.find((r) => r.countries === fallback)!;
}

/** The headline cutoff shown on the landing page: Germany & the UK. */
export const HEADLINE_CUTOFF = (() => {
  const rule = cutoffForCountry("DE", "europe");
  return { label: "Germany & UK", orderBy: rule.orderBy };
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
