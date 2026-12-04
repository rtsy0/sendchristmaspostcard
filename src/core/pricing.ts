/** Quotes and the margin sanity check. Prices come only from PRICES. Pure. */
import {
  CURRENCIES,
  FULFILMENT_COST_EUR_CENTS,
  LOCAL_FULFILMENT_COST_EUR_CENTS,
  LOCAL_ROUTES,
  PRICES,
  VAT_RATE,
  ZONES,
  type Currency,
  type ProviderName,
  type Zone,
} from "./constants";
import { assertShippable, zoneFor } from "./countries";
import { cutoffFor, nextPrintRun } from "./cutoffs";
import { money } from "./money";
import type { Quote, QuoteInput } from "./schemas";

export const VAT_NOTE = "Prices include VAT";

export function lateOrderNote(countries: string[]): string {
  return `Cards to ${countries.join(", ")} may arrive after Christmas: perfect as a New Year card.`;
}

export interface QuoteOptions {
  locale?: string;
  /**
   * Which provider fulfils a card to `country` (normalized ISO code). Defaults to print.one.
   * Callers pass e.g. `(c) => routeFor(c, format, mode)` so lines use provider-aware cutoffs.
   */
  routeFor?: (country: string) => ProviderName;
}

/** Builds one line per card from PRICES and the (provider-aware) cutoff rules. Throws `country_not_supported`. */
export function quote(input: QuoteInput, now: Date, opts: QuoteOptions = {}): Quote {
  const currency = input.currency ?? "EUR";
  const lines = input.countries.map((raw) => {
    const country = raw.trim().toUpperCase();
    assertShippable(country);
    const zone = zoneFor(country);
    // `provider` stays internal: the public Quote line shape is unchanged.
    const provider = opts.routeFor?.(country) ?? "printone";
    const { orderBy, deliveryDays } = cutoffFor(country, provider);
    return {
      country,
      zone,
      unitPrice: money(PRICES[currency][zone], currency, opts.locale),
      orderBy: orderBy.toISOString(),
      estimatedDeliveryDays: deliveryDays,
      likelyArrivesBeforeChristmas: now.getTime() <= orderBy.getTime(),
    };
  });

  const total = lines.reduce((sum, l) => sum + l.unitPrice.amount, 0);
  const late = [...new Set(lines.filter((l) => !l.likelyArrivesBeforeChristmas).map((l) => l.country))];
  const notes = [VAT_NOTE];
  if (late.length > 0) notes.push(lateOrderNote(late));

  return {
    lines,
    total: money(total, currency, opts.locale),
    taxIncluded: true,
    nextPrintRun: nextPrintRun(now).toISOString(),
    notes,
  };
}

/** Fixed planning FX rates: EUR per 1 unit of currency. Only for the margin check, never for charging. */
export const MARGIN_FX_EUR_PER_UNIT: Record<Currency, number> = {
  EUR: 1,
  USD: 0.92,
  GBP: 1.17,
  PLN: 0.234,
  CHF: 1.06,
  CZK: 0.0398,
  DKK: 0.134,
  SEK: 0.087,
};

/** Stripe fee assumption: 1.5% + €0.25 per charge. */
export const STRIPE_FEE = { percent: 0.015, fixedEurCents: 25 } as const;

/**
 * Net per single-card order, in EUR cents, after VAT, Stripe fee and fulfilment.
 * Uses the most expensive fulfilment cost that can occur in the zone (worst case), including the
 * local routes in LOCAL_ROUTES (Lob serves US = world-zone prices, Stannp serves GB = europe-zone prices).
 */
export function marginCheck(
  opts: { localCosts?: Record<Exclude<ProviderName, "printone">, number> } = {},
): Array<{ currency: Currency; zone: Zone; netEurCents: number }> {
  const localCosts = opts.localCosts ?? LOCAL_FULFILMENT_COST_EUR_CENTS;
  const worstCost: Record<Zone, number> = {
    europe: Math.max(FULFILMENT_COST_EUR_CENTS.europe, FULFILMENT_COST_EUR_CENTS.NL, FULFILMENT_COST_EUR_CENTS.DE),
    world: FULFILMENT_COST_EUR_CENTS.world,
  };
  for (const route of LOCAL_ROUTES) {
    for (const country of route.countries) {
      const zone = zoneFor(country);
      worstCost[zone] = Math.max(worstCost[zone], localCosts[route.provider]);
    }
  }
  return CURRENCIES.flatMap((currency) =>
    ZONES.map((zone) => {
      const grossEurCents = PRICES[currency][zone] * MARGIN_FX_EUR_PER_UNIT[currency];
      const exVat = grossEurCents / (1 + VAT_RATE);
      const stripeFee = grossEurCents * STRIPE_FEE.percent + STRIPE_FEE.fixedEurCents;
      const net = exVat - stripeFee - worstCost[zone];
      return { currency, zone, netEurCents: Math.round(net * 100) / 100 };
    }),
  );
}
