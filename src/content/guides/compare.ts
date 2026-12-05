/**
 * Price comparison pages: every postcard service side by side, one page per big-name rival, and what a stamp
 * alone costs. Our side is computed from PRICES, so a price change updates every "compared with ours" cell.
 * Their side is the sourced data in competitor-prices.ts and stamp-prices.ts.
 *
 * Neutral by construction: rows where others charge less stay in, currencies are never converted, folded cards
 * are labelled, and nothing says "cheapest", "only" or "first".
 */
import { PRICES } from "@/core/constants";
import { zoneFor } from "@/core/countries";
import { orderCurrency } from "@/core/currency";
import { formatPrice } from "@/lib/display";
import { COMPETITOR_OFFERS, type CompetitorOffer, type Market, OTHER_AGENT_SERVICES, RIVAL_FACT_SOURCES } from "./competitor-prices";
import { DESIGN_COUNT, destinationFacts, GUIDES_UPDATED, MAX_RECIPIENTS } from "./facts";
import { STAMP_ROWS, type StampRow } from "./stamp-prices";
import type { Guide, GuideSource } from "./types";

export const COMPARE_HUB_PATH = "/compare";
export const STAMP_PRICES_PATH = "/postcard-stamp-prices";
export const rivalGuidePath = (slug: string) => `${COMPARE_HUB_PATH}/${slug}`;

const CHECKED = "2026-12-04";
const CHECKED_LONG = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${CHECKED}T12:00:00Z`));

/** A country in each market, to read our price for it the way the checkout does. */
const SAMPLE: Record<Market, string> = { europe: "DE", uk: "GB", us: "US", world: "AU" };
const MARKET_TO: Record<Market, string> = { europe: "to Europe", uk: "to the UK", us: "to the US", world: "to the rest of the world" };
const CURRENCY_NAME = { EUR: "euros", GBP: "pounds", USD: "US dollars" } as const;
const ROUTE_SHORT: Record<Market, string> = { europe: "Europe", uk: "the UK", us: "the US", world: "elsewhere" };
const MARKETS: readonly Market[] = ["europe", "uk", "us", "world"];

export function ourOffer(market: Market): { amount: number; currency: "EUR" | "GBP" | "USD"; price: string } {
  const country = SAMPLE[market];
  const currency = orderCurrency([country]) as "EUR" | "GBP" | "USD";
  const amount = PRICES[currency][zoneFor(country)];
  return { amount, currency, price: formatPrice(amount, currency) };
}

const money = (amount: number, currency: string) => formatPrice(amount, currency as "EUR");
const offerPrice = (offer: CompetitorOffer) => `${offer.qualifier ? `${offer.qualifier} ` : ""}${money(offer.amount, offer.currency)}`;

function and(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "€0.24 more", "**€0.25 less**", "same", or "in US dollars, not compared". */
export function versusOurs(offer: CompetitorOffer): string {
  const ours = ourOffer(offer.market);
  if (offer.currency !== ours.currency) return `in ${CURRENCY_NAME[offer.currency]}, not compared`;
  const diff = offer.amount - ours.amount;
  const about = offer.qualifier === "about" ? "about " : "";
  if (diff === 0 || (about && Math.abs(diff) <= 5)) return about ? "about the same" : "same as ours";
  return diff > 0 ? `${about}${money(diff, ours.currency)} more` : `**${about}${money(-diff, ours.currency)} less**`;
}

const postcards = (market: Market) => COMPETITOR_OFFERS.filter((offer) => offer.market === market && offer.product === "postcard");

/** Services whose postcard (single or membership) costs less than ours on this route, in our currency. */
export function cheaperThanUs(market: Market): string[] {
  const ours = ourOffer(market);
  return postcards(market).filter((o) => o.currency === ours.currency && o.amount < ours.amount && !versusOurs(o).startsWith("about the same")).map((o) => o.service);
}

function dearerThanUs(market: Market): string[] {
  const ours = ourOffer(market);
  return postcards(market).filter((o) => o.currency === ours.currency && o.amount > ours.amount && !o.qualifier).map((o) => o.service);
}

function uniqueSources(sources: readonly GuideSource[]): GuideSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => (seen.has(source.url) ? false : (seen.add(source.url), true)));
}

const OUR_TERMS: Record<Market, () => string> = {
  europe: () => "A6 postcard (148 × 105 mm), VAT included, no account",
  uk: () => { const f = destinationFacts("GB"); return `A6 postcard, printed in ${f.printedIn} and posted with ${f.postedWith}, when every card goes to the UK`; },
  us: () => { const f = destinationFacts("US"); return `4 × 6 in postcard, printed in ${f.printedIn} and posted by ${f.postedWith}, when every card goes to the US`; },
  world: () => "A6 postcard, VAT included, no account",
};

function marketTable(market: Market): string {
  const ours = ourOffer(market);
  type Row = { name: string; price: string; terms: string; versus: string; amount: number; same: boolean };
  const rows: Row[] = [
    { name: "**Send Christmas Postcard**", price: `**${ours.price}**`, terms: OUR_TERMS[market](), versus: "", amount: ours.amount, same: true },
    ...postcards(market).map((offer) => ({
      name: offer.service,
      price: offerPrice(offer),
      terms: offer.sum ? `${offer.terms}. Our sum: ${offer.sum}` : offer.terms,
      versus: versusOurs(offer),
      amount: offer.amount,
      same: offer.currency === ours.currency,
    })),
  ].sort((a, b) => Number(b.same) - Number(a.same) || a.amount - b.amount);
  return [
    `| Service | One postcard, postage included | What you get | Compared with our ${ours.price} |`,
    "| --- | ---: | --- | --- |",
    ...rows.map((row) => `| ${row.name} | ${row.price} | ${row.terms} | ${row.versus} |`),
  ].join("\n");
}

function cheaperLine(market: Market): string {
  const cheaper = cheaperThanUs(market);
  const ours = ourOffer(market);
  const others = postcards(market).filter((o) => o.currency !== ours.currency).map((o) => o.service);
  const lead = cheaper.length
    ? `In this table, cheaper than us: ${and(cheaper)}.`
    : `None of the prices in ${CURRENCY_NAME[ours.currency]} in this table is below ours.`;
  return others.length ? `${lead} Prices in other currencies (${and([...new Set(others)])}) aren't compared.` : lead;
}

const MARKET_HEADINGS: Record<Market, string> = {
  europe: "To an address in Europe",
  uk: "To an address in the UK",
  us: "To an address in the US",
  world: "To the rest of the world",
};

const AGENT_LINE = "Yes. Claude, ChatGPT and other assistants can quote, design and prepare the card through our MCP server or REST API; you see both sides and pay on Stripe before anything is printed. See [Send Christmas Postcard for agents](/agents).";

/** The hub: every service, route by route. */
export function compareHubGuide(): Guide {
  const eu = ourOffer("europe").price;
  const uk = ourOffer("uk").price;
  const us = ourOffer("us").price;
  const folded = COMPETITOR_OFFERS.filter((offer) => offer.product === "folded card");
  const gb = stampRow("GB");
  const be = stampRow("BE");

  const body = [
    "## How we compared",
    [
      `- One postcard to one address, with postage, at the list price on each service's own page, read on ${CHECKED_LONG}.`,
      "- Prices stay in the currency the service charges. We don't convert them, so a row in another currency isn't compared.",
      "- Memberships, credits and volume discounts are listed separately, because they can bring a card below our price.",
      "- Services whose own pages gave conflicting prices are left out until we can confirm them. Some of them charge less than we do.",
      "- Folded cards are a different product, so they have their own table.",
      "- Our prices come from the same price table our checkout uses.",
    ].join("\n"),
    ...MARKETS.flatMap((market) => [`## ${MARKET_HEADINGS[market]}`, marketTable(market), cheaperLine(market)]),
    "## Folded cards",
    "A folded card is a different product from a postcard: it usually comes in an envelope and costs more to post. To a UK address:",
    [
      "| Service | One folded card, postage included | What you get |",
      "| --- | ---: | --- |",
      ...folded.map((offer) => `| ${offer.service} | ${offerPrice(offer)} | ${offer.terms}. Our sum: ${offer.sum} |`),
    ].join("\n"),
    "We only print postcards.",
    "## Ordering with an AI assistant",
    `Several postcard services publish an MCP server that AI assistants can order through, us included. Others we found: ${and(OTHER_AGENT_SERVICES.map((s) => `${s.service} (${s.note})`))}. With us, the assistant designs and quotes the card, and you see both sides and pay on Stripe before anything is printed. See [Send Christmas Postcard for agents](/agents).`,
    "## Posting a card yourself",
    `Posting a card yourself isn't free either: ${gb.operator} charges ${money(gb.toEurope, gb.currency)} for the stamp to send a postcard from the UK to Europe, and ${be.operator} ${money(be.toEurope, be.currency)} from Belgium, before you buy the card. Every operator's price is on [postcard stamp prices](${STAMP_PRICES_PATH}).`,
  ].join("\n\n");

  const faq: [string, string][] = [
    ["Which postcard service is cheapest?", `It depends on where the card goes and how many you send, and no table covers every service. Among the ones here: to European addresses our ${eu} is below the single-card prices of ${and(dearerThanUs("europe"))}, but ${and(cheaperThanUs("europe").map((name) => (name.endsWith("membership") ? `a ${name}` : name)))} can come out lower. To UK addresses our ${uk} is below ${and(dearerThanUs("uk"))}. To US addresses, ${and(cheaperThanUs("us"))} list lower prices than our ${us}. For cards abroad, ${and(postcards("world").filter((o) => o.currency === "USD").map((o) => `${o.service} charges ${offerPrice(o)}`))} in US dollars, which we don't convert.`],
    ["Is VAT included in these prices?", "Ours include VAT. MyPostcard, slickpostcard and postkartemitfoto.de say theirs do; the other pages we read don't say."],
    ["Why is a Moonpig postcard shown as £3.34?", "Moonpig lists the postcard at £1.99 and adds delivery at checkout: £1.35 Economy or £1.90 First Class to a UK address. We add the Economy price so every row includes postage."],
    ["How up to date are these prices?", `We read every price on the service's own page on ${CHECKED_LONG} and link to it below. Prices change often in December, so check the linked page before you order.`],
    ["Do I need an account or a subscription with you?", `No. You pay per card on Stripe's checkout, for up to ${MAX_RECIPIENTS} recipients in one order. There's no account, membership or credit pack.`],
  ];

  return {
    kind: "compare",
    path: COMPARE_HUB_PATH,
    title: "Postcard app prices compared",
    crumb: "Compare prices",
    metaTitle: "Postcard App Prices Compared 2026: Touchnote, MyPostcard, Moonpig",
    description: `One printed postcard with postage at Touchnote, MyPostcard, Moonpig, slickpostcard and others, to Europe, the UK and the US. Checked ${CHECKED_LONG}.`,
    lead: `One printed postcard with postage and VAT costs ${eu} with us to an address in Europe, ${uk} to the UK and ${us} to the US. Here is what other services charged on ${CHECKED_LONG}, including the ones that charge less.`,
    body,
    faq,
    sources: uniqueSources([...COMPETITOR_OFFERS.map((o) => o.source), ...OTHER_AGENT_SERVICES.map((s) => s.source), gb.sources[gb.sources.length - 1], be.sources[0]]),
    related: [...RIVALS.map((rival) => rivalGuidePath(rival.slug)), STAMP_PRICES_PATH, "/pricing", "/christmas-mailing-deadlines"],
    cta: { label: "Start a card", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}

// --- One page per big-name rival -------------------------------------------------------------------------------

export type Rival = {
  slug: string;
  name: string;
  /** Offer `service` names that belong to this rival. */
  services: readonly string[];
  /** One neutral sentence: what they are. */
  about: string;
  /** [what, theirs, ours] */
  facts: () => readonly (readonly [string, string, string])[];
  suitsThem: () => readonly string[];
  suitsUs: () => readonly string[];
  extraSources: readonly GuideSource[];
};

const ofRival = (rival: Rival, market: Market) => postcards(market).filter((offer) => rival.services.includes(offer.service));
const single = (rival: Rival, market: Market) => ofRival(rival, market).find((offer) => !offer.qualifier);
const membership = (rival: Rival, market: Market) => ofRival(rival, market).find((offer) => offer.qualifier === "about");

const SIZE_OURS = "A6, 148 × 105 mm (4 × 6 in, 152 × 102 mm, for cards to the US)";
const AGENT_US = "Your AI assistant can prepare the cards through our MCP server or REST API; you check both sides and pay before anything is printed.";
const RECIPIENTS_US = () => `One order takes up to ${MAX_RECIPIENTS} recipients, each with its own message, and no account.`;

export const RIVALS: readonly Rival[] = [
  {
    slug: "touchnote",
    name: "Touchnote",
    services: ["Touchnote", "Touchnote membership"],
    about: "Touchnote prints and posts personalised postcards and greeting cards ordered on its website or in its iOS and Android apps, with printing partners in the UK, the US, Europe and Australia.",
    facts: () => [
      ["Card size", "148 × 111 mm (6 × 4 in in the US)", SIZE_OURS],
      ["Folded greeting cards", "Yes, from €5.98, £5.98 or $6.90", "No, postcards only"],
      ["Membership", "24 credits a year for €71.93 or £71.93 ($89.91), or monthly plans", "None: you pay per card"],
      ["Where you order", "Website, iOS and Android apps", "Website, or through an AI assistant (MCP server, REST API)"],
      ["Your own photo", "Yes", `Yes, or one of ${DESIGN_COUNT} original Christmas designs`],
    ],
    suitsThem: () => {
      const rival = RIVALS[0];
      return [
        `You send cards all year: the annual membership works out at ${and(MARKETS.flatMap((m) => { const o = membership(rival, m); return o ? [`${offerPrice(o)} a card ${MARKET_TO[m]}`] : []; }))}.`,
        "You want a folded greeting card rather than a postcard.",
        "You'd rather order in a phone app.",
        "You want a slightly larger card (148 × 111 mm against our 148 × 105 mm).",
      ];
    },
    suitsUs: () => [
      `You're sending a few Christmas cards and don't want a membership: ${ourOffer("europe").price} to Europe, ${ourOffer("uk").price} to the UK and ${ourOffer("us").price} to the US, per card.`,
      AGENT_US,
      RECIPIENTS_US(),
    ],
    extraSources: [RIVAL_FACT_SOURCES.touchnoteCountries, RIVAL_FACT_SOURCES.touchnoteCredits],
  },
  {
    slug: "mypostcard",
    name: "MyPostcard",
    services: ["MyPostcard"],
    about: "MyPostcard prints and posts postcards and greeting cards ordered online, from print sites in Berlin and New York, at one postcard price to every country.",
    facts: () => [
      ["Card size", "105 × 148 mm", SIZE_OURS],
      ["Other formats", "Premium, XL and XXL postcards, and folded cards with an envelope from €4.29", "Postcards only"],
      ["Price by destination", "€3.49 to every country ($3.49 on the US store)", `${ourOffer("europe").price} to Europe, ${ourOffer("world").price} elsewhere; ${ourOffer("uk").price} and ${ourOffer("us").price} when every card goes to the UK or the US`],
      ["For developers", "A print API for businesses, on request", "An MCP server and REST API that AI assistants use directly"],
      ["Your own photo", "Yes", `Yes, or one of ${DESIGN_COUNT} original Christmas designs`],
    ],
    suitsThem: () => [
      "You want a premium, XL or folded card.",
      (() => {
        const theirs = single(RIVALS[1], "world");
        const ours = ourOffer("world");
        if (!theirs || theirs.currency !== ours.currency) return "You want one price to every country.";
        const relation = theirs.amount === ours.amount ? "the same as" : theirs.amount < ours.amount ? "less than" : "a little more than";
        return `You want one price to every country: MyPostcard's ${offerPrice(theirs)} is ${relation} our ${ours.price} to the rest of the world.`;
      })(),
      "You need a print API for a business.",
    ],
    suitsUs: () => [
      `Cards to European addresses: ${ourOffer("europe").price} with us against MyPostcard's €3.49.`,
      `Cards to UK addresses: ${ourOffer("uk").price}, printed in the UK.`,
      AGENT_US,
    ],
    extraSources: [RIVAL_FACT_SOURCES.myPostcardDelivery, RIVAL_FACT_SOURCES.myPostcardPrices, RIVAL_FACT_SOURCES.myPostcardApi],
  },
  {
    slug: "moonpig",
    name: "Moonpig",
    services: ["Moonpig"],
    about: "Moonpig sells personalised cards from separate UK, Irish, US and Australian stores. Its photo postcard costs £1.99 on the UK store, and delivery is added at checkout.",
    facts: () => [
      ["Postcard size", "145 × 103 mm", SIZE_OURS],
      ["Delivery to a UK address", "Added: £1.35 Economy (5–7 days) or £1.90 First Class", `Included in ${ourOffer("uk").price}`],
      ["Posting abroad from the UK", "Added: £2.29 airmail (£4.28 in total)", `Included: ${ourOffer("europe").price} to Europe, ${ourOffer("world").price} elsewhere, paid in euros`],
      ["Folded cards", "Yes, standard card £3.99 plus delivery", "No, postcards only"],
      ["Your own photo", "Yes", `Yes, or one of ${DESIGN_COUNT} original Christmas designs`],
    ],
    suitsThem: () => [
      "You want a folded card rather than a postcard.",
      "You want First Class delivery inside the UK (£3.89 for the postcard).",
      "You're already ordering other cards from Moonpig.",
    ],
    suitsUs: () => [
      `One postcard to a UK address for ${ourOffer("uk").price}, delivery included (Moonpig: £3.34 with Economy delivery).`,
      "Cards abroad from the UK with postage in one price.",
      AGENT_US,
    ],
    extraSources: [RIVAL_FACT_SOURCES.moonpigDelivery],
  },
];

/** "€3.25 against €3.99 to Europe, …" for the routes where both sides charge in the same currency. */
function priceAnswer(rival: Rival): string {
  const ourLower: string[] = [];
  const same: string[] = [];
  const theirLower: string[] = [];
  for (const market of MARKETS) {
    const theirs = single(rival, market);
    const ours = ourOffer(market);
    if (!theirs || theirs.currency !== ours.currency) continue;
    if (ours.amount < theirs.amount) ourLower.push(`${ours.price} against ${offerPrice(theirs)} ${MARKET_TO[market]}`);
    else if (ours.amount === theirs.amount) same.push(`${ours.price} ${MARKET_TO[market]}`);
    else theirLower.push(`${offerPrice(theirs)} against our ${ours.price} ${MARKET_TO[market]}`);
  }
  const member = MARKETS.flatMap((m) => { const o = membership(rival, m); return o && versusOurs(o).startsWith("**") ? [`${offerPrice(o)} a card ${MARKET_TO[m]}`] : []; });
  return [
    ourLower.length ? `For one postcard, yes: ${and(ourLower)}.` : "",
    same.length ? `It costs the same: ${and(same)}.` : "",
    theirLower.length ? `${rival.name} charges less ${theirLower.length > 1 ? "on these routes" : "here"}: ${and(theirLower)}.` : "",
    member.length ? `${rival.name}'s annual membership works out lower, at ${and(member)}, paid a year up front.` : "",
    `Prices read on ${CHECKED_LONG}.`,
  ].filter(Boolean).join(" ");
}

export function rivalGuide(rival: Rival): Guide {
  const routes = MARKETS.filter((m) => single(rival, m));
  const singles = routes.map((m) => `${offerPrice(single(rival, m)!)} ${MARKET_TO[m]}`);
  const oursOnRoutes = routes.map((m) => ourOffer(m).price);
  const priceRows = MARKETS.flatMap((market) => {
    const offers = ofRival(rival, market);
    if (!offers.length) return [];
    const theirs = offers.map((o) => (o.qualifier === "about" ? `${offerPrice(o)} with the membership` : offerPrice(o))).join("; ");
    return [`| One postcard ${MARKET_TO[market]} | ${theirs} | ${ourOffer(market).price} |`];
  });

  const body = [
    `## ${rival.name} and Send Christmas Postcard side by side`,
    rival.about,
    [
      `| | ${rival.name} | Send Christmas Postcard |`,
      "| --- | --- | --- |",
      ...priceRows,
      ...rival.facts().map(([what, theirs, ours]) => `| ${what} | ${theirs} | ${ours} |`),
    ].join("\n"),
    `Prices include postage and were read on both sites on ${CHECKED_LONG}. Currencies aren't converted. Subscriptions, credits or volume discounts, where a service offers them, can bring the price per card lower. Every service we checked is on [postcard app prices compared](${COMPARE_HUB_PATH}).`,
    `## When ${rival.name} may suit you better`,
    rival.suitsThem().map((line) => `- ${line}`).join("\n"),
    "## When we may suit you better",
    rival.suitsUs().map((line) => `- ${line}`).join("\n"),
  ].join("\n\n");

  const faq: [string, string][] = [
    [`Is Send Christmas Postcard cheaper than ${rival.name}?`, priceAnswer(rival)],
    ["Can my AI assistant order the card for me?", AGENT_LINE],
    ["When do I need to order for Christmas?", "Order-by dates depend on the country: see [Christmas mailing deadlines](/christmas-mailing-deadlines) for every destination."],
  ];

  return {
    kind: "compare",
    path: rivalGuidePath(rival.slug),
    title: `${rival.name} vs Send Christmas Postcard: prices compared`,
    crumb: rival.name,
    metaTitle: `${rival.name} vs Send Christmas Postcard: Postcard Prices 2026`,
    description: `${rival.name} or Send Christmas Postcard? One postcard with postage to ${and(routes.map((m) => ROUTE_SHORT[m]))}, side by side, with sources. Checked ${CHECKED_LONG}.`,
    lead: `${rival.name} charges ${and(singles)} for one postcard with postage; on the same routes we charge ${and(oursOnRoutes)}. Here is how the two compare, including where ${rival.name} may suit you better.`,
    body,
    faq,
    sources: uniqueSources([...MARKETS.flatMap((m) => ofRival(rival, m).map((o) => o.source)), ...COMPETITOR_OFFERS.filter((o) => rival.services.includes(o.service) && o.product !== "postcard").map((o) => o.source), ...rival.extraSources]),
    related: [COMPARE_HUB_PATH, ...RIVALS.filter((r) => r !== rival).map((r) => rivalGuidePath(r.slug)), "/pricing"],
    cta: { label: "Start a card", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}

// --- What a stamp alone costs ----------------------------------------------------------------------------------

function stampRow(code: string): StampRow {
  const row = STAMP_ROWS.find((r) => r.code === code);
  if (!row) throw new Error(`No stamp row for ${code}`);
  return row;
}

const STAMP_LOCALE: Record<string, string> = { EUR: "en-IE", GBP: "en-GB", USD: "en-US", CAD: "en-GB", AUD: "en-GB", CHF: "de-CH", PLN: "pl-PL" };

/** Postage in the operator's own currency, always with two decimals ("£3.60", "10,00 zł"). */
export function stampMoney(minor: number, currency: string): string {
  return new Intl.NumberFormat(STAMP_LOCALE[currency] ?? "en-GB", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
}

export function stampPricesGuide(): Guide {
  const at = (code: string, key: "toEurope" | "toUS" | "toWorld") => { const r = stampRow(code); const v = r[key]; return v === null ? "" : stampMoney(v, r.currency); };
  const table = [
    "| From | Operator | At home | To Europe | To the US | Rest of the world |",
    "| --- | --- | --- | ---: | ---: | ---: |",
    ...STAMP_ROWS.map((r) => `| ${r.country} | ${r.operator} | ${r.domestic} | ${stampMoney(r.toEurope, r.currency)} | ${r.toUS === null ? "at home" : stampMoney(r.toUS, r.currency)} | ${stampMoney(r.toWorld, r.currency)} |`),
  ].join("\n");
  const eu = ourOffer("europe").price;
  const uk = ourOffer("uk").price;
  const us = ourOffer("us").price;
  const world = ourOffer("world").price;

  const body = [
    "## Postage for one postcard, December 2026",
    table,
    `Postage only, in each operator's own currency, at the smallest size and weight step. Read on each operator's own page or price list on ${CHECKED_LONG}.`,
    "## What each price covers",
    STAMP_ROWS.map((r) => `- **${r.operator}:** ${r.pricedAs}.`).join("\n"),
    "## A stamp or a printed card?",
    `A stamp only pays for the postage: you still need the card, and to write and post it. With us, one price covers printing, the card and postage: ${eu} to an address in Europe, ${uk} when every card goes to the UK, ${us} when every card goes to the US and ${world} anywhere else. From the UK, a stamp to Europe alone is ${at("GB", "toEurope")}. If you already have cards and stamps, posting them yourself at home is usually cheaper.`,
    "## Not on this list",
    "We couldn't read An Post's (Ireland) or PostNord Sweden's domestic prices on their own pages, so they're left out. PostNord stopped delivering letters in Denmark after 30 December 2025.",
    "## Prices change on 1 January 2027",
    "PostNL, La Poste and Swiss Post have announced new prices from 1 January 2027. This page shows the prices in force in December 2026; we'll update it in January.",
  ].join("\n\n");

  const faq: [string, string][] = [
    ["How much is a stamp to send a postcard from the UK to Europe?", `${at("GB", "toEurope")} with Royal Mail: its international price for a letter up to 100 g, which covers postcards. The same price applies to the US and the rest of the world.`],
    ["How much is a stamp for a postcard from the US to another country?", `${at("US", "toWorld")}. One Global Forever stamp covers a postcard or a 1 oz letter to any country.`],
    ["How much does it cost to send a postcard from Germany abroad?", `${at("DE", "toEurope")} with Deutsche Post, to any country.`],
    ["How much is a stamp for a postcard from the Netherlands to another country?", `${at("NL", "toEurope")} with PostNL, for a letter or card up to 20 g to any country.`],
    ["Is it cheaper to post a card myself?", `For the stamp alone, often yes, especially at home. But you also need the card and the printing. With us, one printed postcard with postage is ${eu} to Europe; see [postcard app prices compared](${COMPARE_HUB_PATH}) for other services.`],
  ];

  return {
    kind: "compare",
    path: STAMP_PRICES_PATH,
    title: "Postcard stamp prices 2026, at home and abroad",
    crumb: "Stamp prices",
    metaTitle: "Postcard Stamp Prices 2026: What It Costs to Post a Card Abroad",
    description: "What one stamp for a postcard costs in 2026 with USPS, Royal Mail, Canada Post, Deutsche Post, PostNL, La Poste and others, at home and abroad.",
    lead: `A stamp to post one postcard abroad costs ${at("DE", "toEurope")} from Germany, ${at("NL", "toEurope")} from the Netherlands, ${at("US", "toWorld")} from the US and ${at("GB", "toEurope")} from the UK, before you buy the card. Here are ${STAMP_ROWS.length} national postal operators' prices, read on their own pages.`,
    body,
    faq,
    sources: uniqueSources(STAMP_ROWS.flatMap((r) => r.sources)),
    related: [COMPARE_HUB_PATH, "/christmas-mailing-deadlines", "/send-christmas-postcard-to", "/pricing"],
    cta: { label: "Send a printed card instead", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}

// --- The home page's short comparison ---------------------------------------------------------------------------

export const COMPARE_CHECKED_LONG = CHECKED_LONG;
const HOME_RIVALS = ["MyPostcard", "Touchnote", "Moonpig"] as const;

export type HomeComparisonRow = { service: string; europe?: string; uk?: string; note?: string; ours: boolean };

/** Our single-card price to Europe and the UK next to three well-known services' single-card list prices. */
export function homeComparison(): HomeComparisonRow[] {
  /** A single-card price in the same currency as ours on that route; other currencies are left blank, never converted. */
  const offerFor = (service: string, market: Market) =>
    postcards(market).find((o) => o.service === service && !o.qualifier && o.currency === ourOffer(market).currency);
  return [
    { service: "Send Christmas Postcard", europe: ourOffer("europe").price, uk: ourOffer("uk").price, ours: true },
    ...HOME_RIVALS.map((service) => {
      const europe = offerFor(service, "europe");
      const uk = offerFor(service, "uk");
      const sums = [europe, uk].flatMap((o) => (o?.sum ? [o.sum] : []));
      return {
        service,
        europe: europe && offerPrice(europe),
        uk: uk && offerPrice(uk),
        note: sums.length ? sums.join("; ") : undefined,
        ours: false,
      };
    }),
  ];
}

/** How many other services the comparison covers (a membership counts with its service). */
export function comparedServiceCount(): number {
  return new Set(COMPETITOR_OFFERS.map((o) => o.service.replace(/ membership$/, ""))).size;
}
