import type { Currency, Lang } from "@/core/constants";

export const LOCALIZED_ROUTES = [
  { lang: "fr", slug: "cartes-de-noel", country: "FR", locale: "fr-FR", currency: "EUR" },
  { lang: "de", slug: "weihnachtskarten-verschicken", country: "DE", locale: "de-DE", currency: "EUR" },
  { lang: "nl", slug: "kerstkaarten-versturen", country: "NL", locale: "nl-NL", currency: "EUR" },
  { lang: "pl", slug: "kartki-swiateczne", country: "PL", locale: "pl-PL", currency: "PLN" },
  { lang: "cs", slug: "vanocni-prani-pohlednice", country: "CZ", locale: "cs-CZ", currency: "CZK" },
  { lang: "es", slug: "postales-de-navidad", country: "ES", locale: "es-ES", currency: "EUR" },
  { lang: "pt", slug: "postais-de-natal", country: "PT", locale: "pt-PT", currency: "EUR" },
  { lang: "da", slug: "julekort", country: "DK", locale: "da-DK", currency: "DKK" },
  { lang: "sv", slug: "julkort", country: "SE", locale: "sv-SE", currency: "SEK" },
  { lang: "it", slug: "cartoline-di-natale", country: "IT", locale: "it-IT", currency: "EUR" },
] as const satisfies readonly { lang: Exclude<Lang, "en">; slug: string; country: string; locale: string; currency: Currency }[];

export function localizedPath(lang: Lang) {
  const route = LOCALIZED_ROUTES.find((entry) => entry.lang === lang);
  return route ? `/${lang}/${route.slug}` : "/";
}

export function languageAlternates(): Record<string, string> {
  return { en: "/", "x-default": "/", ...Object.fromEntries(LOCALIZED_ROUTES.map(({ lang }) => [lang, localizedPath(lang)])) };
}

export function languageForPath(path: string): Lang {
  return LOCALIZED_ROUTES.find(({ lang, slug }) => path === `/${lang}/${slug}`)?.lang ?? "en";
}
