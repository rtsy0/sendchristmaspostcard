/**
 * Shared product constants. Single source of truth for enums, price table,
 * zones and cutoffs. Pure data — no I/O. Owner reviews PRICES / CUTOFFS.
 */

export const BRAND = "Send Christmas Postcard";
export const DEFAULT_SITE_URL = "https://sendchristmaspostcard.com";

export const MODES = ["test", "live"] as const;
export type Mode = (typeof MODES)[number];

export const CURRENCIES = ["EUR", "USD", "GBP", "PLN", "CHF", "CZK", "DKK", "SEK"] as const;
export type Currency = (typeof CURRENCIES)[number];
/**
 * Currencies new orders are charged in; the destinations decide which (orderCurrency in ./currency).
 * The others stay in CURRENCIES only so stored orders still parse.
 */
export const OFFERED_CURRENCIES = ["EUR", "USD", "GBP"] as const satisfies readonly Currency[];
export type OfferedCurrency = (typeof OFFERED_CURRENCIES)[number];

export const FORMATS = ["a6"] as const;
export type Format = (typeof FORMATS)[number];
/**
 * Formats we used to sell and no longer produce (owner decision 2026-12-04: A6 only). Old order rows may still
 * carry one in card.format, so stored cards are typed loosely (StoredCard) and fulfilment refuses them.
 */
export const RETIRED_FORMATS = ["square"] as const;
export type RetiredFormat = (typeof RETIRED_FORMATS)[number];

export const ORIENTATIONS = ["landscape", "portrait"] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

export const FONT_IDS = ["handwritten", "script", "serif", "print"] as const;
export type FontId = (typeof FONT_IDS)[number];

/** Site + greeting languages (ISO 639-1). `en` first. */
export const LANGS = ["en", "fr", "de", "nl", "pl", "cs", "es", "pt", "da", "sv", "it"] as const;
export type Lang = (typeof LANGS)[number];

/** Greeting printed on designs that carry one. Native spelling, verified. */
export const GREETINGS: Record<Lang, { short: string; long: string }> = {
  en: { short: "Merry Christmas", long: "Merry Christmas and a Happy New Year" },
  fr: { short: "Joyeux Noël", long: "Joyeux Noël et bonne année" },
  de: { short: "Frohe Weihnachten", long: "Frohe Weihnachten und ein gutes neues Jahr" },
  nl: { short: "Vrolijk kerstfeest", long: "Fijne feestdagen en een gelukkig nieuwjaar" },
  pl: { short: "Wesołych Świąt", long: "Wesołych Świąt i szczęśliwego Nowego Roku" },
  cs: { short: "Veselé Vánoce", long: "Veselé Vánoce a šťastný nový rok" },
  es: { short: "Feliz Navidad", long: "Feliz Navidad y próspero Año Nuevo" },
  pt: { short: "Feliz Natal", long: "Feliz Natal e um próspero Ano Novo" },
  da: { short: "Glædelig jul", long: "Glædelig jul og godt nytår" },
  sv: { short: "God jul", long: "God jul och gott nytt år" },
  it: { short: "Buon Natale", long: "Buon Natale e felice anno nuovo" },
};

export const PHOTO_FITS = ["frame", "cover", "full"] as const;
export type PhotoFit = (typeof PHOTO_FITS)[number];

/** Limits (enforced in schemas and in layout). */
export const LIMITS = {
  maxRecipients: 25,
  maxMessageChars: 600,
  maxFromChars: 60,
  maxUploadBytes: 15 * 1024 * 1024,
  minUploadPixels: 600, // shortest side; below → warning, not error
  unpaidOrderTtlHours: 72,
  uploadTtlHours: 72,
  piiRetentionDaysAfterFulfilment: 60,
  mppMaxOrderMinor: 10_000, // €100 equivalent cap for autonomous MPP payments
} as const;

/** Zones. `europe` = PostNL "Europe" destinations; everything else `world`. */
export const ZONES = ["europe", "world"] as const;
export type Zone = (typeof ZONES)[number];

export const EUROPE_COUNTRIES = [
  // EU-27
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV",
  "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // EEA/EFTA + UK + rest of geographic Europe
  "IS", "LI", "NO", "CH", "GB", "AD", "MC", "SM", "VA", "AL", "BA", "ME", "MK", "RS", "XK", "MD",
  "UA", "GI", "FO", "GL", "IM", "JE", "GG", "AX", "TR",
] as const;

/** Destinations we never ship to (sanctions / postal suspension). */
export const BLOCKED_COUNTRIES = ["RU", "BY", "KP", "IR", "SY", "CU"] as const;

/**
 * Retail prices per card, VAT-inclusive, in MINOR units, per buyer currency and destination zone.
 * Owner decision (2026-12-04): EUR stays 0.25 under PieterPost (€3.50); local charm price points per
 * market; USD flat at $3.49 because US cards go via Lob (cheapest route). CHF/CZK/DKK/SEK raised so
 * 21–25% destination VAT still leaves ≥ €0.50 per card. PLN cannot go lower (break-even ≈ 12 zł).
 * Costs (print.one A6, excl. VAT): NL 1.59, DE 1.84, Europe 1.89, World 2.09 EUR.
 */
export const PRICES: Record<Currency, Record<Zone, number>> = {
  EUR: { europe: 325, world: 349 },
  USD: { europe: 349, world: 349 },
  GBP: { europe: 299, world: 329 },
  PLN: { europe: 1399, world: 1499 },
  CHF: { europe: 350, world: 390 },
  CZK: { europe: 8900, world: 9900 },
  DKK: { europe: 2900, world: 3200 },
  SEK: { europe: 3900, world: 4500 },
};

/** Assumed fulfilment cost per card in EUR cents excl. VAT (A6 FAST, 1–100 tier). */
export const FULFILMENT_COST_EUR_CENTS: Record<"NL" | "DE" | Zone, number> = {
  NL: 159,
  DE: 184,
  europe: 189,
  world: 209,
};

/** Polish standard VAT rate (owner is czynny VAT). */
export const VAT_RATE = 0.23;

/**
 * Customer-facing Christmas 2026 order-by dates (23:59 Europe/Warsaw) and delivery estimates
 * (business days after the print run). Conservative: one working day before the print-route cutoff.
 */
export const CHRISTMAS_YEAR = 2026;
export const CUTOFF_RULES: Array<{
  countries: readonly string[] | "europe-rest" | "world-rest";
  orderBy: string; // YYYY-MM-DD, local Europe/Warsaw end of day
  deliveryDays: [number, number];
}> = [
  { countries: ["NL"], orderBy: "2026-12-20", deliveryDays: [1, 2] },
  { countries: ["BE", "LU", "DE", "GB", "IE"], orderBy: "2026-12-16", deliveryDays: [2, 4] },
  { countries: ["CH", "AT"], orderBy: "2026-12-15", deliveryDays: [2, 4] },
  { countries: "europe-rest", orderBy: "2026-12-15", deliveryDays: [3, 6] },
  { countries: "world-rest", orderBy: "2026-12-08", deliveryDays: [5, 14] },
];


/**
 * Print geometry at 300 dpi including 3 mm bleed on each side.
 * VERIFY against print.one docs (Task: fulfilment) — change only here.
 */
export const PRINT_SPECS: Record<Format, { trimMm: [number, number]; bleedMm: number; dpi: number }> = {
  a6: { trimMm: [148, 105], bleedMm: 3, dpi: 300 },
};

export function printPixelSize(format: Format, orientation: Orientation): { width: number; height: number } {
  const s = PRINT_SPECS[format];
  const [w, h] = s.trimMm.map((mm) => Math.round(((mm + 2 * s.bleedMm) / 25.4) * s.dpi)) as [number, number];
  return orientation === "landscape" ? { width: w, height: h } : { width: h, height: w };
}

/** Order + recipient lifecycle. */
export const ORDER_STATUSES = [
  "awaiting_payment",
  "paid",
  "held_for_review",
  "submitted",
  "printed",
  "mailed",
  "cancelled",
  "refunded",
  "failed",
  "expired",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const RECIPIENT_STATUSES = [
  "pending",
  "submitted",
  "printed",
  "mailed",
  "rejected",
  "cancelled",
  "failed",
] as const;
export type RecipientStatus = (typeof RECIPIENT_STATUSES)[number];

/* ------------------------------------------------------------------------------------------------
 * Multi-provider routing (owner decision 2026-12-03 23:00 UTC): US → Lob, GB → Stannp, rest → print.one.
 * A route is used only when that provider is configured for the mode; otherwise print.one handles it.
 * ---------------------------------------------------------------------------------------------- */

export const PROVIDERS = ["printone", "lob", "stannp"] as const;
export type ProviderName = (typeof PROVIDERS)[number];

/** Local routes, per format. */
export const LOCAL_ROUTES: Array<{ countries: readonly string[]; provider: Exclude<ProviderName, "printone">; formats: readonly Format[] }> = [
  { countries: ["US"], provider: "lob", formats: ["a6"] },
  { countries: ["GB"], provider: "stannp", formats: ["a6"] },
];

/**
 * Cutoffs on the local routes, with at least a working-day buffer before the carrier's last posting date.
 * Christmas 2026 (checked 2026-12-04):
 * - US, Lob, USPS First-Class: Lob's daily run closes 10:00 PT, with no production on 24, 25 or 31 Dec.
 *   Lob quotes 5-7 business days for First-Class postcards. USPS's last recommended First-Class
 *   date is Thu 17 Dec. An order by Fri 11 Dec (23:59 Warsaw = 14:59 PT) goes into Monday 14 Dec's
 *   run and is mailed before the 17th.
 * - GB, Stannp, Standard Class: Stannp prints and posts the next working day. It sets its Christmas
 *   booking deadline one day before Royal Mail's 2nd Class last posting date, which is Fri 18 Dec in 2026.
 *   An order by Wed 16 Dec is printed and posted Thu 17 Dec.
 *   (With STANNP_FIRST_CLASS, 1st Class would allow until 21 Dec; the date stays conservative.)
 */
export const LOCAL_CUTOFF_RULES: Record<Exclude<ProviderName, "printone">, Array<{ countries: readonly string[]; orderBy: string; deliveryDays: [number, number] }>> = {
  lob: [{ countries: ["US"], orderBy: "2026-12-11", deliveryDays: [5, 7] }],
  stannp: [{ countries: ["GB"], orderBy: "2026-12-16", deliveryDays: [3, 5] }],
};

/**
 * When each supplier prints. An order received before `time` (local, in `timeZone`) on a working day
 * goes into that day's run. With `leadDays: 1`, it goes into the next working day's run instead.
 * Weekends and the listed local holidays (YYYY-MM-DD) have no run.
 * - print.one: 06:00 Europe/Amsterdam every working day; posts with PostNL the same day.
 *   Holidays are Dutch public holidays.
 * - Lob: the daily cut-off is 10:00 PT. Lob's 2026 no-production days include 24, 25 and 31 Dec.
 *   1 Jan 2027 is assumed, since Lob also closes on New Year's Day.
 * - Stannp: prints and posts the next working day. Stannp states no time, so 09:00 UK is nominal.
 *   Holidays are England bank holidays (Boxing Day 2026 is observed on Mon 28 Dec).
 */
export const PRINT_SCHEDULES: Record<ProviderName, { timeZone: string; time: string; leadDays: 0 | 1; holidays: readonly string[] }> = {
  printone: { timeZone: "Europe/Amsterdam", time: "06:00", leadDays: 0, holidays: ["2026-12-25", "2026-12-26", "2027-01-01"] },
  lob: { timeZone: "America/Los_Angeles", time: "10:00", leadDays: 0, holidays: ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"] },
  stannp: { timeZone: "Europe/London", time: "09:00", leadDays: 1, holidays: ["2026-12-25", "2026-12-28", "2027-01-01"] },
};

/**
 * Print profiles = exact artwork geometry per provider product. Customer-facing format stays a6.
 * `front` names the profile whose front artwork a variant reuses: the *_de profiles differ only in the
 * back's clear zone (print.one prints a wider Deutsche Post address panel on cards to Germany).
 */
export const PRINT_PROFILES = {
  printone_a6: { provider: "printone", trimMm: [148, 105], bleedMm: 3, dpi: 300 },
  printone_a6_de: { provider: "printone", trimMm: [148, 105], bleedMm: 3, dpi: 300, front: "printone_a6" },
  lob_4x6: { provider: "lob", trimMm: [152.4, 101.6], bleedMm: 3.175, dpi: 300 }, // 4x6 in + 0.125 in bleed
  stannp_a6: { provider: "stannp", trimMm: [148, 105], bleedMm: 3, dpi: 300 },
} as const satisfies Record<string, { provider: ProviderName; trimMm: readonly [number, number]; bleedMm: number; dpi: number; front?: string }>;
export type PrintProfile = keyof typeof PRINT_PROFILES;
export const LOB_ARTWORK_MAX_BYTES = 5_000_000;

/** Countries whose print.one overlay needs its own back geometry. */
const PRINTONE_DESTINATION_PROFILES: Partial<Record<string, Record<Format, PrintProfile>>> = {
  DE: { a6: "printone_a6_de" },
};

/** Geometry for a provider product. print.one picks its address overlay by destination, so pass the recipient country. */
export function printProfileFor(provider: ProviderName, format: Format, country?: string): PrintProfile {
  if (provider === "lob") return "lob_4x6";
  if (provider === "stannp") return "stannp_a6";
  const byDestination = country ? PRINTONE_DESTINATION_PROFILES[country.trim().toUpperCase()] : undefined;
  if (byDestination) return byDestination[format];
  return "printone_a6";
}

/** The profile whose front artwork `profile` shares (fronts are identical across destination variants). */
export function frontProfileOf(profile: PrintProfile): PrintProfile {
  const s = PRINT_PROFILES[profile];
  return "front" in s ? s.front : profile;
}

export function profilePixelSize(profile: PrintProfile, orientation: Orientation): { width: number; height: number } {
  const s = PRINT_PROFILES[profile];
  const [w, h] = s.trimMm.map((mm) => Math.round(((mm + 2 * s.bleedMm) / 25.4) * s.dpi)) as [number, number];
  return orientation === "landscape" ? { width: w, height: h } : { width: h, height: w };
}

/** Assumed local-route costs in EUR cents (excl. VAT) for margin checks. VERIFY on signup. */
export const LOCAL_FULFILMENT_COST_EUR_CENTS: Record<Exclude<ProviderName, "printone">, number> = {
  lob: 95, // 4x6 First-Class, including postage and FX headroom
  stannp: 140, // A6 Standard Class, including postage and FX headroom
};
