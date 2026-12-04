/**
 * What a national postal operator charges to post one postcard yourself (postage only), read on each operator's
 * own page or price list on 2026-12-04 (docs/gtm/research/stamp-prices-2026.json has every quote).
 * Amounts are in minor units of the operator's currency and are never converted.
 *
 * Left out on purpose: An Post (not read at source), PostNord Sweden (domestic not found) and PostNord Denmark
 * (no letter service since 30 December 2025). PostNL, La Poste and Swiss Post announced new prices from
 * 1 January 2027: re-check everything in January.
 */
import type { GuideSource } from "./types";

export type StampRow = {
  code: string;
  country: string;
  operator: string;
  currency: string;
  /** Postage at home; a second figure when the operator has two speeds. */
  domestic: string;
  toEurope: number;
  toUS: number | null;
  toWorld: number;
  /** What the price is for, as the operator words it. */
  pricedAs: string;
  sources: readonly GuideSource[];
};

const checked = "2026-12-04";

export const STAMP_ROWS: readonly StampRow[] = [
  { code: "US", country: "United States", operator: "USPS", currency: "USD", domestic: "$0.65", toEurope: 175, toUS: null, toWorld: 175, pricedAs: "Postcard (Global Forever stamp abroad)", sources: [
    { label: "USPS: First-Class Mail", url: "https://www.usps.com/ship/first-class-mail.htm", checked },
    { label: "USPS: First-Class Mail International", url: "https://www.usps.com/international/first-class-mail-international.htm", checked },
  ] },
  { code: "GB", country: "United Kingdom", operator: "Royal Mail", currency: "GBP", domestic: "£1.80 1st Class, 91p 2nd Class", toEurope: 360, toUS: 360, toWorld: 360, pricedAs: "Letter up to 100 g, postcards included", sources: [
    { label: "Royal Mail: stamp costs", url: "https://www.royalmail.com/sending/stamp-costs-and-faqs", checked },
    { label: "Royal Mail: our prices, October 2026 (PDF)", url: "https://www.royalmail.com/sites/royalmail.com/files/2026-10/our-prices-october-2026-v1.pdf", checked },
  ] },
  { code: "CA", country: "Canada", operator: "Canada Post", currency: "CAD", domestic: "CA$1.44", toEurope: 365, toUS: 175, toWorld: 365, pricedAs: "Letter, postcard or card up to 30 g, before tax", sources: [
    { label: "Canada Post: stamp prices", url: "https://www.canadapost-postescanada.ca/cpc/en/personal/stamp-prices.page", checked },
  ] },
  { code: "DE", country: "Germany", operator: "Deutsche Post", currency: "EUR", domestic: "€0.95", toEurope: 125, toUS: 125, toWorld: 125, pricedAs: "Postcard", sources: [
    { label: "Deutsche Post: Leistungen und Preise, September 2026 (PDF)", url: "https://www.deutschepost.de/dam/jcr:c0eb1285-9a22-40b2-8c51-3f70c1a897be/dp-leistungen-und-preise-092026.pdf", checked },
    { label: "Deutsche Post: Brief und Postkarte international", url: "https://www.deutschepost.de/de/b/briefe-ins-ausland/brief-postkarte-international.html", checked },
  ] },
  { code: "NL", country: "Netherlands", operator: "PostNL", currency: "EUR", domestic: "€1.40", toEurope: 211, toUS: 211, toWorld: 211, pricedAs: "Letter or card up to 20 g", sources: [
    { label: "PostNL: tarievenboekje, 12 July 2026 (PDF)", url: "https://www.postnl.nl/api/assets/blt43aa441bfc1e29f2/blt5e65605bca8690e0/tarievenboekje-12-juli-2026.pdf", checked },
  ] },
  { code: "FR", country: "France", operator: "La Poste", currency: "EUR", domestic: "€1.52", toEurope: 225, toUS: 225, toWorld: 225, pricedAs: "Lettre verte at home, Lettre internationale abroad, up to 20 g", sources: [
    { label: "La Poste: tarif lettre verte", url: "https://www.laposte.fr/tarif-lettre-verte", checked },
    { label: "La Poste: tarifs postaux étranger", url: "https://www.laposte.fr/tarifs-postaux-etranger", checked },
  ] },
  { code: "BE", country: "Belgium", operator: "bpost", currency: "EUR", domestic: "€1.63", toEurope: 307, toUS: 329, toWorld: 329, pricedAs: "Letter or card up to 50 g (Non Prior at home)", sources: [
    { label: "bpost: tarifs particuliers", url: "https://www.bpost.be/fr/tarifs-particuliers", checked },
  ] },
  { code: "CH", country: "Switzerland", operator: "Swiss Post", currency: "CHF", domestic: "CHF 1.20 A Mail, CHF 1.00 B Mail", toEurope: 190, toUS: 250, toWorld: 250, pricedAs: "Standard letter up to 20 g", sources: [
    { label: "Swiss Post: A Mail letter", url: "https://www.post.ch/en/sending-letters/domestic-letters/a-mail-letter", checked },
    { label: "Swiss Post: international documents", url: "https://www.post.ch/en/sending-letters/documents-to-be-sent-abroad/international-documents", checked },
  ] },
  { code: "ES", country: "Spain", operator: "Correos", currency: "EUR", domestic: "€0.96", toEurope: 200, toUS: 265, toWorld: 210, pricedAs: "Letter or postcard up to 20 g, mainland and Balearics; Australia, Canada, Japan and New Zealand €2.65", sources: [
    { label: "Correos: tarifas 2026, Península y Baleares (PDF)", url: "https://www.correos.es/content/dam/correos/documentos/atc/tarifas/2026/Tarifas_Correos_2026_Peninsula_y_Baleares.pdf", checked },
  ] },
  { code: "IT", country: "Italy", operator: "Poste Italiane", currency: "EUR", domestic: "€1.30", toEurope: 135, toUS: 255, toWorld: 255, pricedAs: "Letter up to 20 g; Oceania €3.35", sources: [
    { label: "Poste Italiane: posta ordinaria", url: "https://www.poste.it/lettera/posta-ordinaria", checked },
    { label: "Poste Italiane: Postamail Internazionale", url: "https://www.poste.it/lettera/postamail-internazionale", checked },
  ] },
  { code: "PL", country: "Poland", operator: "Poczta Polska", currency: "PLN", domestic: "4,90 zł economy, 5,80 zł priority", toEurope: 1000, toUS: 1100, toWorld: 1200, pricedAs: "Priority postcard abroad; Australia and Oceania 13,00 zł. Price list in force since 1 March 2025", sources: [
    { label: "Poczta Polska: cennik usług powszechnych (PDF)", url: "https://www.poczta-polska.pl/wp-content/uploads/2024/05/cennik_uslug_powszechnych_w_obrocie_krajowym_i_zagranicznym_022025.pdf", checked },
  ] },
  { code: "AU", country: "Australia", operator: "Australia Post", currency: "AUD", domestic: "A$1.85 (Christmas card A$0.65)", toEurope: 350, toUS: 350, toWorld: 350, pricedAs: "Greeting or Christmas card abroad; a postcard to New Zealand is A$3.45 and to the rest of Asia Pacific A$3.75. The A$0.65 rate is for cards sealed and marked \"Card Only\" in November and December", sources: [
    { label: "Australia Post: stamp prices", url: "https://auspost.com.au/personal/sending/stamps/stamp-prices", checked },
  ] },
];
