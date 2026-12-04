/**
 * Legal pages as Markdown strings, with the operator's registered details from OWNER.
 * These texts are a sensible starting point, not legal advice; the owner should have them reviewed.
 */
import { BRAND, LIMITS } from "@/core/constants";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export type LegalDoc = { slug: "terms" | "privacy" | "imprint"; title: string; description: string; updated: string; body: string };

/** The operator as registered in CEIDG (Polish sole proprietorship). Public by law on the imprint. */
export const OWNER = {
  legalName: "Roman Tsyolkovskyi",
  nip: "5273168534",
  country: "PL",
} as const;
/** The registered address is public in CEIDG; the site shows the register instead of repeating it. */
export const OWNER_REGISTER = "registered in Poland's business register (CEIDG)";
/** The official CEIDG company search. It has no stable deep link per entry, so readers search by NIP. */
export const REGISTER_SEARCH_URL = "https://www.biznes.gov.pl/pl/wyszukiwarka-firm/";

const UPDATED = "2026-12-04";
const DOMAIN = SITE_URL.replace(/^https?:\/\//, "");

const terms = `
${BRAND} (${DOMAIN}) is run by ${OWNER.legalName}, ${OWNER_REGISTER}, tax ID (NIP) ${OWNER.nip} ("we", "us"). These terms apply to every order, whether it is placed on this website, through our API or through an AI agent acting for you.

## 1. What we do

We print the postcards you design and post them to the addresses you give us. Printing and posting are carried out by our fulfilment partners: in the United States for US addresses, in the United Kingdom for UK addresses and in the Netherlands for every other destination. A contract is formed when your payment is confirmed. If you use an AI agent, you are responsible for the orders it places for you.

## 2. Prices and payment

Prices are per card and include VAT and postage. An order is priced in US dollars if every card goes to the US, in pounds sterling if every card goes to the UK, and in euros otherwise; the prepared order shows its currency and total. Payment is handled by Stripe. Stripe may offer to show and charge the total in your own currency at an exchange rate Stripe sets, which includes its conversion fee; you can choose to pay in the order's currency instead. The total you confirm is the total you are charged.

**Orders.** Every order placed on sendchristmaspostcard.com is a live order. Nothing is charged until you pay on the Stripe checkout page. Test mode is not available.

## 3. Your content

You write the message, choose the design or upload the photo, and give us the addresses. You confirm that you have the right to use any photo you upload and that you may send post to the recipients. You must not send:

- threats, harassment, or content meant to frighten or shame the recipient
- hate speech, or sexual or violent content
- other people's sensitive personal data
- material that infringes anyone's copyright, trademark or other rights
- anything illegal in Poland, in the country of printing (the Netherlands, the United Kingdom or the United States) or in the recipient's country

We review orders before printing. We may hold, refuse or cancel any card that breaks these rules. Any card we refuse is refunded.

## 4. Delivery

Cards are posted without a return address, so a card that cannot be delivered is not returned. Delivery times and "order by" dates on this website are estimates based on the postal services' published times. They are not guaranteed delivery dates.

## 5. Cancellations and refunds

- You can cancel an order for a full refund until it has been sent to print.
- After that it cannot be cancelled. If we manage to stop it before the next print run, you get a full refund.
- A card that cannot be sent (for example, the address fails validation or the content is refused) is refunded.
- If a card is lost or damaged, tell us within 30 days of posting and we will reprint it free of charge or refund it.
- If you ordered before the "order by" date for the destination and the card has not arrived by December 31, we will resend it free of charge or refund it.

## 6. Right of withdrawal (EU consumers)

Postcards are made to your specification and clearly personalised. Under Directive 2011/83/EU, Art. 16(c), and Art. 38(1)(3) of the Polish Consumer Rights Act, the 14-day right of withdrawal does not apply to them. Our refund rules in section 5 apply instead, and they do not limit your statutory rights for faulty goods.

## 7. Liability

We are responsible for printing your card as previewed and handing it to the post. We are not responsible for delays or losses by postal services beyond the remedies in section 5, or for errors in addresses or text that you supplied. Nothing in these terms limits liability that cannot be limited by law.

## 8. Complaints

Write to ${CONTACT_EMAIL} with your order reference. We reply within 14 days.

## 9. Governing law

These terms are governed by Polish law. If you are a consumer in the EU, you keep the protection of the mandatory consumer laws of your country of residence, and you may bring a claim in the courts there.

## 10. Changes

We may update these terms. The version in force when you place an order applies to that order.
`.trim();

const privacy = `
This policy explains how ${BRAND} handles personal data. The controller is ${OWNER.legalName}, ${OWNER_REGISTER}, tax ID (NIP) ${OWNER.nip}. Contact: ${CONTACT_EMAIL}.

## What we collect

- **Recipient details:** names and postal addresses you enter, so the cards can be posted.
- **Card content:** your message, "From" line and any photo you upload.
- **Order and payment records:** order reference, amounts, currency, status and your email if you give one. Card numbers go directly to Stripe and we never see them.
- **Technical data:** IP addresses, in hashed form, for rate limiting and abuse prevention, plus standard server logs.
- **Visit statistics:** Vercel Web Analytics counts page views, referring sites, countries and device types without third-party cookies. It tells visits apart by a hash of the request that is discarded after 24 hours. We see only aggregated totals, never a profile of any person, and order references and query values are removed from page addresses before they are sent.

We do not use advertising or tracking cookies.

## Why, and on what legal basis (GDPR Art. 6)

- To fulfil your order: performance of a contract, Art. 6(1)(b).
- To keep accounting and tax records: legal obligation, Art. 6(1)(c).
- To prevent fraud and abuse and to keep the service secure: our legitimate interests, Art. 6(1)(f).
- To count visits and see which pages are used: our legitimate interest in running and improving the site, Art. 6(1)(f).
- To post a card to a recipient you named: our and your legitimate interest in delivering it, Art. 6(1)(f). We use recipient data for nothing else.

## Processors

We share data only with service providers who process it on our behalf under data processing agreements:

- **Stripe** (payments): Stripe Payments Europe, Ltd., Ireland.
- **print.one** (printing and posting cards to every other country): the Netherlands. It receives the print file and the recipient's name and postal address.
- **Lob** (printing and posting cards to the United States): the USA. It receives the print file and the recipient's name and postal address.
- **Stannp** (printing and posting cards to the United Kingdom): the United Kingdom. It receives the print file and the recipient's name and postal address.
- **Vercel** (website hosting, file storage and visit statistics): Vercel Inc., USA.
- **Neon** (database): Neon, Inc., USA, with data stored in the EU (Frankfurt).
- **OpenAI** (automated content moderation, only if enabled): OpenAI, L.L.C., USA. We send the message text, the from line and any photo for moderation. The service never sends recipient names or addresses to OpenAI.

Transfers outside the EEA rely on the EU-US Data Privacy Framework or the European Commission's Standard Contractual Clauses.

## How long we keep it

- Recipient names, addresses, messages and photos: deleted ${LIMITS.piiRetentionDaysAfterFulfilment} days after the cards are posted.
- Unpaid drafts and uploads: deleted after ${LIMITS.unpaidOrderTtlHours} hours.
- Invoices and payment records: kept for 5 years from the end of the tax year, as Polish tax law requires.
- Hashed IP addresses used for rate limiting: kept for no more than 30 days.

## Your rights

You have the right to access, correct and delete your data, to restrict or object to processing, and to data portability. Write to ${CONTACT_EMAIL}. You can also complain to a supervisory authority. In Poland that is the President of the Personal Data Protection Office (UODO), ul. Stawki 2, 00-193 Warszawa.

If you received a card and want your address removed sooner, write to us and we will delete it.
`.trim();

const imprint = `
**${BRAND}** is a service of:

${OWNER.legalName}  
Sole proprietorship ${OWNER_REGISTER}

Tax ID (NIP): ${OWNER.nip}

Register entry: search for NIP ${OWNER.nip} in the [CEIDG company search](${REGISTER_SEARCH_URL}) (Polish government site).

Email: ${CONTACT_EMAIL}
Website: ${DOMAIN}

## Responsible for content

${OWNER.legalName}, reachable at ${CONTACT_EMAIL}.

## Disputes

We are willing to take part in out-of-court consumer dispute resolution. Please write to us first at ${CONTACT_EMAIL} so we can resolve it directly.
`.trim();

export const legalDocs: Record<LegalDoc["slug"], LegalDoc> = {
  terms: {
    slug: "terms",
    title: "Terms of service",
    description: `The terms for ordering printed Christmas postcards from ${BRAND}: prices, content rules, delivery, refunds and the EU withdrawal exemption.`,
    updated: UPDATED,
    body: terms,
  },
  privacy: {
    slug: "privacy",
    title: "Privacy policy",
    description: `How ${BRAND} handles addresses, messages and payment data under the GDPR, which processors we use and how long we keep data.`,
    updated: UPDATED,
    body: privacy,
  },
  imprint: {
    slug: "imprint",
    title: "Imprint",
    description: `Who runs ${BRAND} and how to contact us.`,
    updated: UPDATED,
    body: imprint,
  },
};

export const { terms: termsDoc, privacy: privacyDoc, imprint: imprintDoc } = legalDocs;
