import type { LocaleCopy } from "./types";
export default {
  title: "Skicka julkort med posten",
  lead: "Välj ett julmotiv eller ladda upp en egen bild. Vi trycker ditt personliga vykort och skickar det till Sverige eller utomlands.",
  price: "Pris per kort inom Europa, inklusive tryck och porto",
  cutoff: "Beställ senast detta datum för beräknad leverans i Sverige före jul",
  action: "Skapa ditt julkort", designs: "Välj bland julmotiven", faqTitle: "Vanliga frågor",
  faq: [
    ["Kan jag använda ett eget foto?", "Ja. Ladda upp bilden, välj hur den ska placeras och skriv din hälsning på baksidan."],
    ["Kan jag se kortet innan jag betalar?", "Du kan förhandsgranska båda sidor innan du går vidare till betalning hos Stripe."],
    ["Kan jag skicka till flera personer?", "Du kan lägga till upp till 25 adresser och skriva olika hälsningar till mottagarna."],
    ["Hinner mitt kort fram före jul?", "I prisförslaget finns rekommenderade beställningsdatum per land. Leveranstiden är uppskattad."],
    ["Kan jag avbryta min beställning?", "Ja. Så länge kortet inte har gått till tryck kan du avbryta beställningen på din ordersida och få tillbaka hela beloppet."],
  ],
} satisfies LocaleCopy;
