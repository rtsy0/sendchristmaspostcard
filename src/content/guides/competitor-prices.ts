/**
 * Other services' prices for one printed card with postage, read on each company's own page on 2026-12-04
 * (docs/gtm/research/competitors.json has every quote). Only rows marked publishable there are here.
 *
 * Rules for using these on public pages:
 * - Compare postcards with postcards; folded cards are listed apart and labelled.
 * - Keep the rows where another service charges less than we do. Never call us "cheapest".
 * - Never convert currencies: a row in another currency is shown, not compared.
 * - Print the check date. Re-check every row before changing GUIDES_UPDATED.
 */
import type { GuideSource } from "./types";

/** Where the card goes: an address in Europe (outside the UK), in the UK, in the US, or anywhere else. */
export type Market = "europe" | "uk" | "us" | "world";

export type CompetitorOffer = {
  service: string;
  market: Market;
  product: "postcard" | "folded card";
  /** Minor units, postage included. */
  amount: number;
  currency: "EUR" | "GBP" | "USD";
  /** "about" when the figure is our division (memberships); "from" when the service says "from". */
  qualifier?: "about" | "from";
  /** What you get and on what terms, in a few words. */
  terms: string;
  /** Our arithmetic, when the total isn't printed on the service's page. */
  sum?: string;
  source: GuideSource;
};

const checked = "2026-12-04";

const touchnoteEU = { label: "Touchnote: personalised postcard (EU store)", url: "https://touchnote.com/eu/personalised-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/", checked };
const touchnoteUK = { label: "Touchnote: personalised postcard (UK store)", url: "https://touchnote.com/uk/personalised-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/", checked };
const touchnoteUS = { label: "Touchnote: personalized postcard (US store)", url: "https://touchnote.com/us/personalized-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/", checked };
const touchnoteMembership = { label: "Touchnote: how much is a membership?", url: "https://touchnote-support.freshdesk.com/support/solutions/articles/103000353205-how-much-is-a-touchnote-membership-", checked };
const myPostcardHelp = { label: "MyPostcard: prices including shipping", url: "https://support.mypostcard.com/en/support/solutions/articles/75000054648-how-much-do-your-products-cost-including-shipping-", checked };
const myPostcardUS = { label: "MyPostcard: prices (USD store)", url: "https://www.mypostcard.com/en/prices", checked };
const myPostcardWorld = { label: "MyPostcard: prijzen (same price worldwide)", url: "https://www.mypostcard.com/nl/prijzen", checked };
const moonpigPostcard = { label: "Moonpig: photo upload postcard", url: "https://www.moonpig.com/uk/personalised-cards/p/landscape-personalised-photo-upload-greetings-postcard/pu042c-p/", checked };
const moonpigDelivery = { label: "Moonpig: delivery information", url: "https://www.moonpig.com/uk/delivery-information/", checked };
const moonpigCard = { label: "Moonpig: photo upload card", url: "https://www.moonpig.com/uk/personalised-cards/p/classic-portrait-personalised-photo-upload-card/pu041k/", checked };
const slick = { label: "slickpostcard: home page and prices", url: "https://slickpostcard.com/", checked };

export const COMPETITOR_OFFERS: readonly CompetitorOffer[] = [
  // To an address in Europe, from the euro stores.
  { service: "MyPostcard", market: "europe", product: "postcard", amount: 349, currency: "EUR", terms: "Standard postcard, 105 × 148 mm, VAT included", source: myPostcardHelp },
  { service: "slickpostcard", market: "europe", product: "postcard", amount: 349, currency: "EUR", terms: "A6 postcard, VAT included. With a free account: 5% off from 2 cards, 10% from 5, 15% from 10", source: slick },
  { service: "Touchnote", market: "europe", product: "postcard", amount: 399, currency: "EUR", terms: "Single postcard, 148 × 111 mm", source: touchnoteEU },
  { service: "Touchnote membership", market: "europe", product: "postcard", amount: 300, currency: "EUR", qualifier: "about", terms: "From €71.93 a year, paid up front, for 24 credits; credits expire after a year", sum: "€71.93 ÷ 24 credits", source: touchnoteMembership },
  { service: "postkartemitfoto.de", market: "europe", product: "postcard", amount: 450, currency: "EUR", terms: "A6 postcard, VAT included, EU addresses only", source: { label: "postkartemitfoto.de: home page", url: "https://postkartemitfoto.de/", checked } },

  // To an address in the UK, from the UK stores.
  { service: "Moonpig", market: "uk", product: "postcard", amount: 334, currency: "GBP", terms: "Photo postcard, 145 × 103 mm, Economy delivery (5–7 days); £3.89 with First Class", sum: "£1.99 card + £1.35 Economy delivery", source: moonpigPostcard },
  { service: "Touchnote", market: "uk", product: "postcard", amount: 399, currency: "GBP", terms: "Single postcard, 148 × 111 mm", source: touchnoteUK },
  { service: "Touchnote membership", market: "uk", product: "postcard", amount: 300, currency: "GBP", qualifier: "about", terms: "From £71.93 a year, paid up front, for 24 credits", sum: "£71.93 ÷ 24 credits", source: touchnoteMembership },
  { service: "Moonpig", market: "uk", product: "folded card", amount: 534, currency: "GBP", terms: "Standard folded photo card, Economy delivery", sum: "£3.99 card + £1.35 Economy delivery", source: moonpigCard },
  { service: "Thortful", market: "uk", product: "folded card", amount: 524, currency: "GBP", terms: "A5 folded card, Royal Mail economy", sum: "£3.99 card + £1.25 delivery", source: { label: "Thortful: delivery", url: "https://www.thortful.com/info/help/delivery", checked } },

  // To an address in the US, from the US stores.
  { service: "Postcard.bot", market: "us", product: "postcard", amount: 199, currency: "USD", terms: "Single card, guest checkout", source: { label: "Postcard.bot: pricing", url: "https://postcard.bot/pricing", checked } },
  { service: "Postagram", market: "us", product: "postcard", amount: 200, currency: "USD", terms: "4 × 6 in, ordered in the app", source: { label: "Sincerely (Postagram, Ink Cards): FAQ", url: "https://www.sincerely.com/faqs", checked } },
  { service: "Sendpaper", market: "us", product: "postcard", amount: 299, currency: "USD", terms: "4 × 6 in, US addresses only", source: { label: "Sendpaper: llms.txt", url: "https://sendmypaper.com/llms.txt", checked } },
  { service: "postcards.lol", market: "us", product: "postcard", amount: 299, currency: "USD", qualifier: "from", terms: "4 × 6 in, US addresses only", source: { label: "postcards.lol: home page", url: "https://postcards.lol/", checked } },
  { service: "MyPostcard", market: "us", product: "postcard", amount: 349, currency: "USD", terms: "Postcard, US store", source: myPostcardUS },
  { service: "IRLsend", market: "us", product: "postcard", amount: 399, currency: "USD", terms: "Holiday price to 31 December; $2.99 a card when you send to a list", source: { label: "IRLsend: home page", url: "https://irlsend.com/", checked } },
  { service: "Postcard: Make & Mail Cards (app)", market: "us", product: "postcard", amount: 399, currency: "USD", terms: "App Store listing, free shipping", source: { label: "App Store: Postcard: Make & Mail Cards", url: "https://apps.apple.com/us/app/postcard-make-mail-cards/id1111379132", checked } },
  { service: "Touchnote", market: "us", product: "postcard", amount: 499, currency: "USD", terms: "Single postcard, 6 × 4 in", source: touchnoteUS },
  { service: "Touchnote membership", market: "us", product: "postcard", amount: 375, currency: "USD", qualifier: "about", terms: "From $89.91 a year, paid up front, for 24 credits", sum: "$89.91 ÷ 24 credits", source: touchnoteMembership },
  { service: "Paper Plane Post", market: "us", product: "postcard", amount: 500, currency: "USD", terms: "4 × 6 in", source: { label: "Paper Plane Post: llms.txt", url: "https://paperplanepost.com/llms.txt", checked } },

  // To the rest of the world.
  { service: "MyPostcard", market: "world", product: "postcard", amount: 349, currency: "EUR", terms: "Same price to every country, VAT included", source: myPostcardWorld },
  { service: "slickpostcard", market: "world", product: "postcard", amount: 349, currency: "EUR", terms: "A6 postcard, VAT included; account discounts as above", source: slick },
  { service: "Touchnote", market: "world", product: "postcard", amount: 399, currency: "EUR", terms: "EU store, free worldwide delivery", source: touchnoteEU },
  { service: "Postcard.bot", market: "europe", product: "postcard", amount: 299, currency: "USD", terms: "International price", source: { label: "Postcard.bot: pricing", url: "https://postcard.bot/pricing", checked } },
  { service: "Moonpig", market: "europe", product: "postcard", amount: 428, currency: "GBP", terms: "From the UK store, by airmail", sum: "£1.99 card + £2.29 airmail", source: moonpigDelivery },
  { service: "Moonpig", market: "world", product: "postcard", amount: 428, currency: "GBP", terms: "From the UK store, by airmail", sum: "£1.99 card + £2.29 airmail", source: moonpigDelivery },
  { service: "Postcard.bot", market: "world", product: "postcard", amount: 299, currency: "USD", terms: "International price", source: { label: "Postcard.bot: pricing", url: "https://postcard.bot/pricing", checked } },
  { service: "Postagram", market: "world", product: "postcard", amount: 300, currency: "USD", terms: "From the US, ordered in the app", source: { label: "Sincerely (Postagram, Ink Cards): FAQ", url: "https://www.sincerely.com/faqs", checked } },
];

/** Postcard services that publish an MCP server an AI assistant can order through (each read on its own page). */
export const OTHER_AGENT_SERVICES: readonly { service: string; note: string; source: GuideSource }[] = [
  { service: "PieterPost", note: "MCP, REST and WebMCP", source: { label: "PieterPost: MCP docs", url: "https://pieterpost.com/api/docs/mcp.md", checked } },
  { service: "Postcard.bot", note: "MCP and REST", source: { label: "Postcard.bot: developers", url: "https://postcard.bot/developers", checked } },
  { service: "Paper Plane Post", note: "MCP and an API", source: { label: "Paper Plane Post: llms.txt", url: "https://paperplanepost.com/llms.txt", checked } },
  { service: "Sendpaper", note: "MCP and REST, US addresses only", source: { label: "Sendpaper: llms.txt", url: "https://sendmypaper.com/llms.txt", checked } },
];

/** Extra sources for competitor pages (facts that aren't prices). */
export const RIVAL_FACT_SOURCES = {
  touchnoteCountries: { label: "Touchnote: which countries can I send cards to?", url: "https://touchnote-support.freshdesk.com/support/solutions/articles/103000353038-which-countries-can-i-send-cards-to-", checked },
  touchnoteCredits: { label: "Touchnote: what are membership credits?", url: "https://touchnote-support.freshdesk.com/support/solutions/articles/103000353204-what-are-membership-credits-", checked },
  myPostcardDelivery: { label: "MyPostcard: how long will it take to arrive?", url: "https://support.mypostcard.com/en/support/solutions/articles/75000054632-how-long-will-mypostcard-take-to-arrive-", checked },
  myPostcardApi: { label: "MyPostcard: print API", url: "https://www.mypostcard.com/en/print-api", checked },
  myPostcardPrices: { label: "MyPostcard: Preise und Versand", url: "https://www.mypostcard.com/preise-versand-postkarten-grusskarten-fotobox", checked },
  moonpigDelivery,
} as const;
