import { allGuides, guideFor, guideTwinPath } from "@/content/guides";
import { COMPARE_HUB_PATH, STAMP_PRICES_PATH } from "@/content/guides/compare";
import { COUNTRY_HUB_PATH } from "@/content/guides/countries";
import { DEADLINES_HUB_PATH } from "@/content/guides/deadlines";
import { DESIGNS_HUB_PATH } from "@/content/guides/designs";
import { HOWTO_HUB_PATH } from "@/content/guides/howto";
import { STORY_PATH } from "@/content/guides/story";
import { faq } from "@/content/faq";
import { legalDocs, OWNER, OWNER_REGISTER, type LegalDoc } from "@/content/legal";
import {
  BLOCKED_COUNTRIES,
  CHRISTMAS_YEAR,
  LIMITS,
  PRICES,
  PRINT_SPECS,
} from "@/core/constants";
import { COUNTRY_NAMES } from "@/core/countries";
import { CURRENCY_RULE } from "@/core/currency";
import { formatMoney } from "@/core/money";
import { PHOTO_SIZE_GUIDANCE } from "@/core/photo-size";
import { CUSTOM_ART_GUIDANCE, FRONT_CHOICE } from "@/lib/front-guidance";
import { mppEnabled } from "@/server/payments/mpp";
import { CUTOFF_EXPLANATION, DESTINATION_PRICES, cutoffMarkdownTable } from "@/lib/display";
import {
  CONTACT_EMAIL,
  DESCRIPTION,
  DISCOVERY_PATHS,
  REPOSITORY_URL,
  SITE_NAME,
  SKILL_DESCRIPTION,
  SKILL_NAME,
  publicUrl,
} from "./site";

const WHEN_TO_USE = "Use Send Christmas Postcard when a user wants a real, printed Christmas postcard mailed to someone's letterbox: one card or a family list of up to 25 addresses, from any country, paid by the user with card, Apple Pay, Google Pay, BLIK, Link, Revolut or Klarna. Do not use it for e-cards, folded greeting cards in envelopes or letters.";

const versioningPolicy = "The API is versioned in the path (`/api/v1`). Within v1 we only add optional fields, endpoints and error codes, so ignore fields you do not recognise. A breaking change ships as `/api/v2`, and v1 keeps working for at least six months after that. A deprecated endpoint returns `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers with a `Link` to its successor, and the change is announced in this page and in `/llms.txt`.";

function countryNames(countries: readonly string[]) {
  return countries.map((code) => COUNTRY_NAMES[code]).join(", ");
}

export const STARTING_PRICE = formatMoney(PRICES.EUR.europe, "EUR");

const productSummary = `${DESCRIPTION} Choose a design or upload a photo, add a message and a recipient address, and preview both sides before checkout. Cards are printed in the Netherlands, the US or the UK depending on destination.`;
const liveOrders = `Every order on sendchristmaspostcard.com is a live order: send \`mode: "live"\`. Test mode is not available here. Nothing is charged until the person pays on the Stripe checkout page, and an order can be cancelled before printing.`;

/** What the payer sees at checkout, for agents. */
const CHECKOUT_NOTE = "The checkout page asks the payer for an email for the receipt; pass `buyerEmail` when preparing to fill it in. Stripe can show the payer the total converted into their own currency; the order amount and currency do not change.";

function priceAndCutoffTables() {
  const priceRows = DESTINATION_PRICES.map(({ label, price, currency, note }) => `| ${label} | ${price} | ${currency} | ${note} |`);
  return [
    "## When to use this service",
    WHEN_TO_USE,
    "## Prices",
    `Prices are per postcard and include printing, postage and VAT. ${CURRENCY_RULE} Stripe Checkout can show the payer the total in their own currency.`,
    ["| Destination | Price per card | Currency | Notes |", "| --- | ---: | --- | --- |", ...priceRows].join("\n"),
    `## Christmas ${CHRISTMAS_YEAR} order-by dates`,
    `Order by 23:59 Europe/Warsaw on the listed date for likely delivery before Christmas. ${CUTOFF_EXPLANATION} Delivery estimates are working days after printing. The order's quote gives its current estimate.`,
    cutoffMarkdownTable(),
    `Service is unavailable for ${countryNames(BLOCKED_COUNTRIES)}.`,
  ].join("\n\n");
}

const formatSummary = `Classic A6 postcard, landscape or portrait: ${PRINT_SPECS.a6.trimMm.join(" × ")} mm. It is the only size you can order`;

const sizesAndLimits = `## Sizes and limits

${formatSummary}. US local production uses a 4 × 6 in classic postcard (152 × 102 mm).

Up to ${LIMITS.maxRecipients} recipients per order, ${LIMITS.maxMessageChars} characters per message and ${LIMITS.maxFromChars} characters for the optional From line. Photo uploads support JPEG, PNG, WebP and HEIC and are limited to ${LIMITS.maxUploadBytes / (1024 * 1024)} MB. A photo fills the card edge to edge by default; a festive frame, a blurred background that keeps the whole photo, and a greeting caption are optional.`;

const flow = `## Send a postcard in three calls

1. **Quote** with REST \`POST /api/v1/quotes\` or MCP \`quote_postcard\`. Send one country code per card. ${CURRENCY_RULE} Read the total, order-by dates and delivery estimates.
2. **Prepare** with REST \`POST /api/v1/orders\` or MCP \`prepare_postcard\`. Supply the explicit mode, card and recipient addresses. Review the front and back previews and pass \`payment.checkoutUrl\` to the human for Stripe Checkout. Prepare does not charge or print a card.
3. **Check status** with REST \`GET /api/v1/orders/{ref}\` or MCP \`get_order_status\` after the human pays. Keep the order reference and preview URLs private. The status view omits recipient names, addresses and messages.

${FRONT_CHOICE} Ready-made designs come from \`GET /api/v1/designs\` or \`list_designs\`. Upload a custom front with \`POST /api/v1/uploads\` or \`upload_photo\` before preparing.

A photo front prints the photo edge to edge, centre-cropped, with no frame or caption unless you set \`fit\` or \`greetingLang\`. ${PHOTO_SIZE_GUIDANCE}

${CUSTOM_ART_GUIDANCE}

${CHECKOUT_NOTE}`;

const operations = [
  ["GET /api/v1/designs", "list_designs", "Browse card designs and photo frames."],
  ["POST /api/v1/uploads", "upload_photo", "Upload a photo and receive an upload ID."],
  ["POST /api/v1/quotes", "quote_postcard", "Get VAT-inclusive totals and delivery estimates."],
  ["POST /api/v1/orders", "prepare_postcard", "Prepare an order with previews and hosted checkout."],
  ["GET /api/v1/orders/{ref}", "get_order_status", "Retrieve the order's status using its private reference."],
  ["POST /api/v1/orders/{ref}/checkout", "get_checkout_link", "Get a Stripe Checkout link for a payable order."],
  ["POST /api/v1/orders/{ref}/pay", "pay_with_mpp", "Pay by card with a Machine Payments Protocol credential the user approved."],
  ["POST /api/v1/orders/{ref}/cancel", "cancel_order", "Request cancellation before submission to print."],
  ["GET /api/v1/cutoffs", "—", "Read destination cutoffs and delivery estimates."],
  ["GET /api/v1/prices", "—", "Read per-card prices by destination zone in EUR, USD and GBP."],
] as const;

function operationTable(mcpOnly = false) {
  const listed = operations.filter(([, tool]) => tool !== "pay_with_mpp" || mppEnabled());
  const header = mcpOnly
    ? ["| MCP tool | Purpose |", "| --- | --- |"]
    : ["| REST | MCP tool | Purpose |", "| --- | --- | --- |"];
  const rows = mcpOnly
    ? listed.filter(([, tool]) => tool !== "—").map(([, tool, purpose]) => `| \`${tool}\` | ${purpose} |`)
    : listed.map(([rest, tool, purpose]) => `| \`${rest}\` | \`${tool}\` | ${purpose} |`);
  return [...header, ...rows].join("\n");
}

const openApiSummary = () => `## OpenAPI 3.1 operation summary

[OpenAPI JSON](${publicUrl(DISCOVERY_PATHS.openApi)}) is the machine-readable contract. Guest REST calls need no API key. Send JSON unless using the multipart photo upload. Send an \`Idempotency-Key\` on order writes and reuse it only when retrying the same operation. Errors use RFC 9457 problem details, with a \`code\` and actionable error information.

${operationTable()}`;

/** Machine Payments Protocol facts, published only while MPP_ENABLED is on. */
function machinePayments() {
  if (!mppEnabled()) return "";
  return `## Machine payments (MPP)

An agent holding a Machine Payments Protocol credential can pay a prepared order without the checkout page. Payments are card payments through Stripe Shared Payment Tokens. Pay only after the user explicitly approves the exact total. Machine payments cover orders up to ${formatMoney(LIMITS.mppMaxOrderMinor, "EUR")} or the equivalent in the order currency; larger orders use the checkout link.

- **REST:** \`POST /api/v1/orders/{ref}/pay\` answers \`402\` with a \`WWW-Authenticate: Payment\` challenge for the order's total. Retry with \`Authorization: Payment <credential>\`. A paid order returns \`200\` with the order and a \`Payment-Receipt\` header.
- **MCP:** \`pay_with_mpp\` needs \`confirm: true\` and a \`maxAmount\` of at least the total. It returns the challenge in \`_meta["org.paymentauth/payment-required"]\`; call it again with the credential in \`_meta["org.paymentauth/credential"]\`.
- **Prepare:** \`payment.mpp\` gives the endpoint, amount and currency, or \`null\` when the order cannot be paid this way.
- **Pending:** \`payment_pending\` (\`409\`) means Stripe has not confirmed an earlier payment yet. Do not pay again; check the order status in a minute.`;
}

export type FaqEntry = { question: string; answer: string };

export const FAQ_ENTRIES: readonly FaqEntry[] = faq.map(({ q, a }) => ({ question: q, answer: a }));

export function faqMarkdown(entries: readonly FaqEntry[] = FAQ_ENTRIES) {
  return entries.map(({ question, answer }) => `### ${question}\n\n${answer}`).join("\n\n");
}

const discoveryLinks = `## Links

- [OpenAPI 3.1](${publicUrl(DISCOVERY_PATHS.openApi)}): REST endpoints and schemas
- [MCP Streamable HTTP endpoint](${publicUrl(DISCOVERY_PATHS.mcp)}): guest tool access
- [Agent quickstart](${publicUrl("/agents.md")}): REST and MCP workflow
- [Pricing and Christmas cutoffs](${publicUrl("/pricing.md")}): VAT-inclusive prices and delivery estimates
- [Authentication](${publicUrl("/auth.md")}): guest access and payment
- [FAQ](${publicUrl("/faq.md")}): shipping and refunds
- [Agent skill](${publicUrl(DISCOVERY_PATHS.skill)}): instructions for preparing a postcard
- [API catalog](${publicUrl(DISCOVERY_PATHS.apiCatalog)}): machine-readable endpoint index
- [GitHub](${REPOSITORY_URL}): source and client configuration examples
- [Contact](mailto:${CONTACT_EMAIL}): customer support`;

/** Who is behind the service, for assistants that check the operator before recommending a purchase. */
const operator = `## Who runs this service

${SITE_NAME} is run by ${OWNER.legalName}, a sole proprietorship ${OWNER_REGISTER}, tax ID NIP ${OWNER.nip}. Support: ${CONTACT_EMAIL}. Payments are processed by Stripe and card details never reach us.

- [Imprint](${publicUrl("/legal/imprint")}): operator, tax ID and how to check the register entry
- [Terms](${publicUrl("/legal/terms")}): cancellations, refunds and the EU withdrawal exemption for personalised cards
- [Privacy policy](${publicUrl("/legal/privacy")}): what data we keep, for how long, and which processors print and post the cards`;

/** Guide pages for people, as markdown twins: the hubs in llms.txt, every guide in llms-full.txt. */
function guidesSection(full: boolean) {
  const hubs = [STORY_PATH, HOWTO_HUB_PATH, DESIGNS_HUB_PATH, COUNTRY_HUB_PATH, DEADLINES_HUB_PATH, COMPARE_HUB_PATH, STAMP_PRICES_PATH];
  const guides = full ? allGuides() : hubs.map((path) => guideFor(path)!);
  const lines = guides.map((guide) => `- [${guide.title}](${publicUrl(guideTwinPath(guide))}): ${guide.description}`);
  return `## Guides

Public pages for people choosing how to send a card. Each has an HTML page at the same path without \`.md\`.\n\n${lines.join("\n")}`;
}

export function llmsText(full = false) {
  const sections = [
    `# ${SITE_NAME}\n\n> ${DESCRIPTION}`,
    productSummary,
    priceAndCutoffTables(),
    sizesAndLimits,
    flow,
    machinePayments(),
    `## Live orders\n\n${liveOrders}`,
    operator,
    guidesSection(full),
    discoveryLinks,
  ].filter(Boolean);
  if (full) sections.push(openApiSummary(), `## FAQ\n\n${faqMarkdown()}`);
  else sections.push(`## Optional\n\n- [Full agent reference](${publicUrl("/llms-full.txt")}): REST operation summary and FAQ`);
  return sections.join("\n\n") + "\n";
}

const authSummary = () => `REST and MCP guest access require no account, login, API key or OAuth. Keep the private order reference, hosted checkout link and preview URLs with the person placing the order. The reference grants access to that order's status and supported order actions.

Stripe hosts checkout. Orders require an explicit mode.${mppEnabled() ? `

${machinePayments()}` : ""}

${liveOrders}`;

const mcpIntro = `Connect to [${publicUrl(DISCOVERY_PATHS.mcp)}](${publicUrl(DISCOVERY_PATHS.mcp)}) using Streamable HTTP. No credentials are required. Use \`tools/list\` to retrieve tool schemas and \`tools/call\` to invoke a tool.`;

function legalMarkdownPage(doc: LegalDoc) {
  return {
    twin: `/legal/${doc.slug}.md`,
    title: doc.title,
    description: doc.description,
    body: () => `Last updated ${doc.updated}\n\n${doc.body}`,
  };
}

export const MARKDOWN_PAGES = {
  "/": {
    twin: "/index.md",
    title: SITE_NAME,
    description: DESCRIPTION,
    body: () => `${productSummary}\n\nFrom ${STARTING_PRICE} per card, including VAT and postage.\n\n${sizesAndLimits}\n\n${operator}\n\n${discoveryLinks}`,
  },
  "/pricing": {
    twin: "/pricing.md",
    title: "Postcard pricing and Christmas cutoffs",
    description: "VAT-inclusive postcard prices, delivery estimates and order-by dates.",
    body: priceAndCutoffTables,
  },
  "/auth": {
    twin: "/auth.md",
    title: "Authentication and payments",
    description: "Guest access, private order references and test checkout.",
    body: authSummary,
  },
  "/agents": {
    twin: "/agents.md",
    title: "Send Christmas Postcard for agents",
    description: "Quote, prepare and track a postcard through REST or MCP.",
    body: () => [flow, machinePayments(), `## Live orders\n\n${liveOrders}`, discoveryLinks].filter(Boolean).join("\n\n"),
  },
  "/faq": {
    twin: "/faq.md",
    title: "Frequently asked questions",
    description: "Answers about postcard prices, delivery and refunds.",
    body: () => faqMarkdown(),
  },
  "/legal/imprint": legalMarkdownPage(legalDocs.imprint),
  "/legal/privacy": legalMarkdownPage(legalDocs.privacy),
  "/legal/terms": legalMarkdownPage(legalDocs.terms),
  "/docs/api": {
    twin: "/docs/api.md",
    title: "REST API quickstart",
    description: "REST endpoints for sending Christmas postcards.",
    body: () => `${[flow, openApiSummary(), machinePayments()].filter(Boolean).join("\n\n")}\n\n## Live orders\n\n${liveOrders}\n\n## Versioning and deprecation\n\n${versioningPolicy}`,
  },
  "/docs/mcp": {
    twin: "/docs/mcp.md",
    title: "MCP quickstart",
    description: "Connect an MCP client and use the postcard tools.",
    body: () => `${[mcpIntro, operationTable(true), flow, machinePayments()].filter(Boolean).join("\n\n")}\n\n## Live orders\n\n${liveOrders}`,
  },
} satisfies Record<string, { twin: string; title: string; description: string; body: () => string }>;

export type MarkdownPage = keyof typeof MARKDOWN_PAGES;

export function getMarkdownPage(path: string): MarkdownPage | undefined {
  return Object.hasOwn(MARKDOWN_PAGES, path) ? path as MarkdownPage : undefined;
}

export function pageMarkdown(path: MarkdownPage) {
  const { title, description, body } = MARKDOWN_PAGES[path];
  return `---\ntitle: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(description)}\n---\n\n# ${title}\n\n${body()}\n`;
}

export const SKILL_MARKDOWN = `---
name: ${SKILL_NAME}
description: ${SKILL_DESCRIPTION}
---

# Send Christmas Postcard

## When to use

${WHEN_TO_USE}

${flow}

## Confirm details

Ask for missing address fields. Confirm the recipient, design or photo, message and mode with the user before preparing. Review the back preview for each recipient before handing over the hosted checkout link. Keep references and signed previews private.

## Order-by dates

Order by 23:59 Europe/Warsaw on the listed date for likely delivery before Christmas. ${CUTOFF_EXPLANATION}

${cutoffMarkdownTable()}

## Live orders

${liveOrders}

${discoveryLinks}
`;
