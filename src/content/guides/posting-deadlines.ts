/**
 * National postal operators' own Christmas 2026 last posting dates for cards and letters, as published on their
 * sites and read on 2026-12-04 (docs/gtm/research/posting-deadlines-2026.json has every quote). Only rows the
 * operator gives for letters or cards are here; parcel-only dates are left out. "before" marks operators that say
 * "before <date>" rather than "by".
 *
 * Re-check before reusing for another year. Operators with no published 2026 card dates (PostNL, La Poste,
 * Poczta Polska, bpost, Österreichische Post, PostNord Denmark, CTT, Česká pošta, Poste Italiane) have no page.
 */
import type { GuideSource } from "./types";

/** Our destinations to compare a carrier row with: an ISO code, every European destination, or the rest of the world. */
export type OurDestination = string | "europe" | "world";

export type CarrierRow = { service: string; date: string; before?: boolean };
/** `withUS`: the row covers the US too, so our "world" date gets the US exception. */
export type CarrierAbroadRow = CarrierRow & { to: string; ours?: OurDestination; withUS?: boolean };

export type CarrierDeadlines = {
  /** Country the operator posts from. */
  code: string;
  operator: string;
  source: GuideSource;
  domestic: readonly CarrierRow[];
  abroad?: readonly CarrierAbroadRow[];
  /** Plain-language caveats shown under the tables. */
  notes?: readonly string[];
  /** False when the abroad rows aren't card dates (they stay in the table, labelled, but out of the lead). */
  abroadInLead?: boolean;
};

const checked = "2026-12-04";

export const CARRIER_DEADLINES: readonly CarrierDeadlines[] = [
  {
    code: "US",
    operator: "USPS",
    source: { label: "USPS: 2026 holiday shipping dates", url: "https://www.usps.com/holiday/holiday-shipping-dates.htm", checked },
    domestic: [
      { service: "First-Class Mail (cards and letters, contiguous US)", date: "2026-12-17" },
      { service: "First-Class Mail (Alaska, Hawaii, Puerto Rico and territories)", date: "2026-12-17" },
      { service: "Priority Mail", date: "2026-12-18" },
      { service: "Priority Mail Express", date: "2026-12-19" },
    ],
    abroad: [
      { to: "Europe", service: "Priority Mail International", date: "2026-12-09", ours: "europe" },
      { to: "Canada, Mexico, Asia, Australia and the rest of the world", service: "Priority Mail International", date: "2026-12-09", ours: "world" },
    ],
    notes: ["USPS's holiday table gives international dates for Priority Mail International and package services, not for First-Class Mail International letters and cards."],
    abroadInLead: false,
  },
  {
    code: "GB",
    operator: "Royal Mail",
    source: { label: "Royal Mail: last recommended posting dates for Christmas (press release, 27 October 2026)", url: "https://www.internationaldistributionservices.com/en/press-centre/press-releases/royal-mail/royal-mail-announces-last-recommended-posting-dates-for-christmas/", checked },
    domestic: [
      { service: "2nd Class", date: "2026-12-18" },
      { service: "1st Class", date: "2026-12-19" },
      { service: "Special Delivery Guaranteed", date: "2026-12-23" },
    ],
    notes: [
      "Royal Mail's press release gives Monday 21 December for 1st Class in its text, but its notes table lists 1st Class under Saturday 19 December. We show the 19th to be safe.",
      "Royal Mail's international Christmas dates weren't in the release; see royalmail.com for them.",
    ],
  },
  {
    code: "CA",
    operator: "Canada Post",
    source: { label: "Canada Post: holiday sending guidelines", url: "https://www.canadapost-postescanada.ca/cpc/en/our-company/holiday-sending-guidelines.page", checked },
    domestic: [
      { service: "Cards, local", date: "2026-12-22" },
      { service: "Cards, regional", date: "2026-12-21" },
      { service: "Cards, national", date: "2026-12-18" },
    ],
    abroad: [
      { to: "USA", service: "Cards", date: "2026-12-11", ours: "US" },
      { to: "United Kingdom", service: "Cards", date: "2026-12-11", ours: "GB" },
      { to: "Germany, France, the Netherlands, Switzerland", service: "Cards", date: "2026-12-11", ours: "europe" },
      { to: "Rest of Europe", service: "Cards", date: "2026-12-09", ours: "europe" },
      { to: "Australia, New Zealand, Asia, India, Middle East", service: "Cards", date: "2026-12-09", ours: "world" },
      { to: "Africa, Central and South America, Caribbean", service: "Cards", date: "2026-12-03", ours: "world" },
    ],
  },
  {
    code: "AU",
    operator: "Australia Post",
    source: { label: "Australia Post: Christmas sending dates", url: "https://auspost.com.au/christmas", checked },
    domestic: [
      { service: "Regular Post cards and letters, same state (metro)", date: "2026-12-21" },
      { service: "Regular Post cards and letters, interstate (metro)", date: "2026-12-18" },
    ],
    notes: ["Australia Post's overseas Christmas dates are for parcels and for registered, express or courier letters. Ordinary international letters aren't listed."],
  },
  {
    code: "NZ",
    operator: "NZ Post",
    source: { label: "NZ Post: Christmas sending dates 2026", url: "https://www.nzpost.co.nz/personal/christmas-sending-dates-2026", checked },
    domestic: [{ service: "Domestic mail", date: "2026-12-17" }],
    notes: ["NZ Post's international Christmas dates (Economy, Courier, Express) don't say whether they cover letters, so they aren't repeated here."],
  },
  {
    code: "IE",
    operator: "An Post",
    source: { label: "An Post: Christmas last postal dates 2026", url: "https://www.anpost.com/Post-Parcels/Christmas/christmas-postal-dates", checked },
    domestic: [{ service: "Standard Post letters and cards", date: "2026-12-21" }],
    abroad: [
      { to: "Northern Ireland", service: "Standard Post", date: "2026-12-18", ours: "GB" },
      { to: "Great Britain", service: "Standard Post", date: "2026-12-17", ours: "GB" },
      { to: "Rest of Europe", service: "Standard Post", date: "2026-12-17", ours: "europe" },
      { to: "USA", service: "Standard Post", date: "2026-12-11", ours: "US" },
      { to: "Rest of the world", service: "Standard Post", date: "2026-12-07", ours: "world" },
    ],
  },
  {
    code: "DE",
    operator: "Deutsche Post",
    source: { label: "Deutsche Post: Weihnachtspost", url: "https://www.deutschepost.de/de/w/weihnachtspost.html", checked },
    domestic: [{ service: "Briefe und Postkarten (letters and postcards)", date: "2026-12-21" }],
    abroad: [
      { to: "Europe", service: "Briefe und Postkarten", date: "2026-12-09", ours: "europe" },
      { to: "Outside Europe", service: "Briefe und Postkarten", date: "2026-11-25", ours: "world", withUS: true },
    ],
    notes: ["Deutsche Post asks you to post one or two days earlier to the islands."],
  },
  {
    code: "CH",
    operator: "Swiss Post",
    source: { label: "Swiss Post: Christmas mailing deadlines", url: "https://www.post.ch/en/sending-parcels/sending-mail/christmas-mailing-deadlines", checked },
    domestic: [
      { service: "A Mail letters", date: "2026-12-23" },
      { service: "B Mail letters", date: "2026-12-21" },
    ],
    abroad: [
      { to: "Europe", service: "International documents and small goods", date: "2026-12-08", ours: "europe" },
      { to: "Other countries", service: "International documents and small goods", date: "2026-12-01", ours: "world", withUS: true },
    ],
  },
  {
    code: "ES",
    operator: "Correos",
    source: { label: "Correos: fechas límite para tus postales de Navidad (30 November 2026)", url: "https://www.correos.es/es/es/actualidad/2026/este-ano-escribe-la-felicitacion-en-lugar-de-reenviarla", checked },
    domestic: [{ service: "Christmas postcards within Spain", date: "2026-12-14", before: true }],
    abroad: [
      { to: "Europe", service: "Christmas postcards", date: "2026-12-09", before: true, ours: "europe" },
      { to: "Rest of the world", service: "Christmas postcards", date: "2026-12-01", before: true, ours: "world", withUS: true },
    ],
  },
  {
    code: "SE",
    operator: "PostNord",
    source: { label: "PostNord Sverige press release (5 November 2026)", url: "https://news.cision.com/se/postnord-sverige/r/dromde-om-att-illustrera-frimarken-som-barn---nu-gor-hon-arets-julmotiv,c4420370", checked },
    domestic: [{ service: "Christmas cards with a julfrimärke (Christmas stamp)", date: "2026-12-15" }],
    notes: ["PostNord's dates for ordinary stamps and international mail weren't published where we could read them."],
  },
];
