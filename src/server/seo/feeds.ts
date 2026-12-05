/**
 * Product feeds for Google Merchant Center, one per currency (Microsoft Merchant Center imports them from Google).
 * Google wants the feed price to be what that buyer pays, in their currency, and to match the landing page, so:
 * EUR for Europe except the UK, GBP for the UK, USD for the US — the same split as orderCurrency for one card.
 * Postage is in the price, so every shipping entry is 0.
 * Spec: https://support.google.com/merchants/answer/7052112 (checked 2026-12-05).
 */
import { BLOCKED_COUNTRIES, LANGS, PRICES, PRINT_PROFILES, printProfileFor, type OfferedCurrency } from "@/core/constants";
import { COUNTRY_NAMES, zoneFor } from "@/core/countries";
import { orderCurrency } from "@/core/currency";
import { plannedProvider } from "@/core/cutoffs";
import { DESIGN_FACTS, designGuidePath, type DesignFact } from "@/content/guides/designs";
import { DESCRIPTION, SITE_NAME, publicUrl } from "./site";

export const FEED_CURRENCIES = ["EUR", "GBP", "USD"] as const satisfies readonly OfferedCurrency[];
export type FeedCurrency = (typeof FEED_CURRENCIES)[number];

/** Google's "Arts & Entertainment > Party & Celebration > Gift Giving > Greeting & Note Cards". */
const GREETING_CARDS_CATEGORY = "95";

const blocked = new Set<string>(BLOCKED_COUNTRIES);

/**
 * European countries Merchant Center can target, from Google's supported-countries table
 * (https://support.google.com/merchants/answer/160637, checked 2026-12-05). Others we deliver to are left out:
 * Google can't show listings there, and XK isn't an ISO 3166-1 code.
 */
const MERCHANT_CENTER_EUROPE = new Set([
  "AT", "BE", "CH", "CZ", "DE", "DK", "ES", "FI", "FR", "GR", "HU", "IE", "IT", "NL", "NO", "PL", "PT", "RO", "SE", "SK", "TR", "UA",
]);

/** Countries where a one-card order is charged in `currency`; the euro feed keeps to Europe, like Google's data source. */
function shippingCountries(currency: FeedCurrency) {
  return Object.keys(COUNTRY_NAMES)
    .filter((country) => !blocked.has(country) && orderCurrency([country]) === currency)
    .filter((country) => currency !== "EUR" || (zoneFor(country) === "europe" && MERCHANT_CENTER_EUROPE.has(country)));
}

/** The size the card's printer makes for `country`: A6 at print.one and Stannp, 4 × 6 in at Lob. */
function cardSize(country: string) {
  const [width, height] = PRINT_PROFILES[printProfileFor(plannedProvider(country), "a6", country)].trimMm;
  if (width === 148 && height === 105) return "A6 postcard (148 × 105 mm)";
  return `${Math.round(height / 25.4)} × ${Math.round(width / 25.4)} in postcard (${Math.round(width)} × ${Math.round(height)} mm)`;
}

function escapeXml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function amount(minor: number, currency: FeedCurrency) {
  return `${(minor / 100).toFixed(2)} ${currency}`;
}

/** Google asks custom products to say so first. US English for the dollar feed. */
function title(design: DesignFact, currency: FeedCurrency) {
  return `${currency === "USD" ? "Personalized" : "Personalised"} ${design.name} Christmas postcard, printed with your message`;
}

function description(design: DesignFact, currency: FeedCurrency, home: string) {
  const personalised = currency === "USD" ? "personalized" : "personalised";
  return [
    `A printed Christmas postcard, ${personalised} with your message.`,
    design.description,
    // The layout sentence describes the landscape front, which is the picture in the feed.
    `Available in landscape or portrait; in landscape, ${design.layout[0].toLowerCase()}${design.layout.slice(1)}`,
    `The greeting is printed in English or one of ${LANGS.length - 1} other languages.`,
    `Classic ${cardSize(home)}. Your message and the recipient's address are printed on the back, and the card is posted for you.`,
  ].join(" ");
}

function item(design: DesignFact, currency: FeedCurrency, countries: string[]) {
  const [home] = countries; // every country in one feed shares a zone, so the first one prices them all

  const fields: [string, string][] = [
    ["id", design.id],
    ["title", title(design, currency)],
    ["description", description(design, currency, home)],
    ["link", publicUrl(designGuidePath(design.id))],
    ["image_link", publicUrl(`/designs/${design.id}.png`)],
    ["availability", "in_stock"],
    ["price", amount(PRICES[currency][zoneFor(home)], currency)],
    ["condition", "new"],
    ["brand", SITE_NAME],
    ["identifier_exists", "no"],
    ["google_product_category", GREETING_CARDS_CATEGORY],
    ["product_type", "Greeting cards > Christmas postcards"],
  ];
  const shipping = countries.map((country) =>
    `<g:shipping><g:country>${country}</g:country><g:service>Standard</g:service><g:price>${amount(0, currency)}</g:price></g:shipping>`);
  return `<item>\n${fields.map(([name, value]) => `  <g:${name}>${escapeXml(value)}</g:${name}>`).join("\n")}\n  ${shipping.join("\n  ")}\n</item>`;
}

export function googleFeedXml(currency: FeedCurrency) {
  const countries = shippingCountries(currency);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${escapeXml(SITE_NAME)}</title>
<link>${publicUrl("/")}</link>
<description>${escapeXml(DESCRIPTION)}</description>
${DESIGN_FACTS.map((design) => item(design, currency, countries)).join("\n")}
</channel>
</rss>
`;
}
