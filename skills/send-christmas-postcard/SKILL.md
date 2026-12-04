---
name: send-christmas-postcard
description: Quote, prepare and track printed Christmas postcards with REST or MCP.
---

# Send Christmas Postcard

## When to use

Use Send Christmas Postcard when a user wants a real, printed Christmas postcard mailed to someone's letterbox: one card or a family list of up to 25 addresses, from any country, paid by the user with card, Apple Pay, Google Pay, BLIK, Link, Revolut or Klarna. Do not use it for e-cards, folded greeting cards in envelopes or letters.

## Send a postcard in three calls

1. **Quote** with REST `POST /api/v1/quotes` or MCP `quote_postcard`. Send one country code per card and the buyer currency. Read the total, order-by dates and delivery estimates.
2. **Prepare** with REST `POST /api/v1/orders` or MCP `prepare_postcard`. Supply the explicit mode, card and recipient addresses. Review the front and back previews and pass `payment.checkoutUrl` to the human for Stripe Checkout. Prepare does not charge or print a card.
3. **Check status** with REST `GET /api/v1/orders/{ref}` or MCP `get_order_status` after the human pays. Keep the order reference and preview URLs private. The status view omits recipient names, addresses and messages.

Choose a design with `GET /api/v1/designs` or `list_designs`, or upload a photo with `POST /api/v1/uploads` or `upload_photo` before preparing.

A photo front prints the photo edge to edge, centre-cropped, with no frame or caption unless you set `fit` or `greetingLang`. Ideal photo size: 1819 × 1311 px for landscape or 1311 × 1819 px for portrait (A6 at 300 dpi, including a 35 px edge that is trimmed off). Other shapes are centre-cropped to fill the card; use fit "full" or a frame to keep the whole photo.

## Confirm details

Ask for missing address fields. Confirm the recipient, design or photo, message and mode with the user before preparing. Review the back preview for each recipient before handing over the hosted checkout link. Keep references and signed previews private.

## Test orders

Use `mode: "test"` for a sandbox order. Pay with Stripe's test card 4242 4242 4242 4242, any future expiry date and any three-digit CVC. Test orders are never printed or mailed. Use `mode: "live"` only when live ordering is available and the customer wants a real, paid order.

## Links

- [OpenAPI 3.1](https://sendchristmaspostcard.com/openapi.json): REST endpoints and schemas
- [MCP Streamable HTTP endpoint](https://sendchristmaspostcard.com/mcp): guest tool access
- [Agent quickstart](https://sendchristmaspostcard.com/agents.md): REST and MCP workflow
- [Pricing and Christmas cutoffs](https://sendchristmaspostcard.com/pricing.md): VAT-inclusive prices and delivery estimates
- [Authentication](https://sendchristmaspostcard.com/auth.md): guest access and payment
- [FAQ](https://sendchristmaspostcard.com/faq.md): shipping, test orders and refunds
- [Agent skill](https://sendchristmaspostcard.com/.well-known/agent-skills/send-christmas-postcard/SKILL.md): instructions for preparing a postcard
- [API catalog](https://sendchristmaspostcard.com/.well-known/api-catalog): machine-readable endpoint index
- [GitHub](https://github.com/rtsy0/sendchristmaspostcard): source and client configuration examples
- [Contact](mailto:hello@sendchristmaspostcard.com): customer support
