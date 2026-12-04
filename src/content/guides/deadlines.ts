/**
 * Christmas mailing deadlines: the last day to order a printed postcard from us for each destination, computed
 * from the cutoff tables. National carriers' own last posting dates are added per country only where we read
 * them on the carrier's site (posting-deadlines.ts), each with its source.
 */
import { CHRISTMAS_YEAR } from "@/core/constants";
import { zoneFor } from "@/core/countries";
import { christmasCutoffs } from "@/core/cutoffs";
import { cardPriceTo, countryName, joinNames, longDate, PRINTED_IN, priceFor } from "@/lib/display";
import { COUNTRY_PAGES, countryGuidePath } from "./countries";
import { destinationFacts, GUIDES_UPDATED, POSTED_WITH } from "./facts";
import { CARRIER_DEADLINES, type CarrierDeadlines, type CarrierRow, type OurDestination } from "./posting-deadlines";
import type { Guide } from "./types";

export const DEADLINES_HUB_PATH = "/christmas-mailing-deadlines";

const REST = {
  "europe-rest": { label: "Rest of Europe", note: "every other European country", price: () => priceFor("EUR", "europe") },
  "world-rest": { label: "Rest of the world", note: "Canada, Australia, New Zealand and everywhere else", price: () => priceFor("EUR", "world") },
} as const;

const pageFor = (code: string) => COUNTRY_PAGES.find((page) => page.code === code);

/** A country name linked to its country page when it has one. */
function linked(code: string) {
  const page = pageFor(code);
  const name = countryName(code, { short: true });
  return page ? `[${name}](${countryGuidePath(page.slug)})` : name;
}

export type DeadlineRow = { destination: string; codes: string[]; orderBy: string; deliveryDays: [number, number]; printedIn: string; postedWith: string; price: string };

export function deadlineRows(): DeadlineRow[] {
  return christmasCutoffs().map(({ countries, provider, orderBy, deliveryDays }) => {
    const common = { orderBy, deliveryDays, printedIn: PRINTED_IN[provider], postedWith: POSTED_WITH[provider] };
    if (typeof countries === "string") {
      const rest = REST[countries];
      return { destination: `${rest.label} (${rest.note})`, codes: [], price: rest.price(), ...common };
    }
    return { destination: joinNames(countries.map(linked)), codes: countries, price: cardPriceTo(countries[0]).price, ...common };
  });
}

function shortDay(isoDay: string) {
  return longDate(isoDay).replace(/^\w+ /, "");
}

const THE = new Set(["NL", "GB", "US", "CZ", "PH"]);

/** "the Netherlands", "the UK", "Germany". */
function inSentence(code: string) {
  return `${THE.has(code) ? "the " : ""}${countryName(code, { short: true })}`;
}

/** "**20 December** for the Netherlands; **16 December** for Belgium, …, Ireland and the UK; …", one entry per date. */
function headlineDates(rows: DeadlineRow[]) {
  const byDate = new Map<string, string[]>();
  for (const row of rows) {
    const names = row.codes.length ? row.codes.map(inSentence) : [row.destination.replace(/ \(.*\)$/, "").replace(/^Rest/, "the rest")];
    byDate.set(row.orderBy, [...(byDate.get(row.orderBy) ?? []), ...names]);
  }
  return [...byDate].map(([day, names]) => `**${shortDay(day)}** for ${joinNames(names).replace(" & ", " and ")}`).join("; ");
}

export function deadlinesHubGuide(): Guide {
  const rows = deadlineRows();
  const table = [
    "| Sending to | Order by (23:59 CET) | Delivery after printing | Printed in, posted with | Price per card |",
    "| --- | --- | --- | --- | ---: |",
    ...rows.map((r) => `| ${r.destination} | ${longDate(r.orderBy)} | ${r.deliveryDays[0]}–${r.deliveryDays[1]} working days | ${r.printedIn.replace(/^the /, "")}, ${r.postedWith} | ${r.price} |`),
  ].join("\n");
  const first = rows[rows.length - 1];
  return {
    kind: "deadlines",
    path: DEADLINES_HUB_PATH,
    title: `Christmas mailing deadlines ${CHRISTMAS_YEAR}`,
    crumb: "Christmas deadlines",
    metaTitle: `Christmas Mailing Deadlines ${CHRISTMAS_YEAR}: Last Day to Send a Card`,
    description: `Last day to order a printed Christmas postcard for delivery before 25 December ${CHRISTMAS_YEAR}, by country: US, UK, Germany, the rest of Europe and the world.`,
    lead: `To get a printed Christmas postcard there before 25 December, order by ${headlineDates(rows)} (23:59 CET).`,
    body: [
      `## Last day to order, by destination`,
      table,
      `We print every card ourselves and hand it to the post the same or the next working day, so you don't need stamps, a post office or the right foreign postage. Dates are for likely delivery before Christmas. After a date passes you can still order: the card will probably arrive after Christmas, in time for New Year.`,
      `The earliest deadline is **${longDate(first.orderBy)}** for the rest of the world, because those cards travel furthest. The latest is **${longDate(rows[0].orderBy)}** for the Netherlands, where the cards are printed.`,
      `## How we work out these dates`,
      [
        `- **US cards** are printed in the US by Lob and mailed with USPS First-Class Mail, which takes 5 to 7 business days. USPS's last recommended First-Class date for delivery before Christmas ${CHRISTMAS_YEAR} is 17 December, so we stop taking Christmas orders a few days earlier.`,
        `- **UK cards** are printed in the UK by Stannp and posted with Royal Mail the next working day. Royal Mail's last recommended 2nd Class date is 18 December, so we close two days before it.`,
        `- **Everything else** is printed in the Netherlands by print.one every working morning at 06:00 and posted with PostNL the same day. The dates follow the Christmas posting advice for PostNL international mail, with at least a working day of buffer.`,
      ].join("\n"),
      "Delivery times are estimates, not guarantees. If a card you ordered before its date hasn't arrived by 31 December, we resend it or refund it.",
      "## National post: last posting dates for cards",
      "If you're posting a card yourself inside one of these countries, these are the postal operators' own Christmas dates, with sources on each page.",
      [
        "| Country | Postal operator | Last posting date for cards |",
        "| --- | --- | --- |",
        ...CARRIER_DEADLINES.map((carrier) => {
          const page = COUNTRY_PAGES.find((p) => p.code === carrier.code)!;
          const row = carrier.domestic[0];
          return `| [${page.short}](${deadlineGuidePath(page.slug)}) | ${carrier.operator} | ${carrierDay(row)} (${row.service}) |`;
        }),
      ].join("\n"),
    ].join("\n\n"),
    faq: [
      [`What is the last day to send a Christmas card to the US in ${CHRISTMAS_YEAR}?`, `With us, order by ${longDate(rows.find((r) => r.codes.includes("US"))!.orderBy)}, 23:59 CET. The card is printed in the US and mailed First-Class by USPS.`],
      [`What is the last day to send a Christmas card to the UK in ${CHRISTMAS_YEAR}?`, `With us, order by ${longDate(rows.find((r) => r.codes.includes("GB"))!.orderBy)}, 23:59 CET. The card is printed in the UK and posted with Royal Mail.`],
      ["Can I still send a card after the deadline?", "Yes. We print and post every order, but a card ordered after its date will probably arrive after Christmas, in time for New Year."],
      ["Why are the dates different for each country?", "Each card is printed close to where it's going: US cards in the US, UK cards in the UK, everything else in the Netherlands. Each deadline counts back from Christmas: the carrier's transit time plus at least a working day of buffer."],
    ],
    sources: [
      { label: "USPS: holiday shipping dates", url: "https://www.usps.com/holiday/holiday-shipping-dates.htm", checked: "2026-12-04" },
      { label: "Royal Mail: Christmas last posting dates", url: "https://www.royalmail.com/christmas/last-posting-dates", checked: "2026-12-04" },
      { label: "Lob: mailing classes and postage", url: "https://help.lob.com/print-and-mail/building-a-mail-strategy/mailing-classes-and-postage", checked: "2026-12-04" },
    ],
    related: ["/send-christmas-postcard-to", "/pricing", "/agents"],
    cta: { label: "Start a card", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}

/* ------------------------------------------------------------------------------------------------
 * One page per country whose postal operator published Christmas 2026 card dates (posting-deadlines.ts).
 * ---------------------------------------------------------------------------------------------- */

export const deadlineGuidePath = (slug: string) => `${DEADLINES_HUB_PATH}/${slug}`;

/** Our order-by date for a destination, as text: one date, a European range, or the rest of the world. */
function ourDate(dest: OurDestination): string {
  const rows = deadlineRows();
  if (dest === "europe") {
    const european = rows.filter((r) => r.codes.length ? r.codes.every((c) => zoneFor(c) === "europe") : r.destination.startsWith("Rest of Europe"));
    const days = european.map((r) => r.orderBy).sort();
    return `${shortDay(days[0]).replace(/ December$/, "")}–${shortDay(days[days.length - 1])}, by country`;
  }
  if (dest === "world") {
    const world = rows.find((r) => r.destination.startsWith("Rest of the world"))!;
    return `${shortDay(world.orderBy)} (${shortDay(destinationFacts("US").orderByDay)} to the US)`;
  }
  return shortDay(destinationFacts(dest).orderByDay);
}

function carrierDay(row: CarrierRow) {
  return `${row.before ? "Before " : ""}${longDate(row.date)}`;
}

export function countryDeadlineGuide(carrier: CarrierDeadlines): Guide {
  const page = COUNTRY_PAGES.find((p) => p.code === carrier.code)!;
  const f = destinationFacts(carrier.code);
  const domestic = [
    `| ${carrier.operator} service | Last recommended posting date |`,
    "| --- | --- |",
    ...carrier.domestic.map((row) => `| ${row.service} | ${carrierDay(row)} |`),
  ].join("\n");
  const abroad = carrier.abroad?.length ? [
    `| Sending to | ${carrier.operator}, posted by you | Printed card from us, order by |`,
    "| --- | --- | --- |",
    ...carrier.abroad.map((row) => `| ${row.to} | ${carrierDay(row)} (${row.service}) | ${row.ours ? ourDate(row.ours) : "—"} |`),
  ].join("\n") : "";
  const year = CHRISTMAS_YEAR;
  const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
  const domesticLead = carrier.domestic.slice(0, 2).map((row) => `${carrierDay(row)} for ${lower(row.service)}`).join(" and ");
  const abroadLead = carrier.abroad?.length
    ? ` For cards abroad: ${carrier.abroad.slice(0, 2).map((row) => `${lower(row.to)}, ${carrierDay(row).replace(/^Before/, "before")}`).join("; ")}.`
    : "";
  const body = [
    `## ${carrier.operator}: last posting dates inside ${page.name}`,
    domestic,
    abroad ? `## Sending a card abroad from ${page.name}` : "",
    abroad,
    abroad ? `Our dates are for a printed postcard ordered online: we print it close to where it's going and post it there, so you don't need a stamp or a trip to the post office. Times are 23:59 CET.` : "",
    `## Sending a card to ${page.name} from abroad`,
    `Order a printed postcard by **${f.orderByLong}, 23:59 CET** and we post it for you: it's ${f.provider === "printone" ? `printed in ${f.printedIn} and delivered by ${page.operator}` : `printed in ${f.printedIn} and mailed with ${f.postedWith}`}, usually ${f.deliveryDays[0]} to ${f.deliveryDays[1]} working days after printing. ${f.price} per card, postage included. [More about sending a card to ${page.name}](${countryGuidePath(page.slug)}).`,
    ...(carrier.notes?.length ? ["## Good to know", carrier.notes.map((note) => `- ${note}`).join("\n")] : []),
  ].filter(Boolean).join("\n\n");

  return {
    kind: "deadlines",
    path: deadlineGuidePath(page.slug),
    title: `Christmas ${year} last posting dates: ${page.short}`,
    crumb: page.short,
    metaTitle: `${carrier.operator} Christmas Last Posting Dates ${year}`,
    description: `${carrier.operator}'s Christmas ${year} last posting dates for cards and letters, with sources, plus the last day to order a printed card online.`,
    lead: `${carrier.operator}'s last recommended Christmas ${year} posting dates inside ${page.name}: ${domesticLead}.${abroadLead}`,
    body,
    sources: [carrier.source],
    related: [DEADLINES_HUB_PATH, countryGuidePath(page.slug), "/pricing"],
    cta: { label: "Start a card", href: page.langs ? `/create?lang=${page.langs[0]}` : "/create" },
    updated: carrier.source.checked,
  };
}

export const DEADLINE_COUNTRIES = CARRIER_DEADLINES.map((carrier) => COUNTRY_PAGES.find((p) => p.code === carrier.code)!.slug);
