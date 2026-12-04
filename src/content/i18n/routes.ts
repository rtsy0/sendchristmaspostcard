import type { Lang } from "@/core/constants";

export const LOCALIZED_ROUTES = [
  { lang: "fr", slug: "cartes-de-noel", country: "FR", locale: "fr-FR" },
  { lang: "de", slug: "weihnachtskarten-verschicken", country: "DE", locale: "de-DE" },
  { lang: "nl", slug: "kerstkaarten-versturen", country: "NL", locale: "nl-NL" },
  { lang: "pl", slug: "kartki-swiateczne", country: "PL", locale: "pl-PL" },
  { lang: "cs", slug: "vanocni-prani-pohlednice", country: "CZ", locale: "cs-CZ" },
  { lang: "es", slug: "postales-de-navidad", country: "ES", locale: "es-ES" },
  { lang: "pt", slug: "postais-de-natal", country: "PT", locale: "pt-PT" },
  { lang: "da", slug: "julekort", country: "DK", locale: "da-DK" },
  { lang: "sv", slug: "julkort", country: "SE", locale: "sv-SE" },
  { lang: "it", slug: "cartoline-di-natale", country: "IT", locale: "it-IT" },
] as const satisfies readonly { lang: Exclude<Lang, "en">; slug: string; country: string; locale: string }[];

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
