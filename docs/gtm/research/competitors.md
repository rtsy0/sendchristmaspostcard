# Competitor prices: sending a real postcard or Christmas card online

All pages read **4 December 2026**. Data for pages: [`competitors.json`](competitors.json).

Labels: **verified** = read on the company's own page that day · **reported** = secondary source · **inference** = our arithmetic or reading.
Currencies are never converted. Prices change quickly in December: re-open every source before publishing, and print the check date on the page.

## Short answer

- We **can** say: one postcard to Europe for €3.25, postage and VAT included, with no subscription, which is below the single-card list price of Touchnote (€3.99), MyPostcard (€3.49), slickpostcard (€3.49) and PieterPost (€4.00 in the Netherlands, €4.50 abroad).
- We **cannot** say "cheapest", anywhere. Postando, Touchnote's annual credits and slickpostcard's volume discount go lower in Europe, and several services are cheaper to US addresses.

## Our prices

Per card, postage and VAT included, A6 (148 × 105 mm). Source: `PRICES` in `src/core/constants.ts` and `src/core/currency.ts` (read 4 Dec 2026).

| Order | Price |
|---|---|
| Cards to Europe (also any mixed order) | €3.25 |
| Cards to the rest of the world (also any mixed order) | €3.49 |
| Every card goes to the US | $3.49 |
| Every card goes to the UK | £2.99 |

## Single card to a European address

| Service | Price, postage included | Conditions | vs our €3.25 | Source |
|---|---|---|---|---|
| Postando (app) | €2.49 or €2.99 | Its own two pages disagree | **they are cheaper** | [app page](https://www.postando.de/postkarten-app/), [FAQ](https://www.postando.de/faq/) (verified) |
| Touchnote, annual membership | ≈ €3.00 | €71.93 a year up front for 24 credits | **they are cheaper** | [membership](https://touchnote-support.freshdesk.com/support/solutions/articles/103000353205-how-much-is-a-touchnote-membership-) (inference) |
| slickpostcard | €3.49; ≈ €3.14 from 5 cards, ≈ €2.97 from 10 | Discounts need a free account | we are cheaper for 1–4; about level or dearer beyond | [home](https://slickpostcard.com/), [terms](https://slickpostcard.com/agb) (verified; discounted sums are inference) |
| MyPostcard | €3.49, VAT incl. | Standard postcard, 105 × 148 mm | we are €0.24 cheaper | [help](https://support.mypostcard.com/en/support/solutions/articles/75000054648-how-much-do-your-products-cost-including-shipping-) (verified) |
| Touchnote, single | €3.99 | 148 × 111 mm | we are €0.74 cheaper | [product](https://touchnote.com/eu/personalised-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/) (verified) |
| PieterPost | €4.00 within NL, €4.50 other countries | VAT treatment not stated | we are €0.75 / €1.25 cheaper | [docs](https://pieterpost.com/api/docs.md) (verified) |
| postkartemitfoto.de | €4.50, VAT incl. | EU only | we are €1.25 cheaper | [home](https://postkartemitfoto.de/) (verified) |

Not like-for-like (folded card or card in envelope): MyPostcard folded card €4.29 ([help](https://support.mypostcard.com/en/support/solutions/articles/75000054648-how-much-do-your-products-cost-including-shipping-)); Touchnote greeting card €5.98 ([product](https://touchnote.com/eu/personalised-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/)); Gloria Cards, Netherlands, from €3.71 ([page](https://www.gloriacards.nl/kaartje-sturen/kerst)).

Domestic national services: Swiss Post's PostCard Creator is CHF 2.20 within Switzerland (CHF 3.50 abroad, plus a free ad-carrying domestic card) ([page](https://www.post.ch/de/briefe-versenden/briefe-aufgeben/postcard-creator-app)). Poland's neoKartka is from 7,59 zł for an A6 card in an envelope ([page](https://www.envelo.pl/dla-ciebie/neokartka/)); *inference:* that is below €3.25 at recent exchange rates. **Do not claim we are cheaper for domestic Swiss or Polish mail.**

## One card to a UK address

| Service | Total | What it is | vs our £2.99 | Source |
|---|---|---|---|---|
| Touchnote, annual membership | ≈ £3.00 | £71.93 a year up front | effectively level | [membership](https://touchnote-support.freshdesk.com/support/solutions/articles/103000353205-how-much-is-a-touchnote-membership-) (inference) |
| Moonpig postcard | £3.34 (£1.99 + £1.35 economy); £3.89 first class | 145 × 103 mm | we are £0.35 cheaper | [product](https://www.moonpig.com/uk/personalised-cards/p/landscape-personalised-photo-upload-greetings-postcard/pu042c-p/), [delivery](https://www.moonpig.com/uk/delivery-information/) (verified; sum ours) |
| PostSnap | £3.75 or £4.00 | Its two pages disagree | we are cheaper than both | [Christmas](https://www.postsnap.com/christmas-postcards), [postcards](https://www.postsnap.com/postcards) (verified) |
| Touchnote, single | £3.99 | Postcard | we are £1.00 cheaper | [product](https://touchnote.com/uk/personalised-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/) (verified) |
| Thortful | £5.24 (£3.99 + £1.25) | **Folded A5 card** | different product | [card](https://www.thortful.com/card/funny-christmas-card-snowman-picking-nose-68b6d1090417e02c7dc83159), [delivery](https://www.thortful.com/info/help/delivery) (verified; sum ours) |
| Moonpig card | £5.34 (£3.99 + £1.35) | **Folded card** | different product | [card](https://www.moonpig.com/uk/personalised-cards/p/classic-portrait-personalised-photo-upload-card/pu041k/) (verified; sum ours) |
| Funky Pigeon card | £5.79 | **Folded card** | do not publish | [competitor's comparison](https://www.tchworks.co.uk/compare/moonpig-vs-funky-pigeon/) (reported) |

Moonpig advertises a multi-buy code on standard cards; we did not test whether it applies to postcards.

## One card to a US address

| Service | Price | Conditions | vs our $3.49 | Source |
|---|---|---|---|---|
| Postcard.bot | $1.99 | Guest checkout; lower with prepaid balance | **cheaper** | [pricing](https://postcard.bot/pricing) (verified) |
| Postagram / Ink Cards | $2.00 | App only; Ink is 5 × 7 in | **cheaper** | [FAQ](https://www.sincerely.com/faqs) (verified) |
| Sendpaper | $2.99 | US addresses only | **cheaper** | [llms.txt](https://sendmypaper.com/llms.txt) (verified) |
| postcards.lol | from $2.99 | US addresses only | **cheaper** ("from") | [home](https://postcards.lol/) (verified) |
| MyPostcard | $3.49 | Same price worldwide | level | [prices](https://www.mypostcard.com/en/prices) (verified) |
| Bench "Postcard" app | $3.99 | App | we are cheaper | [App Store](https://apps.apple.com/us/app/postcard-make-mail-cards/id1111379132) (verified) |
| IRLsend | $3.99 single; $2.99 each for a list | Holiday price to 31 Dec | cheaper for one, dearer for lists | [home](https://irlsend.com/) (verified) |
| Felt | $4.50 | App; folding card | we are cheaper | [App Store](https://apps.apple.com/us/app/felt-greeting-cards-gifts/id921902664) (verified) |
| Touchnote | $4.99; ≈ $3.75 on annual credits | | we are cheaper | [product](https://touchnote.com/us/personalized-cards/p/5f78bb98-8359-49f5-8799-b9de4520ebc1/) (verified / inference) |
| Paper Plane Post | $5.00 | | we are cheaper | [llms.txt](https://paperplanepost.com/llms.txt) (verified) |
| Postable | $6.11 ($5.29 + $0.82 stamp) | **Folded card**; a temporary promo postcard works out at $3.64 | different product | [FAQ](https://www.postable.com/faq) (verified; sum ours) |

PostSnap also shows US dollar prices ($2.75 standard) without a clear postage statement, so it is left out.

## Rest of the world

| Service | Price | vs ours | Source |
|---|---|---|---|
| Postando | €2.49 or €2.99 | **cheaper** than €3.49 | [FAQ](https://www.postando.de/faq/) (verified, conflicting) |
| Touchnote annual | ≈ €3.00 | **cheaper**, needs €71.93 up front | membership page above (inference) |
| MyPostcard, slickpostcard | €3.49 | level | links above (verified) |
| Touchnote single | €3.99 | we are €0.50 cheaper | product page above (verified) |
| PieterPost | €4.50 | we are €1.01 cheaper | docs above (verified) |
| Postcard.bot; Postagram / Ink | $2.99; $3.00 | USD list prices, not converted. A non-US order with us is charged in euros (€3.25 / €3.49) | links above (verified) |
| Moonpig (from the UK) | £4.28 postcard | *inference:* our €3.25 / €3.49 is lower | delivery page above |

## Christmas 2026 order-by dates

| Destination | Ours | PieterPost ([page](https://pieterpost.com/en/christmas-cards/)) | postkartemitfoto.de ([page](https://postkartemitfoto.de/)) |
|---|---|---|---|
| Netherlands | 20 Dec | 21 Dec | not found |
| UK, Ireland | 16 Dec | 17 Dec | does not ship to the UK |
| Germany | 16 Dec | 17 Dec | 15 Dec |
| Other EU | 15–16 Dec | not listed | 8 Dec |
| US | 11 Dec | 9 Dec | does not ship |
| Australia | 8 Dec | 9 Dec | does not ship |

Our dates: `CUTOFF_RULES` / `LOCAL_CUTOFF_RULES` as summarised in `docs/gtm/00-context.md`; pages must render them from the tables. PieterPost and postkartemitfoto print dates without a year. Moonpig's help page lists [last posting dates](https://help.moonpig.com/en/articles/456470-christmas-cut-off-times) with no year, and a search result labelled it 2025: leave it out. **PieterPost lists a day later than us for the Netherlands, UK, Ireland and Germany, so do not claim the latest deadline.**

## Ordering by AI agent or API (verified unless noted)

| Service | Access | Source |
|---|---|---|
| PieterPost | MCP (public, no auth), REST, WebMCP; mentions Machine Payments Protocol | [MCP docs](https://pieterpost.com/api/docs/mcp.md), [llms.txt](https://pieterpost.com/llms.txt) |
| Postcard.bot | MCP and REST | [developers](https://postcard.bot/developers) |
| Paper Plane Post | MCP (no sign-in) and API | [llms.txt](https://paperplanepost.com/llms.txt) |
| Sendpaper | MCP and REST, US only | [llms.txt](https://sendmypaper.com/llms.txt) |
| IRLsend, postcards.lol | MCP Registry entries, US only | [registry search](https://registry.modelcontextprotocol.io/v0/servers?search=postcard) |
| thanks.io (B2B) | API and MCP | [pricing](https://thanks.io/pricing) |
| MyPostcard, Swiss Post | Business API | [MyPostcard](https://www.mypostcard.com/en/print-api), [Swiss Post](https://www.post.ch/de/briefe-versenden/briefe-aufgeben/postcard-creator-app) |
| Lob, Stannp (B2B, our US and UK printers) | API | [Lob](https://www.lob.com/pricing), [Stannp](https://www.stannp.com/uk/pricing) |
| Touchnote, Moonpig, Thortful, Postable, Felt, PostSnap, slickpostcard, Ink / Postagram | none found | not proof of absence: never publish "has no API" |

**We are not the only agent-orderable postcard service, and not the only one that takes agent payments.** Do not claim either.

## Five differentiators we can honestly claim

1. One A6 postcard to a European address for €3.25, postage and VAT included, with no subscription, credits or account.
2. One all-in price per card, with no separate stamp or delivery fee added.
3. £2.99 for a single postcard to a UK address, printed in the UK.
4. Christmas 2026 order-by dates published for each destination.
5. Your AI assistant can design and prepare the card (MCP, REST or WebMCP), and you preview both sides and approve before anything is paid.

None of these is unique on its own. Competitors share several (PieterPost, slickpostcard and Postcard.bot also need no account). Use them as statements about us, never as "only we".

## Before publishing

1. **£3.29 is never charged.** The UK counts as Europe, and GBP applies only when every card goes to the UK, so GBP buyers always pay £2.99. A UK or US buyer sending abroad pays in euros. $3.49 applies only when every card goes to the US. Comparison pages and ads should not show £3.29 as a real price.
2. The comment in `src/core/constants.ts` saying euro prices sit under PieterPost's €3.50 is out of date: PieterPost now lists €4.00 / €4.50.
3. Rows marked `"publishable": false` in the JSON (conflicting, promotional, secondary or ambiguous) should stay off public pages until re-checked. Rows with `"status": "inference"` need their arithmetic shown.
4. Wherever we show a competitor's single-card price, add a note that subscriptions, credits or volume discounts can be lower.
5. Compare postcards with postcards. Label any folded card as such.
6. PieterPost's [llms.txt](https://pieterpost.com/llms.txt) says letters and postcards "start at EUR 3.00", which conflicts with its €4.00 postcard price. Check its checkout by hand before publishing.
7. Do not publish Trustpilot figures from this file (below).

## Trustpilot (reported only, as of 4 Dec 2026)

Trustpilot refused automated access, so these come from search-result summaries. Open each page in a browser before using any of them.

| Service | Score | Reviews | URL |
|---|---|---|---|
| Moonpig | about 4.0–4.2 | about 570,000 (snapshots from mid-2026) | https://uk.trustpilot.com/review/moonpig.com |
| Thortful | about 4.5 | about 66,600 | https://uk.trustpilot.com/review/www.thortful.com |
| MyPostcard | about 4.0 | about 7,500 | https://uk.trustpilot.com/review/mypostcard.com |
| Touchnote | about 4.5 | about 4,500 | https://uk.trustpilot.com/review/www.touchnote.com |

## Not verified or not found

- **Trustpilot:** nothing verified at source. No usable figure for PieterPost (a single review), Postable, Felt, PostSnap, Postando, slickpostcard, Postcard.bot, Ink / Postagram and the smaller services.
- **Funky Pigeon:** its site rate-limited us; everything about it is secondary or missing.
- **Christmas 2026 deadlines:** none found for Touchnote, MyPostcard, Thortful, Postable, Felt, PostSnap, Postando, slickpostcard, Postcard.bot or Ink / Postagram. Moonpig's has no year.
- **Prices:** Touchnote credit-pack prices; PostSnap to non-UK addresses; Greetz abroad, and whether its €1.99 postcard includes the stamp; the all-in total for CEWE Poland and for neoKartka abroad; bpost's mobile postcard; Stannp's calculator; Postable's regular single-postcard price. Kaartje2go prices were not captured.
- **VAT:** not stated for most services. It is stated for MyPostcard (euro prices), slickpostcard, postkartemitfoto.de, Postando, Swiss Post, neoKartka and CEWE.
- **Accounts and recipient limits:** account requirement unconfirmed for Touchnote, MyPostcard, Moonpig, Thortful and Ink / Postagram; most services publish no recipient maximum.
- **PieterPost:** postcard size and VAT treatment.
- **Felt:** international surcharge is $1.50 on its [website](https://www.feltapp.com/pricing) and $1 in its App Store text.
- **In-app checkout prices** for app-only services were not seen; their prices come from public web or store pages.
- No data was collected on "Pingpost".

## How the JSON is laid out

Each service has `prices[]` with the requested fields plus `product` (postcard, greeting card and so on), `cardSize`, `postageIncluded`, `status`, `publishable` and, for our sums, `components`. `null` means unknown. `agentAccess.value: "none"` with `status: "not-found"` means none found, not that none exists. `factSources` gives extra source URLs for shipping, account and similar fields.
