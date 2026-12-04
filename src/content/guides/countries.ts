/**
 * "Send a Christmas postcard to <country>" pages. One page per destination people actually mail Christmas cards to.
 * Prices, dates and the printing route are computed (facts.ts). Only the country's name, greeting, address format
 * and postal operator are written here.
 */
import { GREETINGS, LANGS, type Lang } from "@/core/constants";
import { zoneFor } from "@/core/countries";
import { englishLanguageName, joinNames } from "@/lib/display";
import { DESIGN_COUNT, destinationFacts, GUIDES_UPDATED, MAX_RECIPIENTS } from "./facts";
import type { Guide } from "./types";

export type CountryPage = {
  code: string;
  slug: string;
  /** As used mid-sentence: "Germany", "the United States". */
  name: string;
  /** For headings and table cells: "Germany", "United States". */
  short: string;
  /** Adjective for "a German address". */
  adjective: string;
  /** The greeting languages our designs print that fit this country (first = the create form's default). */
  langs?: readonly Lang[];
  /** "Merry Christmas" in the local language, when our designs don't print that language. */
  greeting?: string;
  /** The national postal operator that delivers the card; left out where we haven't verified who delivers letters. */
  operator?: string;
  /** How to write an address there, for the form's fields. */
  address: string;
};

export const COUNTRY_PAGES: readonly CountryPage[] = [
  { code: "US", slug: "united-states", name: "the United States", short: "United States", adjective: "US", operator: "USPS", address: "Put the street address on the first line (apartment or unit after it, e.g. Apt 4B), then the city, the two-letter state code and the 5-digit ZIP code. ZIP+4 is fine too." },
  { code: "GB", slug: "united-kingdom", name: "the United Kingdom", short: "United Kingdom", adjective: "UK", operator: "Royal Mail", address: "Write the house number and street, then the post town, and always the full postcode (for example SW1A 1AA). Royal Mail sorts by the postcode, so double-check it." },
  { code: "CA", slug: "canada", name: "Canada", short: "Canada", adjective: "Canadian", operator: "Canada Post", address: "Write the street address, then the city, the two-letter province or territory code and the postal code in the A1A 1A1 format." },
  { code: "AU", slug: "australia", name: "Australia", short: "Australia", adjective: "Australian", operator: "Australia Post", address: "Write the street address, then the suburb or town, the state abbreviation (NSW, VIC, QLD…) and the 4-digit postcode." },
  { code: "NZ", slug: "new-zealand", name: "New Zealand", short: "New Zealand", adjective: "New Zealand", operator: "NZ Post", address: "Write the street address, the suburb, then the town or city and the 4-digit postcode." },
  { code: "IE", slug: "ireland", name: "Ireland", short: "Ireland", adjective: "Irish", greeting: "Nollaig Shona", operator: "An Post", address: "Write the street address and town, the county, and the Eircode (seven characters, e.g. D02 X285). The Eircode identifies the exact address." },
  { code: "DE", slug: "germany", name: "Germany", short: "Germany", adjective: "German", langs: ["de"], operator: "Deutsche Post", address: "The street name comes before the house number (Hauptstraße 12), and the 5-digit postcode (PLZ) goes before the town (10115 Berlin)." },
  { code: "FR", slug: "france", name: "France", short: "France", adjective: "French", langs: ["fr"], operator: "La Poste", address: "The house number comes before the street (12 rue de la Paix), and the 5-digit postcode goes before the town (75002 Paris)." },
  { code: "NL", slug: "netherlands", name: "the Netherlands", short: "Netherlands", adjective: "Dutch", langs: ["nl"], operator: "PostNL", address: "The street comes before the house number (Damstraat 1), and the postcode is four digits and two letters before the town (1012 JS Amsterdam)." },
  { code: "BE", slug: "belgium", name: "Belgium", short: "Belgium", adjective: "Belgian", langs: ["nl", "fr"], operator: "bpost", address: "The street comes before the house number (Rue Neuve 12 or Nieuwstraat 12), and the 4-digit postcode goes before the town (1000 Brussels)." },
  { code: "LU", slug: "luxembourg", name: "Luxembourg", short: "Luxembourg", adjective: "Luxembourg", langs: ["fr", "de"], operator: "POST Luxembourg", address: "Write the house number and street, then the postcode with the L- prefix and four digits before the town (L-1111 Luxembourg)." },
  { code: "AT", slug: "austria", name: "Austria", short: "Austria", adjective: "Austrian", langs: ["de"], operator: "Österreichische Post", address: "The street name comes before the house number, and the 4-digit postcode goes before the town (1010 Wien)." },
  { code: "CH", slug: "switzerland", name: "Switzerland", short: "Switzerland", adjective: "Swiss", langs: ["de", "fr", "it"], operator: "Swiss Post", address: "The street name comes before the house number, and the 4-digit postcode goes before the town (8001 Zürich)." },
  { code: "PL", slug: "poland", name: "Poland", short: "Poland", adjective: "Polish", langs: ["pl"], operator: "Poczta Polska", address: "Write the street (often with \"ul.\") and the house and flat number (ul. Marszałkowska 10/4), then the postcode in the 00-000 format before the town." },
  { code: "CZ", slug: "czech-republic", name: "the Czech Republic", short: "Czech Republic", adjective: "Czech", langs: ["cs"], operator: "Česká pošta", address: "The street name comes before the house number, and the 5-digit postcode, written as 110 00, goes before the town." },
  { code: "ES", slug: "spain", name: "Spain", short: "Spain", adjective: "Spanish", langs: ["es"], operator: "Correos", address: "Write the street, number, floor and door (Calle Mayor 5, 2º B), then the 5-digit postcode before the town and the province." },
  { code: "PT", slug: "portugal", name: "Portugal", short: "Portugal", adjective: "Portuguese", langs: ["pt"], operator: "CTT", address: "Write the street and number, then the postcode in the 0000-000 format before the town." },
  { code: "IT", slug: "italy", name: "Italy", short: "Italy", adjective: "Italian", langs: ["it"], operator: "Poste Italiane", address: "The street comes before the number (Via Roma 10), then the 5-digit postcode (CAP), the town and the two-letter province code (00184 Roma RM)." },
  { code: "SE", slug: "sweden", name: "Sweden", short: "Sweden", adjective: "Swedish", langs: ["sv"], operator: "PostNord", address: "The street name comes before the number, and the 5-digit postcode, written as 123 45, goes before the town." },
  { code: "DK", slug: "denmark", name: "Denmark", short: "Denmark", adjective: "Danish", langs: ["da"], address: "The street name comes before the number, and the 4-digit postcode goes before the town (1050 København K)." },
  { code: "NO", slug: "norway", name: "Norway", short: "Norway", adjective: "Norwegian", greeting: "God jul", operator: "Posten Norge", address: "The street name comes before the number, and the 4-digit postcode goes before the town (0150 Oslo)." },
  { code: "FI", slug: "finland", name: "Finland", short: "Finland", adjective: "Finnish", greeting: "Hyvää joulua", operator: "Posti", address: "The street name comes before the number, and the 5-digit postcode goes before the town (00100 Helsinki)." },
  { code: "IN", slug: "india", name: "India", short: "India", adjective: "Indian", operator: "India Post", address: "Include the house and street, the locality, the city, the state and the 6-digit PIN code. The PIN code matters most for sorting." },
  { code: "PH", slug: "philippines", name: "the Philippines", short: "Philippines", adjective: "Philippine", greeting: "Maligayang Pasko", operator: "PHLPost", address: "Include the house number and street, the barangay, the city or municipality, the province and the 4-digit ZIP code." },
  { code: "MX", slug: "mexico", name: "Mexico", short: "Mexico", adjective: "Mexican", langs: ["es"], operator: "Correos de México", address: "Include the street and number, the colonia (neighbourhood), the 5-digit código postal, the city and the state." },
];

export const countryGuidePath = (slug: string) => `/send-christmas-postcard-to/${slug}`;

function plural(days: [number, number]) {
  return `${days[0]} to ${days[1]} working days`;
}

/** "a US address", "an Austrian address": "an" only before a vowel sound. */
function article(adjective: string) {
  return /^(?:[AEIO]|U(?![KS]))/.test(adjective) ? "an" : "a";
}

const OTHER_LANGUAGES = LANGS.length - 1;
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const otherLanguages = NUMBER_WORDS[OTHER_LANGUAGES] ?? String(OTHER_LANGUAGES);

export function countryGuide(page: CountryPage): Guide {
  const f = destinationFacts(page.code);
  const deliveredBy = page.operator ?? "the local post";
  const included = zoneFor(page.code) === "europe" ? "postage and VAT" : "postage";
  const title = `Send a Christmas postcard to ${page.name}`;
  const local = f.provider !== "printone";
  const route = local
    ? `printed in ${f.printedIn} and mailed with ${f.postedWith}`
    : `printed in ${f.printedIn}, posted with PostNL and delivered by ${deliveredBy}`;
  const currencyLine = f.currency === "EUR"
    ? `${f.price} per card, including printing and ${included}.`
    : `${f.price} per card when every card in the order goes to ${page.name}, including printing and ${included}. In an order that also has cards to other countries, a card to ${page.name} costs ${f.mixedPrice}.`;
  const greetingLine = page.langs
    ? `Our original designs can carry the greeting in ${joinNames([...page.langs.map((lang) => `${englishLanguageName(lang)} (${GREETINGS[lang].short})`), "English"]).replace(" & ", " or ")}. You can also upload your own photo.`
    : page.greeting
      ? `Our designs print the greeting in English or one of ${otherLanguages} European languages; add "${page.greeting}" to your message for a local touch. You can also upload your own photo.`
      : `Our designs print the greeting in English or one of ${otherLanguages} European languages. You can also upload your own photo.`;

  const body = [
    "## At a glance",
    [
      `| | ${page.short} |`,
      "| --- | --- |",
      `| Price per card | ${f.price}, ${included} included |`,
      `| Order by, for Christmas | ${f.orderByLong}, 23:59 CET |`,
      `| Delivery | ${plural(f.deliveryDays)} after printing |`,
      `| How it travels | ${route[0].toUpperCase()}${route.slice(1)} |`,
      `| Recipients per order | Up to ${MAX_RECIPIENTS} |`,
    ].join("\n"),
    `## How to send a Christmas postcard to ${page.name}`,
    [
      `- **Pick the front.** Choose one of ${DESIGN_COUNT} original Christmas designs or upload your own photo. ${greetingLine}`,
      `- **Write your message and add the address.** Add up to ${MAX_RECIPIENTS} recipients in one order and change the message per person.`,
      `- **Preview both sides, then pay.** You see the exact front and back before checkout, then pay on Stripe's checkout page. No account needed.`,
      `- **We print and post it.** Your card is ${route}.`,
    ].join("\n"),
    `## When to order for Christmas ${f.orderByDay.slice(0, 4)}`,
    `Order by **${f.orderByLong}, 23:59 CET** for likely delivery before Christmas. Delivery usually takes ${plural(f.deliveryDays)} after printing. After that date you can still order: the card may arrive after Christmas, in time for New Year. All dates are on the [prices and order-by dates](/pricing) page.`,
    `## Writing ${article(page.adjective)} ${page.adjective} address`,
    page.address,
    "Cards are posted without a return address, so a card with a wrong address can't come back to you.",
  ].join("\n\n");

  const faq: [string, string][] = [
    [`How much does it cost to send a Christmas postcard to ${page.name}?`, currencyLine],
    [`When do I need to order for the card to arrive in ${page.name} before Christmas?`, `By ${f.orderByLong}, 23:59 CET. Delivery usually takes ${plural(f.deliveryDays)} after printing. Later orders are still printed and posted, but may arrive after Christmas.`],
    [`Where is the card printed?`, `${route[0].toUpperCase()}${route.slice(1)}.`],
    [`Can I send cards to several addresses in ${page.name} at once?`, `Yes. One order takes up to ${MAX_RECIPIENTS} recipients, in ${page.name} or anywhere else, and each card can have its own message.`],
    ["Can my AI assistant send it for me?", "Yes. Claude, ChatGPT and other agents can quote, design and prepare the card through our MCP server or REST API; you approve the total and pay on Stripe. See [Send Christmas Postcard for agents](/agents)."],
  ];

  const description = `A real printed Christmas postcard to ${page.name} for ${f.price} with postage. Pick a design or your photo and preview it before you pay. Order by ${f.orderByLong.replace(/^\w+ /, "")}.`;

  return {
    kind: "country",
    path: countryGuidePath(page.slug),
    title,
    crumb: page.short,
    metaTitle: `Send a Christmas Postcard to ${page.name} from ${f.price}`,
    description,
    lead: `A real printed postcard, posted to any address in ${page.name} for ${f.price} with ${included}. Order by ${f.orderByLong} for likely delivery before Christmas.`,
    body,
    faq,
    related: ["/christmas-mailing-deadlines", "/pricing", "/agents"],
    cta: { label: "Start a card", href: page.langs ? `/create?lang=${page.langs[0]}` : "/create" },
    updated: GUIDES_UPDATED,
  };
}

export const COUNTRY_HUB_PATH = "/send-christmas-postcard-to";

/** The hub: every country page in one table, latest order-by date first. */
export function countryHubGuide(): Guide {
  const rows = COUNTRY_PAGES.map((page) => ({ page, f: destinationFacts(page.code) }))
    .sort((a, b) => b.f.orderByDay.localeCompare(a.f.orderByDay) || a.page.short.localeCompare(b.page.short));
  const table = [
    "| Sending to | Price per card | Order by for Christmas | Printed in |",
    "| --- | ---: | --- | --- |",
    ...rows.map(({ page, f }) => `| [${page.short}](${countryGuidePath(page.slug)}) | ${f.price} | ${f.orderByLong} | ${f.printedIn.replace(/^the /, "")} |`),
  ].join("\n");
  return {
    kind: "country",
    path: COUNTRY_HUB_PATH,
    title: "Send a Christmas postcard abroad",
    crumb: "Send abroad",
    metaTitle: "Send a Christmas Postcard Abroad: Prices and Dates by Country",
    description: "Prices with postage and Christmas 2026 order-by dates for printed postcards to the US, UK, Europe, Canada, Australia and more. One card or up to 25 per order.",
    lead: "We print your Christmas postcard and post it to almost any country. Postage is always included, and each country has its own order-by date for delivery before Christmas.",
    body: [
      "## Prices and order-by dates by country",
      table,
      "Order by 23:59 CET on the date shown. Cards to the US are printed in the US and cards to the UK in the UK, so they go out in the local post; everything else is printed in the Netherlands every working morning and posted the same day. Not listed? We post to almost every country: see [all prices and dates](/pricing).",
      "## Why send a printed card instead of an e-card",
      "A postcard is something people keep on the fridge or the mantelpiece. You choose an original design or your own photo, write the message, and we print it on card and post it. You never need a stamp, a post office or the right foreign postage.",
    ].join("\n\n"),
    related: ["/christmas-mailing-deadlines", "/pricing", "/agents"],
    cta: { label: "Start a card", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}
