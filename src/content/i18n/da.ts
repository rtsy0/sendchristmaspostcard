import type { LocaleCopy } from "./types";
export default {
  title: "Send julekort med posten",
  lead: "Vælg et julemotiv, eller upload dit eget billede. Vi trykker dit personlige postkort og sender det til Danmark eller udlandet.",
  price: "Pris pr. kort til Europa, inklusive tryk og porto",
  cutoff: "Bestil senest denne dato for forventet levering i Danmark før jul",
  action: "Lav dit julekort", designs: "Vælg et julemotiv", faqTitle: "Ofte stillede spørgsmål",
  faq: [
    ["Kan jeg bruge mit eget billede?", "Ja. Upload et foto, vælg beskæring eller ramme, og skriv din hilsen på bagsiden."],
    ["Kan jeg se kortet, før jeg betaler?", "Du får en forhåndsvisning af begge sider, før du går videre til Stripe."],
    ["Kan jeg sende julekort til flere personer?", "Du kan tilføje op til 25 modtagere og skrive en personlig hilsen til hver af dem."],
    ["Kan I garantere levering før jul?", "Din prisberegning viser den anbefalede bestillingsdato. Postens leveringstid er vejledende."],
    ["Kan jeg annullere min bestilling?", "Ja. Så længe kortet ikke er sendt til tryk, kan du annullere bestillingen på din ordreside og få hele beløbet retur."],
  ],
} satisfies LocaleCopy;
