# print.one integration

Send Christmas Postcard prints and mails cards through [print.one](https://print.one). print.one prints
every working day at 06:00 (Europe/Amsterdam) and hands the cards to PostNL. The code lives in
`src/server/fulfillment/`.

## How a card reaches print.one (API v3)

Our account can only use print.one's v3 API; every v2 call answers 403 "Legacy API access not allowed".
v3 is **campaign based**, and campaigns can only be created in the portal. A campaign has one product,
finish and design per destination (`NETHERLANDS`, `GERMANY`, `INTERNATIONAL`), so we use one campaign
per print.one product: `PRINTONE_CAMPAIGN_A6` (`POSTCARD_A6`) and `PRINTONE_CAMPAIGN_SQUARE`
(`POSTCARD_SQ15`). Portrait A6 cards share the A6 campaign: the adapter rotates their front onto
print.one's landscape canvas.

Each campaign's design is a fixed full-bleed frame. Its front page is
`<img src="{{{file front}}}">` and its back page is `<img src="{{{file back}}}">`, both stretched to the
full page, bleed included. For every card the adapter:

1. **Uploads the files.** The card's own front and back go to `POST /v3/custom-files`, normalised to
   print.one's exact canvas (see below). PNGs larger than 4 MB are sent as JPEG (quality 92, 4:4:4) to
   save account storage. Names are `scp-{sha256(ref)[0:24]}-{index}-{front|back}-{contentHash}.{ext}`,
   so the raw order reference never leaves our servers.
2. **Adds a campaign item.** `POST /v3/campaigns/{campaignId}/items` with the recipient,
   `draft: false` and `mergeVariables: { front, back, scpFiles }`. `front` and `back` are the uploaded
   file names; `scpFiles` lists the two file ids so that they can be deleted later (v3 cannot list
   custom files). The item then waits for the campaign's next send date.

We store `providerOrderId = {campaignId}:{itemId}`, because every item endpoint needs both ids.

**Why custom files and not image URLs.** A merge variable could also carry an image URL that print.one
fetches while rendering. Our print files are private, and print.one renders a continuous campaign's
mailing days after the item is added. A URL would have to be public, long-lived and always reachable,
and a failed fetch fails the render. Custom files keep the artwork inside print.one.

**Idempotency.** An item has no reference field we can set (`billingId` is campaign wide) and the item
list can only be filtered by fields like `createdAt`. The reference is therefore the back file name,
which is a merge variable the design needs anyway. Before creating, the adapter lists the campaign's
non-draft items created in the last 25 hours and reuses any item whose back file name carries this
order's hash and recipient index. When a create response is lost, `lookupSubmission` does the same in
every configured campaign, from 10 minutes before the dispatch checkpoint. The order worker never calls
`submit` again after a dispatch checkpoint, so this lookup is the main guarantee and the pre-create
check is a backstop. An item that `failed` may be recreated; a cancelled one is never resubmitted. If
the list is longer than 10 pages of 200 or comes back without merge variables, the adapter does not
guess: `submit` refuses (retryable) and `lookupSubmission` reports "inconclusive".

**Status without webhooks.** Webhooks are a premium feature. The order sweep (every 10 minutes) polls
`GET /v3/campaigns/{campaignId}/items/{itemId}` for every submitted or printed card, capped at
60 print.one polls per run because of the rate limit.

## Endpoints used

| Purpose | Endpoint |
|---|---|
| Upload print files | `POST /v3/custom-files` (multipart field `file`, max 10 MB) |
| Find existing items | `GET /v3/campaigns/{id}/items?filter.draft=$eq:false&filter.createdAt=$gte:…` |
| Add an item | `POST /v3/campaigns/{id}/items` |
| Item status | `GET /v3/campaigns/{id}/items/{itemId}` |
| Cancel before printing | `POST /v3/campaigns/{id}/items/{itemId}/cancel` (412 = not cancellable) |
| Address check | `POST /v3/address/validate` (premium; fails open if unavailable) |
| Clean up print files | `GET /v3/campaigns/{id}/items?filter.createdAt=$btw:…`, `DELETE /v3/custom-files/{fileId}` |

Authentication uses the `x-api-key` header. Rate limit: 150 requests per 10 minutes per endpoint.

**File cleanup.** Every sweep lists the items created between 96 and 96.5 hours ago. For each one that
is printed, cancelled or failed, it deletes the files named in `scpFiles` (404 counts as already gone).
An item that is still in progress at that age keeps its files.

**Proof.** `scripts/printone-v3-proof.ts` creates one draft item with sample artwork through the same
code, saves its PDF preview, then cancels it and deletes its files. See the header of the script.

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

| print.one `status` (or `friendlyStatus`) | Our status |
|---|---|
| `order_created`, `order_pdf_queued`, `order_pdf_created`, `order_scheduled`, anything unknown | `submitted` |
| `order_pdf_delivered` (or `Sent`) | `printed` (posted the same working day) |
| `order_cancelled` (or `Cancelled`) | `cancelled` |
| `order_failed` (or `Failed`) | `failed` |

The v3 spec only names `order_created`, `order_cancelled` and `order_failed`; the others come from
print.one's SDK. print.one does not report delivery, so the sweep turns `printed` into `mailed` after
the next print run.

## Configuration

| Env var | Meaning |
|---|---|
| `PRINTONE_LIVE_API_KEY` | Live key. Used only when `LIVE_MODE_ENABLED=true`. Test mode always uses the mock provider. |
| `PRINTONE_CAMPAIGN_A6` | Portal campaign id (`cmp_…`) for A6 cards, landscape and portrait. |
| `PRINTONE_CAMPAIGN_SQUARE` | Portal campaign id for square cards. |
| `PRINTONE_WEBHOOK_SECRET` | Optional webhook signing secret (webhooks are a premium feature). |

The finish (gloss or matte) is now a campaign setting in the portal.

## Webhook

In the print.one portal, go to **Integrate → Webhooks → Create webhook**. Set the URL to
`https://sendchristmaspostcard.com/api/fulfilment/webhook/printone` and choose the event
`order_status_update`.

print.one signs every call with the header `x-webhook-hmac-sha256`, which is
`base64(HMAC-SHA256(raw body, webhook secret))`. `printoneWebhookHandler(rawBody, headers)` checks
it in constant time and returns only `{ providerOrderId, status, mode }` entries. The v3
`order_status_update` body carries the item, so the id is rebuilt as `{campaignId}:{id}`; drafts are
ignored. Webhooks are optional: without them the sweep's polling keeps statuses current.
