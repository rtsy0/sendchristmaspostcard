import { z } from "zod";
import { CURRENCIES, CUTOFF_RULES, LOCAL_CUTOFF_RULES, LOCAL_ROUTES, PRICES } from "@/core/constants";
import { money } from "@/core/money";
import { CurrencySchema, FormatSchema, MoneySchema } from "@/core/schemas";
import { designSummaries } from "@/designs/registry";
import { SITE_URL } from "@/lib/site";

export const PricesResultSchema = z.object({ taxIncluded: z.literal(true), prices: z.array(z.object({
  currency: CurrencySchema, europe: MoneySchema, world: MoneySchema,
})) });
const cutoffFields = { orderBy: z.string().date(), deliveryDays: z.array(z.number().int()).length(2).describe("[min, max] business days after the print run.") };
export const CutoffsResultSchema = z.object({
  timeZone: z.literal("Europe/Warsaw"),
  cutoffs: z.array(z.object({ countries: z.union([z.array(z.string()), z.enum(["europe-rest", "world-rest"])]), ...cutoffFields })),
  local: z.array(z.object({ provider: z.enum(["lob", "stannp"]), countries: z.array(z.string()), formats: z.array(FormatSchema), ...cutoffFields })),
});

export function catalogDesigns() {
  return { designs: designSummaries(SITE_URL) };
}

export function catalogPrices() {
  return { taxIncluded: true as const, prices: CURRENCIES.map((currency) => ({
    currency, europe: money(PRICES[currency].europe, currency), world: money(PRICES[currency].world, currency),
  })) };
}

export function catalogCutoffs() {
  return {
    timeZone: "Europe/Warsaw" as const, cutoffs: CUTOFF_RULES,
    local: LOCAL_ROUTES.flatMap(({ provider, formats }) => LOCAL_CUTOFF_RULES[provider].map((rule) => ({ ...rule, provider, formats }))),
  };
}
