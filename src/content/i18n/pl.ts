import type { LocaleCopy } from "./types";
export default {
  title: "Kartki świąteczne wysyłane pocztą",
  lead: "Wybierz wzór lub dodaj własne zdjęcie. Wydrukujemy Twoją kartkę z życzeniami i wyślemy ją do Polski lub za granicę.",
  price: "Cena kartki do Europy z drukiem i wysyłką",
  cutoff: "Aby kartka prawdopodobnie dotarła do Polski przed świętami, złóż zamówienie do",
  action: "Utwórz kartkę świąteczną", designs: "Wybierz wzór kartki", faqTitle: "Najczęstsze pytania",
  faq: [
    ["Czy mogę dodać własne zdjęcie?", "Tak. Wgraj zdjęcie, wybierz sposób kadrowania i dodaj życzenia na odwrocie."],
    ["Czy zobaczę kartkę przed zapłatą?", "Przed przejściem do płatności Stripe zobaczysz podgląd obu stron kartki."],
    ["Czy jedna kartka może trafić do kilku osób?", "W jednym zamówieniu możesz podać do 25 adresów i wpisać osobne życzenia dla każdego odbiorcy."],
    ["Czy kartka na pewno dotrze przed świętami?", "Wycena podaje szacunkowy termin dla każdego kraju. W okresie świątecznym dostawa może potrwać dłużej."],
    ["Czy mogę anulować zamówienie?", "Tak. Dopóki kartka nie trafi do druku, anulujesz zamówienie na stronie zamówienia i otrzymasz pełny zwrot."],
  ],
} satisfies LocaleCopy;
