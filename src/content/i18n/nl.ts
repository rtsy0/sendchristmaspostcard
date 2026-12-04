import type { LocaleCopy } from "./types";
export default {
  title: "Kerstkaarten versturen per post",
  lead: "Kies een kerstontwerp of upload je eigen foto. Wij drukken je persoonlijke kaart en sturen die naar een adres in Nederland of daarbuiten.",
  price: "Prijs per kaart binnen Europa, inclusief drukwerk en porto",
  cutoff: "Bestel voor verwachte bezorging in Nederland vóór Kerstmis uiterlijk op",
  action: "Maak je kerstkaart", designs: "Bekijk de kerstontwerpen", faqTitle: "Veelgestelde vragen",
  faq: [
    ["Kan ik een eigen foto gebruiken?", "Ja. Upload een foto, kies eventueel een kader en schrijf je tekst voor de achterkant."],
    ["Kan ik de kaart voor betaling bekijken?", "Je krijgt een voorbeeld van de voorkant en achterkant voordat je naar Stripe gaat."],
    ["Kan ik meerdere ontvangers opgeven?", "Je kunt maximaal 25 adressen toevoegen. Per ontvanger kun je een andere boodschap schrijven."],
    ["Weet ik zeker dat mijn kaart op tijd aankomt?", "In je offerte zie je de verwachte bezorgdatum per bestemming. De postbezorging kan rond Kerstmis langer duren."],
    ["Is er een testmodus?", "Ja. In de testmodus kun je alles uitproberen zonder dat er een kaart wordt gedrukt of verstuurd."],
  ],
} satisfies LocaleCopy;
