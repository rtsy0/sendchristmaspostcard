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

Each campaign's design is a fixed full-bleed frame whose two pages show an image URL from the item's
merge variables. For every card the adapter adds one campaign item:
`POST /v3/campaigns/{campaignId}/items` with the recipient, `draft: false` and
`mergeVariables: { front, back }`, where `front` and `back` are absolute signed URLs to our own
print-file route. print.one fetches both images when it renders the mailing at the campaign's next
send date. We store `providerOrderId = {campaignId}:{itemId}`, because every item endpoint needs both ids.

### Portal design (HTML mode)

Front page, exactly:

```html
<div style="position:absolute;left:0;top:0;right:0;bottom:0;margin:0;padding:0;overflow:hidden"><img src="{{{front}}}" alt="" style="display:block;width:100%;height:100%;object-fit:fill;margin:0;padding:0;border:0"></div>
```

Back page, the same with `back`:

```html
<div style="position:absolute;left:0;top:0;right:0;bottom:0;margin:0;padding:0;overflow:hidden"><img src="{{{back}}}" alt="" style="display:block;width:100%;height:100%;object-fit:fill;margin:0;padding:0;border:0"></div>
```

Use triple braces. The v3 spec says designs are Handlebars HTML but does not say how values are escaped;
`{{{…}}}` inserts the URL unescaped. Our URLs contain no `&`, `=`, `?` or quotes, so `{{front}}` would
also work, but triple braces leave nothing to chance. Keep the PostNL address overlay on the back.

### Print-file URLs

```
https://sendchristmaspostcard.com/api/fulfilment/files/{format}.{mode}.{blobId}.{exp}.{sig}/scp-{refHash}-{index}-{front|back}-{contentHash}.{png|jpg}
```

- `blobId` is the random 128-bit id of the card's private print render (`{mode}/print/{blobId}.png`).
- `exp` is a Unix time, **30 days** after the item is created.
- `sig` is `base64url(HMAC-SHA256(PRINT_FILE_URL_SECRET, "scp-print-file:v1\n" + name + "\n" + format + "\n" + blobKey + "\n" + exp))`.
  Changing any part of the URL gives a 404, and without the secret no other card's URL can be made.
- The route (`src/app/api/fulfilment/files/[token]/[file]/route.ts`, logic in
  `src/server/fulfillment/print-files.ts`) reads the render and serves it normalised to print.one's
  exact canvas (`prepareArtwork`). It answers with the image's content type,
  `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow, noarchive`; a bad or expired
  signature, or a render that has been deleted, gives 404. Nothing is listed.
- Files are at most 4 MB (Vercel limits a function response to about 4.5 MB): PNGs over 4 MB are sent
  as JPEG (4:4:4, quality 92, then 85 and 78 if needed).
- The render is kept until the order is redacted, 60 days after it reaches a final state, so a URL works
  until it expires or the order is redacted, whichever comes first. A cancelled or refunded card's URL
  keeps working until then; print.one does not print a cancelled item, so nothing is fetched.
- If `PRINT_FILE_URL_SECRET` is unset (or shorter than 32 characters), live submissions fail with a
  retryable error naming the variable before anything is sent to print.one, and the route answers 503.

**Idempotency.** An item has no reference field we can set (`billingId` is campaign wide) and the item
list can only be filtered by fields like `createdAt`. The reference is therefore the file name at the
end of the back URL's path, `scp-{sha256(ref)[0:24]}-{index}-back-…`, so the raw order reference never
leaves our servers. Before creating, the adapter lists the campaign's non-draft items created in the
last 25 hours and reuses any item whose back URL carries this order's hash and recipient index. When a
create response is lost, `lookupSubmission` does the same in every configured campaign, from 10 minutes
before the dispatch checkpoint. The order worker never calls `submit` again after a dispatch checkpoint,
so this lookup is the main guarantee and the pre-create check is a backstop. An item that `failed` may be
recreated; a cancelled one is never resubmitted. If the list is longer than 10 pages of 200 or comes back
without merge variables, the adapter does not guess: `submit` refuses (retryable) and
`lookupSubmission` reports "inconclusive".

**Status without webhooks.** Webhooks are a premium feature. The order sweep (every 10 minutes) polls
`GET /v3/campaigns/{campaignId}/items/{itemId}` for every submitted or printed card, capped at
60 print.one polls per run because of the rate limit.

## Endpoints used

| Purpose | Endpoint |
|---|---|
| Find existing items | `GET /v3/campaigns/{id}/items?filter.draft=$eq:false&filter.createdAt=$gte:…` |
| Add an item | `POST /v3/campaigns/{id}/items` |
| Item status | `GET /v3/campaigns/{id}/items/{itemId}` |
| Cancel before printing | `POST /v3/campaigns/{id}/items/{itemId}/cancel` (412 = not cancellable) |
| Address check | `POST /v3/address/validate` (premium; fails open if unavailable) |

Authentication uses the `x-api-key` header. Rate limit: 150 requests per 10 minutes per endpoint.

**Proof.** `scripts/printone-v3-proof.ts` creates one draft item whose `front` and `back` are public
image URLs (by default the sample files under `https://sendchristmaspostcard.com/print-examples/`),
saves its PDF preview, then cancels it. See the header of the script.

## Artwork requirements (print.one)

| Product | Canvas incl. 3 mm bleed (35 px) | Trim |
|---|---|---|
| A6 postcard (`POSTCARD_A6`) | 1819 × 1311 px, landscape | 148 × 105 mm |
| Square postcard (`POSTCARD_SQ15`) | 1819 × 1819 px | ~148 × 148 mm (print.one also says 146 mm) |

- Use RGB/sRGB, never CMYK. Use 300 dpi and any browser image format (we serve PNG or JPEG, ≤ 4 MB).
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
| `PRINT_FILE_URL_SECRET` | **Required for live.** HMAC key for the print-file URLs, at least 32 random characters (`openssl rand -base64 48`). Rotating it breaks the URLs of cards not yet printed. |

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
