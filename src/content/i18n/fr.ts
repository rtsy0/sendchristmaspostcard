import type { LocaleCopy } from "./types";
export default {
  title: "Cartes de Noël à envoyer par la poste",
  lead: "Choisissez une illustration ou ajoutez votre photo. Nous imprimons votre carte personnalisée et la postons pour vous, en France ou à l’étranger.",
  price: "Prix par carte en Europe, impression et affranchissement compris",
  cutoff: "Pour une livraison probable en France avant Noël, commandez au plus tard le",
  action: "Créer ma carte de Noël", designs: "Choisir une illustration", faqTitle: "Questions fréquentes",
  faq: [
    ["Puis-je utiliser ma propre photo ?", "Oui. Importez une photo, choisissez un cadre si vous le souhaitez et ajoutez votre message au verso."],
    ["Puis-je voir la carte avant de payer ?", "Vous recevrez un aperçu du recto et du verso avant d’accéder au paiement Stripe."],
    ["Puis-je envoyer la même carte à plusieurs proches ?", "Oui, une commande peut contenir jusqu’à 25 adresses et un message différent pour chaque personne."],
    ["Le délai de Noël est-il garanti ?", "Les dates sont des estimations. Votre devis tient compte de la destination."],
    ["Puis-je essayer le service gratuitement ?", "Il n’y a pas de mode test : chaque commande est réelle. Vous voyez les aperçus et le prix final avant de payer, rien n’est débité avant le paiement sur la page Stripe, et vous pouvez annuler avant l’impression."],
  ],
} satisfies LocaleCopy;
