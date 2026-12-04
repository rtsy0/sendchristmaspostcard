import { z } from "zod";
import { CURRENCIES, CUTOFF_RULES, LOCAL_CUTOFF_RULES, LOCAL_ROUTES, PRICES } from "@/core/constants";
import { money } from "@/core/money";
import { CurrencySchema, FormatSchema, MoneySchema } from "@/core/schemas";
import { designSummaries } from "@/designs/registry";
import { CUTOFF_EXPLANATION, cutoffRows } from "@/lib/display";
import { SITE_URL } from "@/lib/site";

export const PricesResultSchema = z.object({ taxIncluded: z.literal(true), prices: z.array(z.object({
  currency: CurrencySchema, europe: MoneySchema, world: MoneySchema,
})) });
const cutoffFields = { orderBy: z.string().date(), deliveryDays: z.array(z.number().int()).length(2).describe("[min, max] business days after the print run.") };
export const CutoffsResultSchema = z.object({
  timeZone: z.literal("Europe/Warsaw"),
  explanation: z.string().describe("Why the dates differ by destination."),
  rows: z.array(z.object({
    label: z.string(), countries: z.array(z.string()).describe("Country names, or one line describing what a \"Rest of\" row covers."),
    provider: z.enum(["printone", "lob", "stannp"]), printedIn: z.string(), ...cutoffFields,
  })).describe("The order-by table exactly as the website, pricing.md and llms.txt show it: one row per destination, each under the supplier that prints it. Start here; `cutoffs` and `local` are the raw rules behind it."),
  cutoffs: z.array(z.object({ countries: z.union([z.array(z.string()), z.enum(["europe-rest", "world-rest"])]), ...cutoffFields }))
    .describe("print.one (Netherlands) rules. Countries listed under `local` are printed locally instead; these rules apply to them only if that route is unavailable."),
  local: z.array(z.object({ provider: z.enum(["lob", "stannp"]), countries: z.array(z.string()), formats: z.array(FormatSchema), ...cutoffFields }))
    .describe("Local print routes in use: US → Lob (printed in the US), GB → Stannp (printed in the UK). These dates replace the print.one rule for those countries."),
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
    timeZone: "Europe/Warsaw" as const, explanation: CUTOFF_EXPLANATION,
    rows: cutoffRows().map(({ label, countries, provider, printedIn, orderBy, deliveryDays }) => ({ label, countries, provider, printedIn, orderBy, deliveryDays })),
    cutoffs: CUTOFF_RULES,
    local: LOCAL_ROUTES.flatMap(({ provider, formats }) => LOCAL_CUTOFF_RULES[provider].map((rule) => ({ ...rule, provider, formats }))),
  };
}
