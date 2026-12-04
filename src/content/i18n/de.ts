import type { LocaleCopy } from "./types";
export default {
  title: "Weihnachtskarten per Post verschicken",
  lead: "Wählen Sie ein Weihnachtsmotiv oder ein eigenes Foto. Wir drucken Ihre persönliche Postkarte und schicken sie nach Deutschland oder ins Ausland.",
  price: "Preis pro Karte nach Europa, inklusive Druck und Porto",
  cutoff: "Für eine voraussichtliche Zustellung vor Weihnachten in Deutschland bestellen Sie bis zum",
  action: "Weihnachtskarte gestalten", designs: "Weihnachtsmotive entdecken", faqTitle: "Häufige Fragen",
  faq: [
    ["Kann ich ein eigenes Foto verwenden?", "Ja. Laden Sie Ihr Foto hoch und wählen Sie, ob es einen Rahmen bekommen oder die Karte ausfüllen soll."],
    ["Sehe ich die fertige Karte vor der Zahlung?", "Vor dem Stripe-Checkout können Sie Vorder- und Rückseite prüfen."],
    ["Kann ich mehrere Karten auf einmal versenden?", "Sie können bis zu 25 Anschriften angeben und die Nachricht je Empfänger anpassen."],
    ["Ist die Ankunft vor Weihnachten garantiert?", "Die Zustellzeiten sind Schätzungen. Das Angebot zeigt den passenden Bestelltermin für jede Adresse."],
    ["Kann ich meine Bestellung stornieren?", "Ja. Solange die Karte noch nicht gedruckt wird, können Sie die Bestellung auf Ihrer Bestellseite stornieren und erhalten den vollen Betrag zurück."],
  ],
} satisfies LocaleCopy;
