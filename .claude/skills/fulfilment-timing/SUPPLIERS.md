# Suppliers and carriers: facts and sources

Christmas 2026 facts were checked on 2026-12-04. Re-verify anything a change depends on, and update the date and source here.

## print.one: every destination except the US and the UK

- **Where and carrier:** prints in the Netherlands and hands cards to **PostNL** the same working day.
- **Run:** 06:00 Europe/Amsterdam, Mon–Fri. Dutch public holidays are skipped: 25 and 26 Dec 2026, 1 Jan 2027.
- **Christmas 2026 route cut-offs** (order must reach print.one before the 06:00 run), from print.one, recorded in the design spec `docs/superpowers/specs/2026-12-03-sendchristmaspostcard-design.md` (gitignored: main checkout only):
  - US and Australia: Wed 9 Dec
  - UK, Ireland and Germany: Thu 17 Dec
  - Netherlands: Mon 21 Dec

  The customer order-by date is the evening before.
- **PostNL's own 2026 letters-and-cards table is not verified yet**: postnl.nl timed out on 2026-12-04. Its parcel dates are Thu 17 Dec for BE/DE/FR/LU and Tue 8 Dec for the US. Christmas-period page: https://www.postnl.nl/advies-bij-versturen-buitenland/kerstperiode/
- **Test mode:** test orders never reach print.one; they go to the mock provider. There is no print.one test key.
- **Integration details:** `docs/printone.md` covers campaigns, artwork URLs, the address overlay and status mapping. print.one does not report delivery, so the sweep turns `printed` into `mailed` after the next run.

## Lob: United States

- **Where and carrier:** prints in the US and mails with **USPS First-Class** (`mail_type: usps_first_class`, 4×6 postcard, profile `lob_4x6`).
- **Cut-off:** **10:00 America/Los_Angeles** each business day; later submissions go into the next day's run. Source: https://help.lob.com/print-and-mail/building-a-mail-strategy/mailing-classes-and-postage
- **2026 no-production days:** 24 Dec, 25 Dec, 31 Dec. 1 Jan 2027 is assumed, because Lob's list covers 2026 only. Source: https://help.lob.com/resources/getting-support.md
- **Delivery:** postcards by First-Class take **5–7 business days**, per the same mailing-classes page. One Lob support article says 4–6.
- **USPS 2026:** the last recommended First-Class date for delivery before Christmas is **Thu 17 Dec**. Source: https://www.usps.com/holiday/holiday-shipping-dates.htm
- **Our order-by is Fri 11 Dec.** 23:59 Warsaw is 14:59 PT, so the order goes into Monday 14 Dec's run and is mailed before the 17th.
- **Test mode:** a `test_` key never prints. Production has both `LOB_TEST_API_KEY` and `LOB_LIVE_API_KEY`.

## Stannp: United Kingdom

- **Where and carrier:** prints in the UK and posts **the next working day**. "Standard Class" is included; First Class is the `FIRST_CLASS` add-on, turned on by `STANNP_FIRST_CLASS=true`. Production leaves it unset, so cards go Standard. Source: https://www.stannp.com/uk/direct-mail-postcards
- **No stated cut-off time:** the 09:00 UK in `PRINT_SCHEDULES` is nominal. Bank holidays: 25 Dec 2026, Mon 28 Dec 2026 (Boxing Day observed), 1 Jan 2027.
- **Christmas rule:** Stannp's booking deadline is one day before Royal Mail's last posting date for the class. Its last published dates are for 2024: https://go.stannp.com/blogs/christmas-mail-delivery-dates
- **Royal Mail 2026:** 2nd Class **Fri 18 Dec**, 1st Class **Mon 21 Dec**. Source: https://www.royalmail.com/christmas/last-posting-dates
- **Our order-by is Wed 16 Dec**, so cards are printed and posted Thu 17 Dec. With First Class turned on, Dec 17 would still leave a day's buffer.
- **Test mode:** the same key with `test=true`, which is never dispatched or charged.

## Webhooks and status

- **Provider webhooks:** `/api/fulfilment/webhook/[provider]` verifies `LOB_*_WEBHOOK_SECRET` or `STANNP_WEBHOOK_SECRET`. Neither is set in production, so webhooks are rejected and status comes from the 10-minute sweep (`/api/cron/sweep`).
- **Stripe webhooks:** `/api/stripe/webhook/[mode]`.
