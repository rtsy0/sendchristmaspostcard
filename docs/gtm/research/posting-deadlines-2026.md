# Christmas 2026 last posting dates by national postal operator

Checked 2026-12-04. Only dates read on the operator's own site or its own press release. Nothing is estimated or carried over from 2025. Machine-readable version with a quote and source per value: `posting-deadlines-2026.json`.

† = already past on 4 December. "Not found" means not found as of 2026-12-04, not that none exists.

## Card and letter dates at a glance

"—" means no card or letter date was found. These are posting dates **from** that country, set by that operator. They are not our order-by dates.

| Country, operator | Domestic card/letter | International card/letter | Source |
|---|---|---|---|
| US, USPS | First-Class: **Thu 17 Dec** | — (no First-Class Mail International date; see detail) | [usps.com](https://www.usps.com/holiday/holiday-shipping-dates.htm) |
| GB, Royal Mail | 2nd Class **Fri 18 Dec**; 1st Class **Mon 21 Dec** (release is inconsistent, see detail) | — (royalmail.com 403) | [press release](https://www.internationaldistributionservices.com/en/press-centre/press-releases/royal-mail/royal-mail-announces-last-recommended-posting-dates-for-christmas/) |
| CA, Canada Post | Local Tue 22 Dec; regional Mon 21 Dec; national **Fri 18 Dec** | USA, UK, France, Germany, Netherlands, Switzerland, Japan Fri 11 Dec; Europe, Australia, NZ, Asia, China, India, Middle East Wed 9 Dec; Africa, C/S America, Caribbean Thu 3 Dec † | [guidelines](https://www.canadapost-postescanada.ca/cpc/en/our-company/holiday-sending-guidelines.page) |
| AU, Australia Post | Interstate **Fri 18 Dec**; same state Mon 21 Dec | Ordinary letters: —. Express letters: NZ, UK Tue 15 Dec; USA Fri 11 Dec; Canada, Europe Mon 14 Dec | [auspost.com.au](https://auspost.com.au/christmas) |
| NZ, NZ Post | Domestic mail **Thu 17 Dec** | Not split by letter/parcel. Economy: Australia Wed 9 Dec; USA Mon 7 Dec; Asia, Canada, Europe, UK Tue 1 Dec † | [business](https://www.nzpost.co.nz/business/key-sending-dates-2026), [personal](https://www.nzpost.co.nz/personal/christmas-sending-dates-2026) |
| IE, An Post | Standard letters **Mon 21 Dec** | NI Fri 18 Dec; GB, Europe Thu 17 Dec; USA Fri 11 Dec; rest of world Mon 7 Dec | [anpost.com](https://www.anpost.com/Post-Parcels/Christmas/christmas-postal-dates) |
| DE, Deutsche Post | Letters and postcards **Mon 21 Dec** | Europe **Wed 9 Dec**; outside Europe Wed 25 Nov † | [deutschepost.de](https://www.deutschepost.de/de/w/weihnachtspost.html) |
| CH, Swiss Post | B Mail **Mon 21 Dec**; A Mail Wed 23 Dec | Documents and small goods: Europe **Tue 8 Dec**; other Tue 1 Dec † | [post.ch](https://www.post.ch/en/sending-parcels/sending-mail/christmas-mailing-deadlines) |
| ES, Correos | Before **Mon 14 Dec** | Europe before **Wed 9 Dec**; rest of world before Tue 1 Dec † | [correos.es](https://www.correos.es/es/es/actualidad/2026/este-ano-escribe-la-felicitacion-en-lugar-de-reenviarla) |
| SE, PostNord | With Christmas stamp **Tue 15 Dec** | — (postnord.se 403) | [press release](https://news.cision.com/se/postnord-sverige/r/dromde-om-att-illustrera-frimarken-som-barn---nu-gor-hon-arets-julmotiv,c4420370) |
| NL, PostNL | — | — | not found |
| FR, La Poste | — (parcel dates only) | — (parcel dates only) | [Colissimo](https://www.colissimo.entreprise.laposte.fr/actualite/peak-period-2026-colissimo-vous-accompagne-au-rythme-des-fetes) |
| IT, Poste Italiane | — (parcel dates only) | — | [PDF](https://www.media.poste.it/75c06240-479e-4cbd-947d-b580b6c9f802/file/comunicazione-natale-retail-peak-period-2026) |
| PL, Poczta Polska | — | — | not found |
| BE, bpost | — | — | not found |
| AT, Österreichische Post | — | — | not found |
| DK, PostNord | — | — | not found (403) |
| PT, CTT | — | — | not found |
| CZ, Česká pošta | — | — | page gives no date |

## What is missing

- **No 2026 date of any kind:** PostNL (NL), Poczta Polska (PL), bpost (BE), Österreichische Post (AT), PostNord Denmark, CTT (PT), Česká pošta (CZ).
- **Parcel dates only, no card date:** La Poste (FR), Poste Italiane (IT).
- **Royal Mail international** (USA, Canada, Europe, everywhere): royalmail.com refused the fetch (HTTP 403).
- **USPS international letters/postcards** (First-Class Mail International): not in the USPS holiday table.
- **Australia Post ordinary international letters/cards:** only courier, express and registered letter columns.
- **NZ Post international:** dates are not labelled letters vs parcels.
- **PostNord Sweden:** only the Christmas-stamp date; ordinary stamps and international not found.
- **Worth a manual browser check by the owner:** royalmail.com/christmas/last-posting-dates, postnl.nl/advies-bij-versturen-buitenland/kerstperiode/, postnord.se, postnord.dk.

## Compared with what the repo says

- **USPS First-Class Thu 17 Dec** (`LOCAL_CUTOFF_RULES` comment, `SUPPLIERS.md`): confirmed on usps.com and in the 22 Sep 2026 release.
- **Royal Mail 2nd Class Fri 18 Dec:** confirmed by the 27 Oct 2026 press release. The royalmail.com URL the repo cites could not be re-read.
- **Royal Mail 1st Class Mon 21 Dec:** matches the release headline and body, **but its "Notes to Editors" table lists 1st Class under Sat 19 Dec**. Our GB order-by (16 Dec, Standard Class) is not affected. The remark that First Class "would allow until 21 Dec" should be checked before anyone relies on it.
- **PostNL letters-and-cards table:** still unverified (`SUPPLIERS.md` already says so). Its parcel dates noted there were not re-verified either.
- No other conflicts found. Stannp and print.one dates are supplier dates and were outside this check.

## Detail by operator

### US: USPS (verified)

Source: <https://www.usps.com/holiday/holiday-shipping-dates.htm>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | First-Class Mail (contiguous US) | Thu 17 Dec | cards_letters | 2026 Holiday Shipping Dates for Contiguous U.S. (Lower 48 States) — First-Class Mail® Service: Thursday, Dec. 17 |
| domestic | First-Class Mail (Alaska, Hawaii, Puerto Rico, US territories) | Thu 17 Dec | cards_letters | 2026 Holiday Shipping Dates for Alaska, Hawaii, Puerto Rico, & U.S. Territories — First-Class Mail® Service: Thursday, Dec. 17 |
| domestic | Priority Mail (contiguous US; same date for AK/HI/PR/territories) | Fri 18 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for Contiguous U.S. (Lower 48 States) — Priority Mail® Service: Friday, Dec. 18 |
| domestic | Priority Mail Express (contiguous US; same date for AK/HI/PR/territories) | Sat 19 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for Contiguous U.S. (Lower 48 States) — Priority Mail Express® Service: Saturday, Dec. 19 |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| Africa | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Africa | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Africa | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Asia/Pacific Rim | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Asia/Pacific Rim | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Asia/Pacific Rim | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Australia/New Zealand | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Australia/New Zealand | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Australia/New Zealand | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Canada | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Canada | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Canada | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Caribbean | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Caribbean | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Caribbean | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Central & South America | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Central & South America | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Central & South America | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Europe | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Europe | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Europe | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Mexico | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Mexico | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Mexico | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |
| Middle East | First-Class Package International Service | Wed 9 Dec | parcels | 2026 Holiday Shipping Dates for International Mail — First-Class Package International Service®: Wednesday, Dec. 9 |
| Middle East | Priority Mail International | Wed 9 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail International®: Wednesday, Dec. 9 |
| Middle East | Priority Mail Express International | Wed 16 Dec | mail_and_parcels | 2026 Holiday Shipping Dates for International Mail — Priority Mail Express International®: Wednesday, Dec. 16 |

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | USPS Ground Advantage (contiguous US) | Thu 17 Dec | parcels | 2026 Holiday Shipping Dates for Contiguous U.S. (Lower 48 States) — USPS Ground Advantage® Service: Thursday, Dec. 17 |

- Page wording: "Recommended send-by dates for expected delivery before December 25".
- The international table has NO First-Class Mail International (letters/postcards) column. Do not present the First-Class Package International date as a card date. The one date row covers all nine listed destinations.
- Domestic dates confirmed by the 22 Sep 2026 press release: https://about.usps.com/newsroom/national-releases/2026/0922-usps-recommends-2026-holiday-mailing-shipping-dates.htm
- Military (APO/FPO/DPO) First-Class Mail: Wednesday, Dec. 9 in all listed ZIP groups.
- The newsroom release page also showed an undated banner saying mail service to Canada is suspended from "Nov. 29" because of a CUPW strike. It looks stale and was not verified; do not publish it.

### GB: Royal Mail (partial)

Source: <https://www.internationaldistributionservices.com/en/press-centre/press-releases/royal-mail/royal-mail-announces-last-recommended-posting-dates-for-christmas/>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | 2nd Class | Fri 18 Dec | cards_letters | For 2nd Class mail, the last recommended posting date is Friday 18 December. |
| domestic | 2nd Class Signed For | Fri 18 Dec | cards_letters | Notes to Editors, Last recommended posting dates — Friday 18 December: 2nd Class, 2nd Class Signed For |
| domestic | 1st Class | Mon 21 Dec | cards_letters | For 1st Class mail, it’s Monday 21 December. |
| domestic | 1st Class Signed For | Sat 19 Dec | cards_letters | Notes to Editors, Last recommended posting dates — Saturday 19 December: 1st Class, 1st Class Signed For, Royal Mail Tracked 48® |
| domestic | Royal Mail Tracked 48 | Sat 19 Dec | mail_and_parcels | For Royal Mail Tracked 48, it’s Saturday 19 December. |
| domestic | Royal Mail Tracked 24 | Mon 21 Dec | mail_and_parcels | For Royal Mail Tracked 24 the last recommended posting date is Monday 21 December |
| domestic | Special Delivery Guaranteed | Wed 23 Dec | mail_and_parcels | for Special Delivery Guaranteed it’s Wednesday 23 December. |

- Source is the official Royal Mail press release (27 October 2026) on the parent group's press centre.
- https://www.royalmail.com/christmas/last-posting-dates returned HTTP 403 and was not read. The press release is UK-only: INTERNATIONAL dates (USA, Canada, Europe etc.) are not found as of 2026-12-04. The owner can read the royalmail.com page in a browser.
- The release's 1st Class inconsistency (19 vs 21 December) should be checked on royalmail.com before publishing a 1st Class date.

### CA: Canada Post (verified)

Source: <https://www.canadapost-postescanada.ca/cpc/en/our-company/holiday-sending-guidelines.page>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Cards within Canada — Local | Tue 22 Dec | cards_letters | When to send cards and packages within Canada, Sending cards — Local: Send by December 22 |
| domestic | Cards within Canada — Regional | Mon 21 Dec | cards_letters | When to send cards and packages within Canada, Sending cards — Regional: Send by December 21 |
| domestic | Cards within Canada — National | Fri 18 Dec | cards_letters | When to send cards and packages within Canada, Sending cards — National: Send by December 18 |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| USA | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — USA \| Send by: 11-Dec |
| Africa | Cards (Sending cards tab) | Thu 3 Dec † | cards_letters | When to send international cards and packages, Sending cards — Africa \| Send by: 03-Dec |
| Asia | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — Asia \| Send by: 09-Dec |
| Australia | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — Australia \| Send by: 09-Dec |
| Central/South America and Caribbean | Cards (Sending cards tab) | Thu 3 Dec † | cards_letters | When to send international cards and packages, Sending cards — Central/South America and Caribbean \| Send by: 03-Dec |
| China | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — China \| Send by: 09-Dec |
| Europe | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — Europe \| Send by: 09-Dec |
| France | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — France \| Send by: 11-Dec |
| Germany | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — Germany \| Send by: 11-Dec |
| India | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — India \| Send by: 09-Dec |
| Japan | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — Japan \| Send by: 11-Dec |
| Middle East | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — Middle East \| Send by: 09-Dec |
| Netherlands | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — Netherlands \| Send by: 11-Dec |
| New Zealand | Cards (Sending cards tab) | Wed 9 Dec | cards_letters | When to send international cards and packages, Sending cards — New Zealand \| Send by: 09-Dec |
| Switzerland | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — Switzerland \| Send by: 11-Dec |
| United Kingdom | Cards (Sending cards tab) | Fri 11 Dec | cards_letters | When to send international cards and packages, Sending cards — United Kingdom \| Send by: 11-Dec |

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Priority — Local zone | Wed 23 Dec | parcels | Sending packages — Local Zone \| Priority: December 23 |
| domestic | Priority — Regional zone | Wed 23 Dec | parcels | Sending packages — Regional Zone \| Priority: December 23 |
| domestic | Priority — National zone | Wed 23 Dec | parcels | Sending packages — National Zone \| Priority: December 23 |
| domestic | Xpresspost — Local zone | Wed 23 Dec | parcels | Sending packages — Local Zone \| Xpresspost: December 23 |
| domestic | Xpresspost — Regional zone | Tue 22 Dec | parcels | Sending packages — Regional Zone \| Xpresspost: December 22 |
| domestic | Xpresspost — National zone | Tue 22 Dec | parcels | Sending packages — National Zone \| Xpresspost: December 22 |
| domestic | Expedited Parcel or flat rate box — Local zone | Tue 22 Dec | parcels | Sending packages — Local Zone \| Expedited Parcel or flat rate box: December 22 |
| domestic | Expedited Parcel or flat rate box — Regional zone | Fri 18 Dec | parcels | Sending packages — Regional Zone \| Expedited Parcel or flat rate box: December 18 |
| domestic | Expedited Parcel or flat rate box — National zone | Mon 14 Dec | parcels | Sending packages — National Zone \| Expedited Parcel or flat rate box: December 14 |
| domestic | Regular Parcel — Local zone | Mon 21 Dec | parcels | Sending packages — Local Zone \| Regular Parcel: December 21 |
| domestic | Regular Parcel — Regional zone | Wed 16 Dec | parcels | Sending packages — Regional Zone \| Regular Parcel: December 16 |
| domestic | Regular Parcel — National zone | Thu 10 Dec | parcels | Sending packages — National Zone \| Regular Parcel: December 10 |
| USA | Xpresspost USA | Thu 17 Dec | parcels | Sending packages — USA \| Xpresspost USA: 17-Dec |
| USA | Expedited Parcel USA | Mon 14 Dec | parcels | Sending packages — USA \| Expedited Parcel USA: 14-Dec |
| USA | Tracked Packet/Small Packet (USA) | Fri 11 Dec | parcels | Sending packages — USA \| Tracked Packet/Small Packet (USA): 11-Dec |

- Page "Plan your holiday sending / Guidelines for sending your holiday cards and packages", marked October 2026. The card tables are the ones under the "Sending cards" tab.
- Page footnote: "Dates are between major urban centres and are dependent on origin and destination. Exceptions apply in some areas."
- International parcel dates beyond the USA (Xpresspost International, Tracked Packet) are on the page but not transcribed here.
- Companion release (12 Nov 2026): https://www.canadapost-postescanada.ca/cpc/en/our-company/news-and-media/corporate-news/news-release/2026-11-12-canadas-holiday-delivery-network-is-ready-for-canadians

### AU: Australia Post (verified)

Source: <https://auspost.com.au/christmas>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Regular Post, cards and letters — same state (metro) | Mon 21 Dec | cards_letters | Cards and letters — Destination \| Regular Post (to/from metro locations): Same state \| 21 December 2026 |
| domestic | Regular Post, cards and letters — interstate (metro) | Fri 18 Dec | cards_letters | Cards and letters — Destination \| Regular Post (to/from metro locations): Interstate \| 18 December 2026 |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| New Zealand | Courier parcels & letters | Thu 17 Dec | letters_special_service | Sending parcels overseas — New Zealand \| Courier parcels & letters: 17 December 2026 |
| New Zealand | Express parcels & letters | Tue 15 Dec | letters_special_service | Sending parcels overseas — New Zealand \| Express parcels & letters: 15 December 2026 |
| New Zealand | Standard parcels | Wed 9 Dec | parcels | Sending parcels overseas — New Zealand \| Standard parcels: 9 December 2026 |
| New Zealand | Economy Air parcels & International Post Registered letters | Wed 2 Dec † | letters_special_service | Sending parcels overseas — New Zealand \| Economy Air parcels & International Post Registered letters: 2 December 2026 |
| USA | Courier parcels & letters | Thu 17 Dec | letters_special_service | Sending parcels overseas — USA \| Courier parcels & letters: 17 December 2026 |
| USA | Express parcels & letters | Fri 11 Dec | letters_special_service | Sending parcels overseas — USA \| Express parcels & letters: 11 December 2026 |
| USA | Standard parcels | Mon 7 Dec | parcels | Sending parcels overseas — USA \| Standard parcels: 7 December 2026 |
| USA | Economy Air parcels & International Post Registered letters | Mon 30 Nov † | letters_special_service | Sending parcels overseas — USA \| Economy Air parcels & International Post Registered letters: 30 November 2026 |
| Canada | Courier parcels & letters | Thu 17 Dec | letters_special_service | Sending parcels overseas — Canada \| Courier parcels & letters: 17 December 2026 |
| Canada | Express parcels & letters | Mon 14 Dec | letters_special_service | Sending parcels overseas — Canada \| Express parcels & letters: 14 December 2026 |
| Canada | Standard parcels | Tue 8 Dec | parcels | Sending parcels overseas — Canada \| Standard parcels: 8 December 2026 |
| Canada | Economy Air parcels & International Post Registered letters | Tue 1 Dec † | letters_special_service | Sending parcels overseas — Canada \| Economy Air parcels & International Post Registered letters: 1 December 2026 |
| UK | Courier parcels & letters | Thu 17 Dec | letters_special_service | Sending parcels overseas — UK \| Courier parcels & letters: 17 December 2026 |
| UK | Express parcels & letters | Tue 15 Dec | letters_special_service | Sending parcels overseas — UK \| Express parcels & letters: 15 December 2026 |
| UK | Standard parcels | Fri 11 Dec | parcels | Sending parcels overseas — UK \| Standard parcels: 11 December 2026 |
| UK | Economy Air parcels & International Post Registered letters | Fri 4 Dec | letters_special_service | Sending parcels overseas — UK \| Economy Air parcels & International Post Registered letters: 4 December 2026 |
| Major European destinations | Courier parcels & letters | Tue 15 Dec | letters_special_service | Sending parcels overseas — Major European destinations \| Courier parcels & letters: 15 December 2026 |
| Major European destinations | Express parcels & letters | Mon 14 Dec | letters_special_service | Sending parcels overseas — Major European destinations \| Express parcels & letters: 14 December 2026 |
| Major European destinations | Standard parcels | Fri 11 Dec | parcels | Sending parcels overseas — Major European destinations \| Standard parcels: 11 December 2026 |
| Major European destinations | Economy Air parcels & International Post Registered letters | Fri 4 Dec | letters_special_service | Sending parcels overseas — Major European destinations \| Economy Air parcels & International Post Registered letters: 4 December 2026 |
| China | Courier parcels & letters | Tue 15 Dec | letters_special_service | Sending parcels overseas — China \| Courier parcels & letters: 15 December 2026 |
| China | Express parcels & letters | Tue 8 Dec | letters_special_service | Sending parcels overseas — China \| Express parcels & letters: 8 December 2026 |
| China | Standard parcels | Fri 4 Dec | parcels | Sending parcels overseas — China \| Standard parcels: 4 December 2026 |
| China | Economy Air parcels & International Post Registered letters | Fri 27 Nov † | letters_special_service | Sending parcels overseas — China \| Economy Air parcels & International Post Registered letters: 27 November 2026 |
| East/Southeast Asia | Courier parcels & letters | Tue 15 Dec | letters_special_service | Sending parcels overseas — East/Southeast Asia \| Courier parcels & letters: 15 December 2026 |
| East/Southeast Asia | Express parcels & letters | Fri 11 Dec | letters_special_service | Sending parcels overseas — East/Southeast Asia \| Express parcels & letters: 11 December 2026 |
| East/Southeast Asia | Standard parcels | Mon 7 Dec | parcels | Sending parcels overseas — East/Southeast Asia \| Standard parcels: 7 December 2026 |
| East/Southeast Asia | Economy Air parcels & International Post Registered letters | Mon 30 Nov † | letters_special_service | Sending parcels overseas — East/Southeast Asia \| Economy Air parcels & International Post Registered letters: 30 November 2026 |
| Rest of world | Express parcels & letters | Fri 4 Dec | letters_special_service | Sending parcels overseas — Rest of world \| Express parcels & letters: 4 December 2026 |
| Rest of world | Standard parcels | Tue 1 Dec † | parcels | Sending parcels overseas — Rest of world \| Standard parcels: 1 December 2026 |
| Rest of world | Economy Air parcels & International Post Registered letters | Tue 24 Nov † | letters_special_service | Sending parcels overseas — Rest of world \| Economy Air parcels & International Post Registered letters: 24 November 2026 |

- There is no column for ordinary (unregistered, economy) international letters or cards. Letters appear only under Courier, Express and "International Post Registered letters". The column heading carries footnote 2: "Greeting cards must be enclosed in a sealed envelope and clearly marked “Card Only”..." — that does not by itself state a date for stamped cards.
- Page notes: items from SA, Tas and NT should add 2 business days (Express) or 5 business days (Standard and Economy) to international dates; estimates are between metro destinations.
- Domestic parcel tables (Parcel Post by state pair, Express Post) and letter dates for Norfolk, Lord Howe, Christmas and Cocos Islands are on the page but not transcribed.

### NZ: NZ Post (verified)

Source: <https://www.nzpost.co.nz/personal/christmas-sending-dates-2026>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Domestic mail | Thu 17 Dec | cards_letters | Shipping within NZ — We recommend you send by: Domestic mail \| Thursday 17 December ([source](https://www.nzpost.co.nz/business/key-sending-dates-2026)) |
| domestic | Economy | Fri 18 Dec | unspecified | Sending cut-off dates — New Zealand \| Economy: Friday 18 December |
| domestic | Courier | Tue 22 Dec | unspecified | Sending cut-off dates — New Zealand \| Courier: Tuesday 22 December |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| Australia | Economy | Wed 9 Dec | unspecified | Sending cut-off dates — Australia \| Economy: Wednesday 9 December |
| Australia | Courier | Mon 14 Dec | unspecified | Sending cut-off dates — Australia \| Courier: Monday 14 December |
| Australia | Express | Thu 17 Dec | unspecified | Sending cut-off dates — Australia \| Express: Thursday 17 December |
| United States | Economy | Mon 7 Dec | unspecified | Sending cut-off dates — United States \| Economy: Monday 7 December |
| United States | Courier | Mon 14 Dec | unspecified | Sending cut-off dates — United States \| Courier: Monday 14 December |
| United States | Express | Wed 16 Dec | unspecified | Sending cut-off dates — United States \| Express: Wednesday 16 December |
| South Pacific | Economy | Fri 4 Dec | unspecified | Sending cut-off dates — South Pacific \| Economy: Friday 4 December |
| South Pacific | Courier | Fri 11 Dec | unspecified | Sending cut-off dates — South Pacific \| Courier: Friday 11 December |
| South Pacific | Express | Tue 15 Dec | unspecified | Sending cut-off dates — South Pacific \| Express: Tuesday 15 December |
| Asia, Canada, Europe, UK | Economy | Tue 1 Dec † | unspecified | Sending cut-off dates — Asia, Canada, Europe, UK \| Economy: Tuesday 1 December |
| Asia, Canada, Europe, UK | Courier | Tue 8 Dec | unspecified | Sending cut-off dates — Asia, Canada, Europe, UK \| Courier: Tuesday 8 December |
| Asia, Canada, Europe, UK | Express | Fri 11 Dec | unspecified | Sending cut-off dates — Asia, Canada, Europe, UK \| Express: Friday 11 December |
| Rest of the world | Economy | Tue 24 Nov † | unspecified | Sending cut-off dates — Rest of the world \| Economy: Tuesday 24 November |
| Rest of the world | Courier | Fri 4 Dec | unspecified | Sending cut-off dates — Rest of the world \| Courier: Friday 4 December |
| Rest of the world | Express | Wed 9 Dec | unspecified | Sending cut-off dates — Rest of the world \| Express: Wednesday 9 December |

- Personal page: "These dates are correct as of 1 October 2026, but may change due to unforeseen service impacts." Its intro says "Send your Christmas cards and presents before our recommended cut-off dates", but the table does not separate letters from parcels.
- Use "Domestic mail: Thursday 17 December" (business page) for NZ cards; the personal page's Economy date is a day later.
- The business page gives different, region-by-region dates to Australia (e.g. Economy 4–11 December).
- https://www.nzpost.co.nz/personal/christmas-sending-cutoff-dates returned HTTP 403 and was not read.

### IE: An Post (verified)

Source: <https://www.anpost.com/Post-Parcels/Christmas/christmas-postal-dates> (read via web-fetch)

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Standard Post Letters/Large Envelopes | Mon 21 Dec | cards_letters | Christmas Last Postal Dates 2026+ — Standard Post Letters/Large Envelopes \| Republic of Ireland: Dec 21 |
| domestic | Registered Post Letters/Large Envelopes | Mon 21 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Registered Post Letters/Large Envelopes \| Republic of Ireland: Dec 21 |
| domestic | Express Post Letters/Large Envelopes | Mon 21 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Express Post Letters/Large Envelopes \| Republic of Ireland: Dec 21 |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| Northern Ireland | Standard Post Letters/Large Envelopes | Fri 18 Dec | cards_letters | Christmas Last Postal Dates 2026+ — Standard Post Letters/Large Envelopes \| Northern Ireland: Dec 18 |
| Great Britain | Standard Post Letters/Large Envelopes | Thu 17 Dec | cards_letters | Christmas Last Postal Dates 2026+ — Standard Post Letters/Large Envelopes \| Great Britain: Dec 17 |
| Rest of Europe | Standard Post Letters/Large Envelopes | Thu 17 Dec | cards_letters | Christmas Last Postal Dates 2026+ — Standard Post Letters/Large Envelopes \| Rest of Europe: Dec 17 |
| USA | Standard Post Letters/Large Envelopes | Fri 11 Dec | cards_letters | Christmas Last Postal Dates 2026+ — Standard Post Letters/Large Envelopes \| USA: Dec 11 |
| Rest of the World | Standard Post Letters/Large Envelopes | Mon 7 Dec | cards_letters | Christmas Last Postal Dates 2026+ — Standard Post Letters/Large Envelopes \| Rest of the World: Dec 07 |
| Northern Ireland | Registered Post Letters/Large Envelopes | Fri 18 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Registered Post Letters/Large Envelopes \| Northern Ireland: Dec 18 |
| Great Britain | Registered Post Letters/Large Envelopes | Fri 18 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Registered Post Letters/Large Envelopes \| Great Britain: Dec 18 |
| Rest of Europe | Registered Post Letters/Large Envelopes | Thu 17 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Registered Post Letters/Large Envelopes \| Rest of Europe: Dec 17 |
| USA | Registered Post Letters/Large Envelopes | Tue 8 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Registered Post Letters/Large Envelopes \| USA: Dec 08 |
| Rest of the World | Registered Post Letters/Large Envelopes | Tue 8 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Registered Post Letters/Large Envelopes \| Rest of the World: Dec 08 |
| Northern Ireland | Express Post Letters/Large Envelopes | Fri 18 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Express Post Letters/Large Envelopes \| Northern Ireland: Dec 18 |
| Great Britain | Express Post Letters/Large Envelopes | Fri 18 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Express Post Letters/Large Envelopes \| Great Britain: Dec 18 |
| Rest of Europe | Express Post Letters/Large Envelopes | Thu 17 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Express Post Letters/Large Envelopes \| Rest of Europe: Dec 17 |
| USA | Express Post Letters/Large Envelopes | Thu 10 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Express Post Letters/Large Envelopes \| USA: Dec 10 |
| Rest of the World | Express Post Letters/Large Envelopes | Tue 8 Dec | letters_special_service | Christmas Last Postal Dates 2026+ — Express Post Letters/Large Envelopes \| Rest of the World: Dec 08 |
| Great Britain | International Courier Service | Tue 22 Dec | mail_and_parcels | Christmas Last Postal Dates 2026+ — International Courier Service** \| Great Britain: Dec 22 |
| Rest of Europe | International Courier Service | Tue 22 Dec | mail_and_parcels | Christmas Last Postal Dates 2026+ — International Courier Service** \| Rest of Europe: Dec 22 |
| USA | International Courier Service | Mon 21 Dec | mail_and_parcels | Christmas Last Postal Dates 2026+ — International Courier Service** \| USA: Dec 21 |
| Rest of the World | International Courier Service | Fri 18 Dec | mail_and_parcels | Christmas Last Postal Dates 2026+ — International Courier Service** \| Rest of the World: Dec 18 |

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Standard Post Parcels | Fri 18 Dec | parcels | Christmas Last Postal Dates 2026+ — Standard Post Parcels \| Republic of Ireland: Dec 18 |
| Northern Ireland | Standard Post Parcels | Fri 18 Dec | parcels | Christmas Last Postal Dates 2026+ — Standard Post Parcels \| Northern Ireland: Dec 18 |
| Great Britain | Standard Post Parcels | Thu 17 Dec | parcels | Christmas Last Postal Dates 2026+ — Standard Post Parcels \| Great Britain: Dec 17 |
| Rest of Europe | Standard Post Parcels | Thu 17 Dec | parcels | Christmas Last Postal Dates 2026+ — Standard Post Parcels \| Rest of Europe: Dec 17 |
| USA | Standard Post Parcels | Tue 8 Dec | parcels | Christmas Last Postal Dates 2026+ — Standard Post Parcels \| USA: Dec 08 |
| Rest of the World | Standard Post Parcels | Tue 8 Dec | parcels | Christmas Last Postal Dates 2026+ — Standard Post Parcels \| Rest of the World: Dec 08 |

- Page footnote: "+ Last Posting Dates may be subject to change." Courier footnote: only available at selected Post Offices.
- No separate Canada column.
- Read through the web-fetch tool (a direct download hit bot protection), so table cells were transcribed by that tool; spot-check once in a browser.

### DE: Deutsche Post (verified)

Source: <https://www.deutschepost.de/de/w/weihnachtspost.html>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Briefe und Postkarten (letters and postcards) | Mon 21 Dec | cards_letters | Weihnachtsbriefe: Briefe und Postkarten: Montag, der 21.12.2026 |
| domestic | Einschreiben (registered) | Tue 22 Dec | letters_special_service | Einschreiben: Dienstag, der 22.12.2026 |
| domestic | Express Sendungen | Tue 22 Dec | mail_and_parcels | Express Sendungen: Dienstag, der 22.12.2026 (bis zur jeweiligen Versandschlusszeit) |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| Europe | Briefe und Postkarten | Wed 9 Dec | cards_letters | Weihnachtsbriefe und Postkarten: in europäische Länder: Mittwoch, der 09.12.2026 |
| Outside Europe | Briefe und Postkarten | Wed 25 Nov † | cards_letters | Weihnachtsbriefe und Postkarten: außerhalb Europas: Mittwoch, der 25.11.2026 |
| Europe | Express Sendungen | Tue 22 Dec | mail_and_parcels | Express Sendungen: Europäische Länder: Dienstag, der 22.12.2026 (bis zur jeweiligen Versandschlusszeit) |
| Outside Europe | Express Sendungen | Fri 18 Dec | mail_and_parcels | Express Sendungen: Außerhalb Europas: Freitag, der 18.12.2026 (bis zur jeweiligen Versandschlusszeit) |

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Weihnachtspakete | Mon 21 Dec | parcels | Termine nationaler Versand — Weihnachtspakete: Montag, der 21.12.2026 |
| Neighbouring countries | Weihnachtspakete | Thu 17 Dec | parcels | Weihnachtspakete: in Nachbarländer: Donnerstag, der 17.12.2026 |
| Other European countries | Weihnachtspakete | Mon 14 Dec | parcels | Weihnachtspakete: in sonstige europäische Länder: Montag, der 14.12.2026 |
| Outside Europe | Weihnachtspakete | Thu 26 Nov † | parcels | Weihnachtspakete: außerhalb Europas: Donnerstag, der 26.11.2026 |

- Footnote 1 (domestic letters): send 1–2 days earlier to islands.
- The DHL Group press release of 30 Oct 2026 (group.dhl.com) timed out and was not read.

### NL: PostNL (not found)

Source: <https://www.postnl.nl/advies-bij-versturen-buitenland/kerstperiode/>

- Not found as of 2026-12-04: no 2026 last posting date for cards or letters, domestic or international.
- postnl.nl pages (kerstperiode, decemberzegels, feestdagen) timed out or dropped the connection.
- Read on newsroom.postnl.nl: the 11 Nov 2026 release (https://newsroom.postnl.nl/nl-NL/274324-postnl-klaar-voor-de-drukste-periode-van-het-jaar/) says "Voor post is maandag 21 december een extra bezorgdag" and "Ook voor kerstpost geldt het advies om deze op tijd te versturen", with no posting deadline; its infographic and the 9 Nov decemberzegels release gave none either.

### FR: La Poste (parcels only)

Source: <https://www.colissimo.entreprise.laposte.fr/actualite/peak-period-2026-colissimo-vous-accompagne-au-rythme-des-fetes>

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Colissimo, livraison en J+2 (France) | Mon 21 Dec | parcels | Noël 2026 : pensez aux dates limites de dépôt — Pour une livraison en J+2 : Lundi 21 décembre 2026 |
| domestic | Colissimo, livraison en J+1 (France) | Tue 22 Dec | parcels | Pour une livraison en J+1 : Mardi 22 décembre 2026 |
| domestic | Colissimo, livraison en J (France) | Wed 23 Dec | parcels | Pour une livraison en J : Mercredi 23 décembre 2026 |
| New Caledonia, French Polynesia, Saint-Pierre-et-Miquelon, Saint-Martin | Colissimo (deposit in mainland France) | Wed 9 Dec | parcels | Date limite de dépôt en métropole: Mercredi 9 décembre 2026 |
| Mayotte, French Guiana | Colissimo (deposit in mainland France) | Fri 11 Dec | parcels | Date limite de dépôt en métropole: Vendredi 11 décembre 2026 |
| Guadeloupe, Martinique, Réunion | Colissimo (deposit in mainland France) | Tue 15 Dec | parcels | Date limite de dépôt en métropole: Mardi 15 décembre 2026 |
| Rest of world, military (SPID) | Colissimo (deposit in mainland France) | Wed 9 Dec | parcels | Date limite de dépôt en métropole: Mercredi 9 décembre 2026 |
| Canada, China, Japan, South Korea, Thailand, Hong Kong, Singapore, Vietnam | Colissimo (deposit in mainland France) | Fri 11 Dec | parcels | Date limite de dépôt en métropole: Vendredi 11 décembre 2026 |
| Bulgaria, Cyprus, Estonia, Greece, Latvia, Norway, Slovenia | Colissimo (deposit in mainland France) | Tue 15 Dec | parcels | Date limite de dépôt en métropole: Mardi 15 décembre 2026 |
| USA, Czechia, Spanish and Portuguese islands, Finland, Hungary, Ireland, Lithuania, Malta, Poland, Romania, Slovakia | Colissimo (deposit in mainland France) | Wed 16 Dec | parcels | Date limite de dépôt en métropole: Mercredi 16 décembre 2026 |
| Austria, Switzerland, Denmark, Portugal, Croatia, Iceland, Italy, Netherlands, Sweden | Colissimo (deposit in mainland France) | Thu 17 Dec | parcels | Date limite de dépôt en métropole: Jeudi 17 décembre 2026 |
| Germany, Belgium, Luxembourg, Spain, United Kingdom | Colissimo (deposit in mainland France) | Fri 18 Dec | parcels | Date limite de dépôt en métropole: Vendredi 18 décembre 2026 |

- Letters/cards: not found as of 2026-12-04. Only Colissimo (parcel) dates, on La Poste's business site. Never show these as card deadlines.
- https://www.laposte.fr/noel returned 404.

### PL: Poczta Polska (not found)

Source: <https://media.poczta-polska.pl/>

- Not found as of 2026-12-04: no 2026 Christmas posting dates for cards or letters, domestic or international.
- The "Uwaga, ważne terminy!" release (https://media.poczta-polska.pl/releases/uwaga-wazne-terminy-sprawdz-kiedy-wyslac-prezenty-by-dotarly-pod-choinke) is dated 17.12.2025 and is about parcels: do not use it.
- swieta.poczta-polska.pl showed no date in the downloaded text.

### BE: bpost (not found)

Source: <https://www.bpost.be/en/changes-bpost-services>

- Not found as of 2026-12-04. Checked the changes-to-services page, the greeting-cards page, site search results and the press site (press.bpost.be redirects to press.bnode.com).

### CH: Swiss Post (verified)

Source: <https://www.post.ch/en/sending-parcels/sending-mail/christmas-mailing-deadlines>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | A Mail (letters) | Wed 23 Dec | cards_letters | Christmas mailing deadlines, Switzerland — A Mail; PostPac Priority \| Letters: 23.12.2026 |
| domestic | B Mail (letters) | Mon 21 Dec | cards_letters | Christmas mailing deadlines, Switzerland — B Mail; PostPac Economy \| Letters: 21.12.2026 |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| Europe | International documents and small goods | Tue 8 Dec | cards_letters | Abroad — International documents and small goods \| Europe: 08.12.2026 |
| Other countries | International documents and small goods | Tue 1 Dec † | cards_letters | Abroad — International documents and small goods \| other countries: 01.12.2026 |
| Europe | URGENT documents | Fri 11 Dec | letters_special_service | Abroad — URGENT documents \| Europe: 11.12.2026 |
| Other countries | URGENT documents | Wed 9 Dec | letters_special_service | Abroad — URGENT documents \| other countries: 09.12.2026 |

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | PostPac Priority | Wed 23 Dec | parcels | Switzerland — A Mail; PostPac Priority \| Parcels: 23.12.2026 (page recommends posting by Tuesday, 22 December 2026) |
| domestic | PostPac Economy | Tue 22 Dec | parcels | Switzerland — B Mail; PostPac Economy \| Parcels: 22.12.2026 |
| Europe | URGENT small goods | Thu 10 Dec | parcels | Abroad — URGENT small goods \| Europe: 10.12.2026 |
| Other countries | URGENT small goods | Tue 8 Dec | parcels | Abroad — URGENT small goods \| other countries: 08.12.2026 |
| Europe | PostPac International | Tue 1 Dec † | parcels | Abroad — PostPac International \| Europe: 01.12.2026 |
| Other countries | PostPac International | Tue 24 Nov † | parcels | Abroad — PostPac International \| other countries: 24.11.2026 |

- The row is labelled "Documents and small goods" / "International documents and small goods"; it is the ordinary-letter row, though the page does not use the word "cards".
- URGENT footnote: delivery times apply only to conurbations and business centres.

### AT: Österreichische Post (not found)

Source: <https://www.post.at/p/c/geschenkpaket>

- Not found as of 2026-12-04: no 2026 last posting date for letters or cards.
- The 23.12.2026 date on the page above belongs to the "Team Christkind" charity gift-parcel campaign; it is not a mail deadline.

### SE: PostNord Sverige (partial)

Source: <https://news.cision.com/se/postnord-sverige/r/dromde-om-att-illustrera-frimarken-som-barn---nu-gor-hon-arets-julmotiv,c4420370>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Christmas greetings franked with julfrimärke (Christmas stamp) | Tue 15 Dec | cards_letters | Julhälsningar med julfrimärke behöver postas senast den 15 december för att hinna fram före jul. |

- Source: PostNord Sverige's own press release on Cision, published 5 Nov 2026.
- postnord.se returned HTTP 403: dates for ordinary domestic stamps, international mail and parcels are not found as of 2026-12-04.

### DK: PostNord Danmark (not found)

Source: <https://www.postnord.dk/jul/>

- Not found as of 2026-12-04: postnord.dk returned HTTP 403.
- Secondary search results say PostNord stopped delivering letters in Denmark at the start of 2026 (not verified on an official page). Check that before building a Danish card-deadline page around PostNord.

### ES: Correos (verified)

Source: <https://www.correos.es/es/es/actualidad/2026/este-ano-escribe-la-felicitacion-en-lugar-de-reenviarla>

**Domestic**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Christmas postcards | Mon 14 Dec | cards_letters | Fechas límite para que tus postales de Navidad lleguen a tiempo — Dentro de España: antes del lunes 14 de diciembre. |

**International**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| Europe | Christmas postcards | Wed 9 Dec | cards_letters | Fechas límite para que tus postales de Navidad lleguen a tiempo — A Europa: antes del miércoles 9 de diciembre. |
| Rest of world | Christmas postcards | Tue 1 Dec † | cards_letters | Fechas límite para que tus postales de Navidad lleguen a tiempo — Al resto del mundo: antes del 1 de diciembre, y cuanto antes mejor si el destino es lejano. |

- Article on correos.es dated 30 Nov 2026, by "Equipo de Productos y Servicios de Correos". The wording is "antes del" (before): write "before 14 December", not "by".

### IT: Poste Italiane (parcels only)

Source: <https://www.media.poste.it/75c06240-479e-4cbd-947d-b580b6c9f802/file/comunicazione-natale-retail-peak-period-2026>

**Parcels only (not card deadlines)**

| To | Service | Last date | Applies to | Quote |
|---|---|---|---|---|
| domestic | Invii standard (national) | Tue 15 Dec | parcels | Per le consegne entro Natale, affida gli invii standard entro il 15 dicembre 2026 e gli invii express entro il 16 dicembre 2026. |
| domestic | Invii express (national) | Wed 16 Dec | parcels | Per le consegne entro Natale, affida gli invii standard entro il 15 dicembre 2026 e gli invii express entro il 16 dicembre 2026. |

- Letters/cards: not found as of 2026-12-04. The PDF is about parcels ("pacco"). No international date: the operating calendar (https://www.media.poste.it/fe94bda9-5a0d-4ddc-8d79-be473187db07/file/calendario-operativo-peak-period-2026) only says to check delivery times on poste.it.

### PT: CTT (not found)

Source: <https://www.ctt.pt/grupo-ctt/media/noticias/>

- Not found as of 2026-12-04. Checked the first news page, the help index and search.

### CZ: Česká pošta (not found)

Source: <https://www.ceskaposta.cz/vanoce>

- Not found as of 2026-12-04. The Christmas page has the heading "Kdy nejpozději poslat vánoční přání?" but gives no date: "Vánoční zásilky posílejte s předstihem. Doba doručení závisí na druhu služby a na tom, kam zásilku posíláte. Do zahraničí počítejte s delší cestou."
