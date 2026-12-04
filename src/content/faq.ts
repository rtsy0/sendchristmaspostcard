/**
 * FAQ copy as data. Answers are small Markdown strings (paragraphs, "- " lists, **bold**,
 * [links](/path)) so the HTML pages and the .md twins render the same text.
 * Every price and date is computed from src/core/constants.ts.
 */
import { LIMITS } from "@/core/constants";
import {
  BLOCKED_COUNTRY_NAMES,
  DESTINATION_PRICES,
  cutoffRows,
  joinNames,
  longDate,
  priceFor,
} from "@/lib/display";
import { CONTACT_EMAIL } from "@/lib/site";

export type FaqItem = { q: string; a: string };

const priceTo = (key: string) => DESTINATION_PRICES.find((row) => row.key === key)!.price;

const cutoffList = cutoffRows()
  .map((r) => `- **${r.label}:** order by ${longDate(r.orderBy)}`)
  .join("\n");

const deliveryList = cutoffRows()
  .map((r) => `- **${r.label}:** ${r.deliveryDays[0]}–${r.deliveryDays[1]} working days`)
  .join("\n");

export const faq: FaqItem[] = [
  {
    q: "How much does a postcard cost?",
    a: `**${priceFor("EUR", "europe")} per card** to anywhere in Europe (the EU, EEA, Switzerland and the UK) and **${priceFor("EUR", "world")}** to the rest of the world. That price includes printing, postage and VAT. There is no shipping fee, no subscription and no minimum order.

When every card goes to the US, the order is in US dollars at **${priceTo("US")}** a card. When every card goes to the UK, it is in pounds at **${priceTo("GB")}** a card. Any other order, including one with cards to several countries, is in euros at the prices above. At checkout Stripe can show you the total in your own currency. The [pricing page](/pricing) has the full table.`,
  },
  {
    q: "When do I need to order for the card to arrive by Christmas?",
    a: `Order by 23:59 Polish time (CET) on these dates and your card will likely arrive before Christmas:

${cutoffList}

You can still order after that. Your card is printed and posted the same way, but it may arrive after Christmas, which makes it a lovely New Year card.`,
  },
  {
    q: "How long does delivery take?",
    a: `Each card is printed close to its recipient. Cards to the United States are printed in the US and posted with USPS First-Class Mail. Cards to the United Kingdom are printed and posted in the UK. Everything else is printed in the Netherlands every working morning and handed to PostNL the same day. After printing, delivery usually takes:

${deliveryList}

These are estimates from the postal services, not guarantees.`,
  },
  {
    q: "Can I cancel my order or get a refund?",
    a: `- **Before your order goes to print:** cancel it from your order page for a full refund.
- **After it has gone to print:** it can no longer be cancelled. If we manage to stop it before the 06:00 print run, you get a full refund.
- **A card we can't send** (the address fails validation or the content is rejected): that card is refunded.
- **Lost or damaged card:** tell us within 30 days and we reprint it for free or refund it.
- **Ordered before the order-by date but not arrived by December 31:** we resend it for free or refund it.

Postcards are personalised to your order, so the EU 14-day right of withdrawal does not apply (Directive 2011/83/EU, Art. 16(c)). The rules above are our own promise on top of that. Write to ${CONTACT_EMAIL} with your order reference.`,
  },
  {
    q: "Will an undeliverable card come back to me?",
    a: `No. Cards are posted without a return address, so if the address is wrong the card can't be returned to you. Please double-check each address.

You can add a short "From" line of up to ${LIMITS.maxFromChars} characters on the back so the recipient knows who it's from.`,
  },
  {
    q: "Can I try it without paying?",
    a: `There is no test mode on this website, in the API or in the MCP server: every order is a real order. You can still look before you pay. Build the card, review the front and back previews and the final price, and nothing is charged until you pay on the Stripe checkout page. If you change your mind, cancel the order before it goes to print.`,
  },
  {
    q: "What happens to my data, and how long do you keep it?",
    a: `We only collect what we need to print and post your cards.

- Recipient names, addresses and your message are **deleted ${LIMITS.piiRetentionDaysAfterFulfilment} days after the cards are posted**.
- Unpaid drafts and uploaded photos are deleted after ${LIMITS.unpaidOrderTtlHours} hours.
- Photos are re-encoded when you upload them, which removes location and camera data.
- Payment details go straight to Stripe. We never see your card number.

Payment and invoice records are kept as long as tax law requires. The [privacy policy](/legal/privacy) has the details.`,
  },
  {
    q: "What am I not allowed to send?",
    a: `Postcards travel open, so everyone who handles them can read them. These are not allowed:

- threats, harassment, or content meant to frighten or shame the recipient
- hate speech, or sexual or violent content
- other people's personal data (ID numbers, bank details, medical information)
- photos or artwork you don't have the right to use
- anything illegal in the sender's or the recipient's country

We check messages and photos before printing. If something is flagged, the order is held for review, and if we reject it, that card is refunded. Orders with your own photo are reviewed by a person before printing, usually within 12 hours.`,
  },
  {
    q: "Which countries can I send to?",
    a: `Almost everywhere. We don't post to ${joinNames(BLOCKED_COUNTRY_NAMES)} because of sanctions or suspended postal services. You can pay from any country.`,
  },
  {
    q: "What does the postcard look like?",
    a: `A classic A6 postcard (148 × 105 mm), landscape or portrait. It is printed in full colour on thick card.

The front is one of our original designs, with the greeting in any of 11 languages, or your own photo. On the back you write a message of up to ${LIMITS.maxMessageChars} characters in a handwritten or a classic font. Before you pay, you see a preview of both sides.`,
  },
  {
    q: "Can I send the same card to several people?",
    a: `Yes. One order can go to up to ${LIMITS.maxRecipients} people. Everyone gets the same design and message, and you can write a different message for anyone you like.`,
  },
  {
    q: "Do I need an account?",
    a: `No. There's no account, no sign-up and no CAPTCHA. You pay with Stripe as a guest, from any billing country, and you get a private link to follow your order.`,
  },
  {
    q: "Can my AI agent send a postcard for me?",
    a: `Yes, that's what we built this for. Agents can use our MCP server, the REST API or the order form on this site. Every order shows its price and needs your confirmation before payment. See [for agents](/agents).`,
  },
];
