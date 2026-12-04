/**
 * Picks the fulfilment provider per destination: LOCAL_ROUTES (US → Lob, GB → Stannp) when the card
 * format is supported there and that provider is configured for the mode; otherwise print.one.
 */
import type { Format, Mode, ProviderName } from "@/core/constants";
import { plannedProvider } from "@/core/cutoffs";
import { providerConfigured } from "./config";

export type IsConfigured = (provider: ProviderName, mode: Mode) => boolean;

export function routeFor(
  country: string,
  format: Format,
  mode: Mode,
  isConfigured: IsConfigured = providerConfigured,
): ProviderName {
  const planned = plannedProvider(country, format);
  return planned !== "printone" && isConfigured(planned, mode) ? planned : "printone";
}

/** One provider per destination, aligned with `countries` (duplicates kept). */
export function routeOrder(
  countries: string[],
  format: Format,
  mode: Mode,
  isConfigured: IsConfigured = providerConfigured,
): ProviderName[] {
  return countries.map((c) => routeFor(c, format, mode, isConfigured));
}
