/**
 * The agent guide (/agents) as Markdown, so the page and its .md twin share one text.
 * Fenced code blocks must not contain blank lines (the renderer splits blocks on them).
 */
import { BRAND, LIMITS } from "@/core/constants";
import { CUTOFF_EXPLANATION, cutoffMarkdownTable } from "@/lib/display";
import { CURRENCY_RULE } from "@/core/currency";
import { PHOTO_SIZE_GUIDANCE } from "@/core/photo-size";
import { CUSTOM_ART_GUIDANCE, FRONT_CHOICE } from "@/lib/front-guidance";
import { SITE_URL } from "@/lib/site";

export const agentsIntro = `${BRAND} is built so an AI agent can finish a real order in about two minutes: no account, no CAPTCHA, no billing-country lock. Every surface talks to the same order system, so prices, dates and errors are identical everywhere.`;

export const agentsGuide = `
## How an order works

- **Front:** ${FRONT_CHOICE} Ready-made designs come from \`list_designs\`; upload a custom front with \`upload_photo\`.
- **Quote:** send the recipient countries, get the price per card, the order-by date and a delivery estimate. ${CURRENCY_RULE} Never ask the user to choose a currency.
- **Prepare:** send the design, message and addresses. You get a fixed price and preview images of the front and every back.
- **Pay:** give the human the Stripe payment link. The checkout page asks the payer for an email for the receipt (pass \`buyerEmail\` to fill it in) and can show the total in their own currency. Payment tools require \`confirm: true\` and a \`maxAmount\` at least equal to the total.
- **Track:** the order page and the status tool show progress per card, never names, addresses or messages.

Every write takes an explicit \`mode\`. There is no default. On sendchristmaspostcard.com send \`"live"\`: test mode is not available here. Nothing is charged until the person pays on the Stripe checkout page, and an order can be cancelled before printing.

## MCP server

Streamable HTTP at \`${SITE_URL}/mcp\`. Stateless and no authentication.

\`\`\`
claude mcp add --transport http postcards ${SITE_URL}/mcp
\`\`\`

Tools: \`list_designs\`, \`upload_photo\`, \`quote_postcard\`, \`prepare_postcard\`, \`get_checkout_link\`, \`get_order_status\`, \`cancel_order\`, plus \`pay_with_mpp\` when machine payments are enabled. Each has an output schema and structured errors. The server card is at [/.well-known/mcp/server-card.json](/.well-known/mcp/server-card.json).

Listed in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.sendchristmaspostcard%2Fpostcards/versions/latest) as \`com.sendchristmaspostcard/postcards\` and on [Glama](https://glama.ai/mcp/connectors/com.sendchristmaspostcard/postcards).

## REST API

JSON under \`${SITE_URL}/api/v1\`, described by [OpenAPI 3.1](/openapi.json). Errors are RFC 9457 problem+json with \`code\`, \`message\`, \`hint\`, \`retryable\` and \`field\`. Send an \`Idempotency-Key\` header with every POST.

\`\`\`
curl -s ${SITE_URL}/api/v1/quotes \\
  -H 'content-type: application/json' \\
  -d '{"countries":["DE","US"]}'
\`\`\`

## Order-by dates

Order by 23:59 Europe/Warsaw on the listed date for likely delivery before Christmas. ${CUTOFF_EXPLANATION}

${cutoffMarkdownTable()}

## On this website

Browser agents can use the order form directly: every field has a label and a stable \`name\`, the pages are rendered on the server and there is no bot check. Where the browser supports WebMCP, the same tools are registered on the page.

## For language models

- [/llms.txt](/llms.txt) is a short guide to the site, and every page has a Markdown version.
- Prices and dates are in [/pricing.md](/pricing.md).

## Limits

- Up to ${LIMITS.maxRecipients} recipients per order, the same card for each, with an optional message per recipient.
- Messages up to ${LIMITS.maxMessageChars} characters, sign-off line up to ${LIMITS.maxFromChars}.
- Photo uploads up to ${LIMITS.maxUploadBytes / 1024 / 1024} MB (JPEG, PNG, WebP or HEIC).
- ${PHOTO_SIZE_GUIDANCE}
- ${CUSTOM_ART_GUIDANCE}
- Requests are rate-limited. A \`429\` comes with \`Retry-After\`.
`.trim();
