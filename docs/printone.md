# print.one integration

Send Christmas Postcard prints and mails cards through [print.one](https://print.one). print.one prints
every working day at 06:00 (Europe/Amsterdam) and hands the cards to PostNL. The code lives in
`src/server/fulfillment/`.

## How a card reaches print.one

print.one has no "upload a finished PDF" order type. Each order points at an HTML **template**, and
merge variables personalise it. We render our own full-bleed front and back images and pass them
in like this:

1. **Template (once per format).** On first use the adapter looks for a template named
   `scp-fullbleed-a6-v1` (or `scp-fullbleed-square-v1`) and creates it if it is missing. The front
   page is `<img src="{{{file front}}}">` and the back page is `<img src="{{{file back}}}">`. Both
   are stretched to the full page, bleed included. To pin a template you made yourself, set
   `PRINTONE_TEMPLATE_A6` / `PRINTONE_TEMPLATE_SQ15`.
2. **Files (per order).** The shared front and one back per recipient go to
   `POST /v2/customfiles`, normalised to print.one's exact canvas (see below). PNGs larger than 4 MB
   are sent as JPEG (quality 92, 4:4:4) to save account storage.
3. **Orders (one per recipient).** `POST /v2/orders` sends `templateId`, `finish`, the recipient
   address, `mergeVariables: { front, back }` and
   `billingId = scp-{mode}-{sha256(ref)[0:24]}`. The billing id is a hash, so the raw order
   reference never leaves our servers.

**Idempotency.** Before creating anything, the adapter looks up existing orders with
`GET /v2/orders?filter.billingId=$eq:<billingId>` and reuses them per recipient. Each create also
sends an `Idempotency-Key` header, which print.one honours for 24 h. If an earlier print.one order
failed, the adapter retries it with a fresh key. A cancelled order is never resubmitted.

## Endpoints used

| Purpose | Endpoint |
|---|---|
| Find or create the template | `GET /v2/templates?filter.name=$eq:…`, `POST /v2/templates` |
| Upload print files | `POST /v2/customfiles` (multipart field `file`, max 10 MB) |
| Find existing orders | `GET /v2/orders?filter.billingId=$eq:…` |
| Create an order | `POST /v2/orders` |
| Order status | `GET /v2/orders/{id}` |
| Cancel before printing | `POST /v2/orders/{id}/cancel` (412 = too late) |
| Address check | `POST /v3/address/validate` (fails open if unavailable) |
| Clean up old uploads | `GET /v2/customfiles`, `DELETE /v2/customfiles/{id}` |

Authentication uses the `x-api-key` header. Rate limit: 150 requests per 10 minutes per endpoint.
Order creation has no limit.

## Artwork requirements (print.one)

| Product | Canvas incl. 3 mm bleed (35 px) | Trim |
|---|---|---|
| A6 postcard (`POSTCARD_A6`) | 1819 × 1311 px, landscape | 148 × 105 mm |
| Square postcard (`POSTCARD_SQ15`) | 1819 × 1819 px | ~148 × 148 mm (print.one also says 146 mm) |

- Use RGB/sRGB, never CMYK. Use 300 dpi and any browser image format (we send PNG or JPEG).
- **Back, reserved zone:** print.one prints the postage, delivery address, return address and
  postal barcodes here. Leave it blank. Measured on print.one's guide images, with pixels on the
  bleed canvas:
  - A6: everything right of x = 1053 px at full height, **plus** a bottom strip y ≥ 1041 px from
    x = 131 px.
  - SQ15: everything right of x = 1051 px, **plus** a bottom strip y ≥ 1556 px from x = 95 px.
- A6 is always landscape at print.one. The adapter rotates portrait fronts 90° clockwise. Portrait
  backs are rejected, because the back must be laid out in landscape.

## Statuses

| print.one `status` | Our status |
|---|---|
| `order_created`, `order_pdf_queued`, `order_pdf_created`, `order_scheduled` | `submitted` |
| `order_pdf_delivered` | `printed` (posted the same working day) |
| `order_cancelled` | `cancelled` |
| `order_failed` | `failed` |

print.one does not report delivery, so `mailed` has to be inferred by time.

## Configuration

| Env var | Meaning |
|---|---|
| `PRINTONE_TEST_API_KEY` | Optional legacy key for tracking or cancelling previously dispatched test orders. New test submissions use the mock provider. |
| `PRINTONE_LIVE_API_KEY` | Live key. Used only when `LIVE_MODE_ENABLED=true`. |
| `PRINTONE_WEBHOOK_SECRET` | Webhook signing secret, from portal → Integrate → Webhooks. |
| `PRINTONE_TEMPLATE_A6`, `PRINTONE_TEMPLATE_SQ15` | Optional fixed template ids. |
| `PRINTONE_FINISH` | `GLOSSY` (default) or `MATTE`. |

## Webhook

In the print.one portal, go to **Integrate → Webhooks → Create webhook**. Set the URL to
`https://sendchristmaspostcard.com/api/fulfilment/webhook/printone` and choose the event
`order_status_update`.

print.one signs every call with the header `x-webhook-hmac-sha256`, which is
`base64(HMAC-SHA256(raw body, webhook secret))`. `printoneWebhookHandler(rawBody, headers)` checks
it in constant time and returns only `{ providerOrderId, status }` pairs.
