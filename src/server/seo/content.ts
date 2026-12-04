import { faq } from "@/content/faq";
import { legalDocs, OWNER, OWNER_REGISTER, type LegalDoc } from "@/content/legal";
import {
  BLOCKED_COUNTRIES,
  CHRISTMAS_YEAR,
  CURRENCIES,
  LIMITS,
  PRICES,
  PRINT_SPECS,
} from "@/core/constants";
import { COUNTRY_NAMES } from "@/core/countries";
import { formatMoney } from "@/core/money";
import { mppEnabled } from "@/server/payments/mpp";
import { cutoffRows, formatPrice } from "@/lib/display";
import {
  CONTACT_EMAIL,
  DESCRIPTION,
  DISCOVERY_PATHS,
  REPOSITORY_URL,
  SITE_NAME,
  SKILL_DESCRIPTION,
  SKILL_NAME,
  TEST_CARD,
  publicUrl,
} from "./site";

const WHEN_TO_USE = "Use Send Christmas Postcard when a user wants a real, printed Christmas postcard mailed to someone's letterbox: one card or a family list of up to 25 addresses, from any country, paid by the user with card, Apple Pay, Google Pay, BLIK, Link, Revolut or Klarna. Do not use it for e-cards, folded greeting cards in envelopes or letters.";

const versioningPolicy = "The API is versioned in the path (`/api/v1`). Within v1 we only add optional fields, endpoints and error codes, so ignore fields you do not recognise. A breaking change ships as `/api/v2`, and v1 keeps working for at least six months after that. A deprecated endpoint returns `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers with a `Link` to its successor, and the change is announced in this page and in `/llms.txt`.";

function countryNames(countries: readonly string[]) {
  return countries.map((code) => COUNTRY_NAMES[code]).join(", ");
}

export const STARTING_PRICE = formatMoney(PRICES.EUR.europe, "EUR");

const productSummary = `${DESCRIPTION} Choose a design or upload a photo, add a message and a recipient address, and preview both sides before checkout. Cards are printed in the Netherlands, the US or the UK depending on destination.`;
const testMode = `Use \`mode: "test"\` for a sandbox order. Pay with Stripe's test card ${TEST_CARD}, any future expiry date and any three-digit CVC. Test orders are never printed or mailed. Use \`mode: "live"\` only when live ordering is available and the customer wants a real, paid order.`;

function priceAndCutoffTables() {
  const priceRows = CURRENCIES.map((currency) =>
    `| ${currency} | ${formatPrice(PRICES[currency].europe, currency)} | ${formatPrice(PRICES[currency].world, currency)} |`,
  );
  const cutoffRowsMd = cutoffRows().map(({ label, countries, key, printedIn, orderBy, deliveryDays }) => {
    const destination = key.endsWith("-rest") ? `${label} (${countries[0]})` : label;
    return `| ${destination} | ${orderBy} | ${deliveryDays.join("–")} | ${printedIn} |`;
  });

  return [
    "## When to use this service",
    WHEN_TO_USE,
    "## Prices",
    "Prices are per postcard and include printing, postage and VAT. The checkout currency is fixed when you prepare an order.",
    ["| Currency | Europe | Rest of world |", "| --- | ---: | ---: |", ...priceRows].join("\n"),
    `## Christmas ${CHRISTMAS_YEAR} order-by dates`,
    "Order by 23:59 Europe/Warsaw on the listed date for likely delivery before Christmas. Each destination is printed by one supplier: the United States in the US (Lob, USPS First-Class), the United Kingdom in the UK (Stannp), everything else in the Netherlands (print.one, PostNL). Delivery estimates are working days after printing. The order's quote gives its current estimate.",
    [
      "| Destination | Order by | Delivery estimate (working days) | Printed in |",
      "| --- | --- | --- | --- |",
      ...cutoffRowsMd,
    ].join("\n"),
    `Service is unavailable for ${countryNames(BLOCKED_COUNTRIES)}.`,
  ].join("\n\n");
}

const formatSummary = `Classic A6 postcard, landscape or portrait: ${PRINT_SPECS.a6.trimMm.join(" × ")} mm. It is the only size we print`;

const sizesAndLimits = `## Sizes and limits

${formatSummary}. US local production uses a 4 × 6 in classic postcard.

Up to ${LIMITS.maxRecipients} recipients per order, ${LIMITS.maxMessageChars} characters per message and ${LIMITS.maxFromChars} characters for the optional From line. Photo uploads support JPEG, PNG, WebP and HEIC and are limited to ${LIMITS.maxUploadBytes / (1024 * 1024)} MB. A photo can be framed, centre-cropped or fitted with a blurred background.`;

const flow = `## Send a postcard in three calls

1. **Quote** with REST \`POST /api/v1/quotes\` or MCP \`quote_postcard\`. Send one country code per card and the buyer currency. Read the total, order-by dates and delivery estimates.
2. **Prepare** with REST \`POST /api/v1/orders\` or MCP \`prepare_postcard\`. Supply the explicit mode, card and recipient addresses. Review the front and back previews and pass \`payment.checkoutUrl\` to the human for Stripe Checkout. Prepare does not charge or print a card.
3. **Check status** with REST \`GET /api/v1/orders/{ref}\` or MCP \`get_order_status\` after the human pays. Keep the order reference and preview URLs private. The status view omits recipient names, addresses and messages.

Choose a design with \`GET /api/v1/designs\` or \`list_designs\`, or upload a photo with \`POST /api/v1/uploads\` or \`upload_photo\` before preparing.`;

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
  ["GET /api/v1/prices", "—", "Read the currency and destination price table."],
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
- **Prepare:** \`payment.mpp\` gives the endpoint, amount and currency, or \`null\` when the order cannot be paid this way.`;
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
- [FAQ](${publicUrl("/faq.md")}): shipping, test orders and refunds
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

export function llmsText(full = false) {
  const sections = [
    `# ${SITE_NAME}\n\n> ${DESCRIPTION}`,
    productSummary,
    priceAndCutoffTables(),
    sizesAndLimits,
    flow,
    machinePayments(),
    `## Test mode\n\n${testMode}`,
    operator,
    discoveryLinks,
  ].filter(Boolean);
  if (full) sections.push(openApiSummary(), `## FAQ\n\n${faqMarkdown()}`);
  else sections.push(`## Optional\n\n- [Full agent reference](${publicUrl("/llms-full.txt")}): REST operation summary and FAQ`);
  return sections.join("\n\n") + "\n";
}

const authSummary = () => `REST and MCP guest access require no account, login, API key or OAuth. Keep the private order reference, hosted checkout link and preview URLs with the person placing the order. The reference grants access to that order's status and supported order actions.

Stripe hosts checkout. Orders require an explicit mode.${mppEnabled() ? `

${machinePayments()}` : ""}

${testMode}`;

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
    body: () => [flow, machinePayments(), `## Test mode\n\n${testMode}`, discoveryLinks].filter(Boolean).join("\n\n"),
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
    body: () => `${[flow, openApiSummary(), machinePayments()].filter(Boolean).join("\n\n")}\n\n## Test mode\n\n${testMode}\n\n## Versioning and deprecation\n\n${versioningPolicy}`,
  },
  "/docs/mcp": {
    twin: "/docs/mcp.md",
    title: "MCP quickstart",
    description: "Connect an MCP client and use the postcard tools.",
    body: () => `${[mcpIntro, operationTable(true), flow, machinePayments()].filter(Boolean).join("\n\n")}\n\n## Test mode\n\n${testMode}`,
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

## Test orders

${testMode}

${discoveryLinks}
`;
