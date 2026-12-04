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
import { orderCurrency } from "./currency";
import { cutoffFor, nextPrintRunCovering } from "./cutoffs";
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

/**
 * Builds one line per card from PRICES and the (provider-aware) cutoff rules. Throws `country_not_supported`.
 * The currency comes from the destinations (orderCurrency); a `currency` in the input is ignored.
 */
export function quote(input: QuoteInput, now: Date, opts: QuoteOptions = {}): Quote {
  const currency = orderCurrency(input.countries);
  const providers = new Set<ProviderName>();
  const lines = input.countries.map((raw) => {
    const country = raw.trim().toUpperCase();
    assertShippable(country);
    const zone = zoneFor(country);
    // `provider` stays internal: the public Quote line shape is unchanged.
    const provider = opts.routeFor?.(country) ?? "printone";
    providers.add(provider);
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
    // Suppliers print on different schedules: report the run that covers every card.
    nextPrintRun: nextPrintRunCovering(now, providers).toISOString(),
    notes,
  };
}

/** Fixed planning FX rates: EUR per 1 unit of currency (ECB, 2026-12-03). Only for the margin check, never for charging. */
export const MARGIN_FX_EUR_PER_UNIT: Record<Currency, number> = {
  EUR: 1,
  USD: 0.9236,
  GBP: 1.199,
  PLN: 0.2256,
  CHF: 1.0885,
  CZK: 0.0411,
  DKK: 0.1338,
  SEK: 0.0891,
};

/**
 * Stripe Poland fee assumption per charge. Card rate by where buyers of that currency usually bank
 * (EEA 1.5%, UK 2.5%, international 3.25%), plus 0.5% Stripe Tax, plus 2% conversion when the charge
 * currency is not a settlement currency, plus 1 zł fixed.
 */
export const STRIPE_FEE = {
  cardPercent: { EUR: 0.015, PLN: 0.015, CZK: 0.015, DKK: 0.015, SEK: 0.015, GBP: 0.025, USD: 0.0325, CHF: 0.0325 },
  taxPercent: 0.005,
  fxPercent: 0.02,
  settlementCurrencies: ["PLN", "EUR", "USD"],
  fixedEurCents: 23,
} as const satisfies {
  cardPercent: Record<Currency, number>;
  taxPercent: number;
  fxPercent: number;
  settlementCurrencies: readonly Currency[];
  fixedEurCents: number;
};

export function stripeFeeEurCents(currency: Currency, grossEurCents: number): number {
  const fx = (STRIPE_FEE.settlementCurrencies as readonly Currency[]).includes(currency) ? 0 : STRIPE_FEE.fxPercent;
  return grossEurCents * (STRIPE_FEE.cardPercent[currency] + STRIPE_FEE.taxPercent + fx) + STRIPE_FEE.fixedEurCents;
}

/**
 * VAT assumed inside the price, per zone. Europe: PL 23% (most EU destination rates are at or below it).
 * World: 0%, exports outside the EU/UK under local registration thresholds.
 */
const MARGIN_VAT_RATE: Record<Zone, number> = { europe: VAT_RATE, world: 0 };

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
      const exVat = grossEurCents / (1 + MARGIN_VAT_RATE[zone]);
      const net = exVat - stripeFeeEurCents(currency, grossEurCents) - worstCost[zone];
      return { currency, zone, netEurCents: Math.round(net * 100) / 100 };
    }),
  );
}
