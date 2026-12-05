---
name: send-christmas-postcard
description: Quote, prepare and track printed Christmas postcards with REST or MCP.
---

# Send Christmas Postcard

## When to use

Use Send Christmas Postcard when a user wants a real, printed Christmas postcard mailed to someone's letterbox: one card or a family list of up to 25 addresses, from any country, paid by the user with card, Apple Pay, Google Pay, BLIK, Link, Revolut or Klarna. Do not use it for e-cards, folded greeting cards in envelopes or letters.

## Send a postcard in three calls

1. **Quote** with REST `POST /api/v1/quotes` or MCP `quote_postcard`. Send one country code per card. The currency follows the destinations: USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR. Read the total, order-by dates and delivery estimates.
2. **Prepare** with REST `POST /api/v1/orders` or MCP `prepare_postcard`. Supply the explicit mode, card and recipient addresses. Review the front and back previews and pass `payment.checkoutUrl` to the human for Stripe Checkout. Prepare does not charge or print a card.
3. **Check status** with REST `GET /api/v1/orders/{ref}` or MCP `get_order_status` after the human pays. Keep the order reference and preview URLs private. The status view omits recipient names, addresses and messages.

Before choosing the front, offer the user both options: one of the ready-made designs, or a custom front from their own photo or an image you create for them, if you can generate images. Ready-made designs come from `GET /api/v1/designs` or `list_designs`. Upload a custom front with `POST /api/v1/uploads` or `upload_photo` before preparing.

A photo front prints the photo edge to edge, centre-cropped, with no frame or caption unless you set `fit` or `greetingLang`. Ideal photo size: 1819 × 1311 px for landscape or 1311 × 1819 px for portrait (A6 at 300 dpi, including a 35 px edge that is trimmed off). Other shapes are centre-cropped to fill the card; use fit "full" or a frame to keep the whole photo.

To create a front image: the card is A6 (148 × 105 mm), or the American 4 × 6 in (152 × 102 mm) for cards to the US. Make flat artwork that fills a 1819 × 1311 px landscape or 1311 × 1819 px portrait canvas, with text, faces and key details at least 130 px from every edge: the edge is trimmed off, and US cards are cropped a little more. Leave out borders, card mock-ups, stamps and addresses, and check any lettering for spelling. If your image tool cannot make that size, use the closest shape it offers, such as 4:3 or 3:2; the image is centre-cropped to fill the card.

The checkout page asks the payer for an email for the receipt; pass `buyerEmail` when preparing to fill it in. Stripe can show the payer the total converted into their own currency; the order amount and currency do not change.

## Confirm details

Ask for missing address fields. Confirm the recipient, design or photo, message and mode with the user before preparing. Review the back preview for each recipient before handing over the hosted checkout link. Keep references and signed previews private.

## Order-by dates

Order by 23:59 Europe/Warsaw on the listed date for likely delivery before Christmas. Each destination is printed by one supplier, so order-by dates differ by destination: the United States in the US (Lob, USPS First-Class), the United Kingdom in the UK (Stannp), everything else in the Netherlands (print.one, PostNL).

| Destination | Order by | Delivery estimate (working days) | Printed in |
| --- | --- | --- | --- |
| Netherlands | 2026-12-20 | 1–2 | the Netherlands |
| Belgium, Luxembourg, Germany & Ireland | 2026-12-16 | 2–4 | the Netherlands |
| United Kingdom | 2026-12-16 | 3–5 | the UK |
| Switzerland & Austria | 2026-12-15 | 2–4 | the Netherlands |
| Rest of Europe (Every other EU and EEA country, plus the rest of geographic Europe) | 2026-12-15 | 3–6 | the Netherlands |
| United States | 2026-12-11 | 5–7 | the US |
| Rest of the world (Canada, Australia, New Zealand and every other destination not listed above) | 2026-12-08 | 5–14 | the Netherlands |

## Live orders

Every order on sendchristmaspostcard.com is a live order: send `mode: "live"`. Test mode is not available here. Nothing is charged until the person pays on the Stripe checkout page, and an order can be cancelled before printing.

## Links

- [OpenAPI 3.1](https://sendchristmaspostcard.com/openapi.json): REST endpoints and schemas
- [MCP Streamable HTTP endpoint](https://sendchristmaspostcard.com/mcp): guest tool access
- [Agent quickstart](https://sendchristmaspostcard.com/agents.md): REST and MCP workflow
- [Pricing and Christmas cutoffs](https://sendchristmaspostcard.com/pricing.md): VAT-inclusive prices and delivery estimates
- [Authentication](https://sendchristmaspostcard.com/auth.md): guest access and payment
- [FAQ](https://sendchristmaspostcard.com/faq.md): shipping and refunds
- [Agent skill](https://sendchristmaspostcard.com/.well-known/agent-skills/send-christmas-postcard/SKILL.md): instructions for preparing a postcard
- [API catalog](https://sendchristmaspostcard.com/.well-known/api-catalog): machine-readable endpoint index
- [GitHub](https://github.com/rtsy0/sendchristmaspostcard): source and client configuration examples
- [Contact](mailto:hello@sendchristmaspostcard.com): customer support
