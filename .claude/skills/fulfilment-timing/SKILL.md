---
name: fulfilment-timing
description: Christmas order-by dates, delivery estimates, print runs and supplier routing for sendchristmaspostcard (US → Lob, GB → Stannp, everywhere else → print.one). Use when changing or checking a cutoff, delivery days, a print schedule or holiday, which supplier serves a country, or when adding a supplier or destination.
---

# Fulfilment timing

## One source, many surfaces

Every date and estimate customers or agents see is derived from four tables in `src/core/constants.ts`:

| Table | Holds |
|---|---|
| `LOCAL_ROUTES` | US → `lob`, GB → `stannp` (A6). Everything else is `printone`. |
| `CUTOFF_RULES` | print.one order-by date and delivery days per country group, plus `europe-rest` and `world-rest`. |
| `LOCAL_CUTOFF_RULES` | Lob and Stannp order-by dates and delivery days. |
| `PRINT_SCHEDULES` | Each supplier's daily cut-off time, time zone, lead days and holidays. |

`src/core/cutoffs.ts` turns them into answers:
- `plannedProvider` gives a country's supplier.
- `christmasCutoffs()` builds the customer table, one row per country group under its supplier, latest date first.
- `cutoffFor(country, provider)` gives one country's order-by date and delivery days.
- `nextPrintRun(now, provider)` and `nextPrintRunCovering` give print times.

Everything else reads those: pricing page, FAQ, homepage chip, `pricing.md`, llms.txt, JSON-LD shipping times, localized landing pages, `/api/v1/cutoffs`, quotes (REST and MCP) and the checkout return page. **Change a date only in the tables**, never as text somewhere else. A hand-typed date is how the site once said Dec 8 for the US while orders went to Lob on Dec 11.

## Meaning of the numbers

- **Order-by:** `orderBy: "YYYY-MM-DD"` is 23:59:59 **Europe/Warsaw** on that day. After it, ordering still works: the quote flags the card as likely late and adds a New Year note.
- **Delivery days:** `deliveryDays: [min, max]` counts working days **after printing**. Sanity check: the order-by date, then the next print run, then the max days, should land on or before Dec 24.
- **Display vs live routing:**
  - The website and docs show the *planned* supplier.
  - Live quotes and orders use `routeFor`. It picks the planned supplier only when that supplier's key is configured for the mode; otherwise it falls back to print.one. A missing Lob key therefore silently moves US quotes to print.one's dates.
- **Quotes without `mode` or `format`** are estimated as a live A6 order.
- **The quote's `nextPrintRun`** is the latest of the suppliers' next runs: the time by which every card in it has been printed.

## Changing a date, estimate, holiday or route

1. **Verify against the supplier and carrier.** Use current, primary sources and record each one in a comment next to the value. Known facts and sources: [SUPPLIERS.md](SUPPLIERS.md). Keep at least one working day of buffer before the carrier's last recommended posting date.
2. **Write the failing test first.**
   - `src/core/cutoffs.test.ts`: the rules, the table, print runs and holidays.
   - Then whichever of these assert the value: `src/core/pricing.test.ts`, `src/server/orders/quote.test.ts`, `tests/discovery/routes.test.ts` (`pricing.md` table, privacy text) and `tests/e2e/site.spec.ts` (the chip "Order by Dec 16 for Germany & UK").
3. **Edit the tables** in `src/core/constants.ts`, a shared contract. Say so in the commit and keep the change to the data.
4. **Grep for hand-typed dates.** Review every hit outside the `src/core/constants.ts` rows. A code comment or the Dec 31 resend guarantee is fine. A date shown to users or agents is a straggler: replace it with a computed value (as of 2026-12-04, the homepage MCP demo in `src/app/(site)/page.tsx` still types "order by Dec 16").
   `grep -rniE "(order[ -]?by|orderBy)\W.{0,30}(Dec(ember)? [0-9]{1,2}|2026-12-[0-9]{2})" src skills plugins | grep -v "\.test\.\|\.spec\."`
5. **Run the suite, then ship and verify** with the `ops-deploy` skill. `smoke-prod.sh` prints each country's live order-by date and delivery days.

Done when the live quote, `/pricing.md`, `/api/v1/cutoffs` and the pricing page all show the new value.

## Adding a supplier or destination

- Extend `PROVIDERS`, `LOCAL_ROUTES`, `LOCAL_CUTOFF_RULES`, `PRINT_SCHEDULES` and `PRINTED_IN` (`src/lib/display.ts`).
- Write the adapter in `src/server/fulfillment/` next to `lob.ts` and `stannp.ts`, with its print profile in `PRINT_PROFILES` and config in `config.ts`.
- Update the privacy notice's processor list and the Terms' printing countries in `src/content/legal.ts`.
- Add the key with the `ops-credentials` skill.
