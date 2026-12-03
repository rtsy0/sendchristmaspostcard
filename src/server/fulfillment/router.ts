/**
 * Picks the fulfilment provider per destination: LOCAL_ROUTES (US → Lob, GB → Stannp) when the card
 * format is supported there and that provider is configured for the mode; otherwise print.one.
 */
import { LOCAL_ROUTES, type Format, type Mode, type ProviderName } from "@/core/constants";
import { providerConfigured } from "./config";

export type IsConfigured = (provider: ProviderName, mode: Mode) => boolean;

export function routeFor(
  country: string,
  format: Format,
  mode: Mode,
  isConfigured: IsConfigured = providerConfigured,
): ProviderName {
  const code = country.trim().toUpperCase();
  const route = LOCAL_ROUTES.find((r) => r.countries.includes(code) && r.formats.includes(format));
  if (route && isConfigured(route.provider, mode)) return route.provider;
  return "printone";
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
