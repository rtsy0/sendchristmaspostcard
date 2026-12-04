# Agent findability and trust audit, 4 December 2026

How AI agents find, check and trust sendchristmaspostcard.com: what the research says, what the live site does, what changed in code on branch `t3/agent-findability-audit`, and what only the owner can do.

**Short version.** The site is already easy for agents to find and use. Crawlers aren't blocked, every discovery file resolves, and the MCP server initializes and lists clear, well-annotated tools. The weak point is trust, not findability. An agent can't confirm a street address, can't find a single independent review, and (until this branch) the markdown pages that assistants read never said who runs the business. Most of what's left is owner work: proof of delivery, reviews, an address on the imprint, the Stripe dashboard, and listings inside Claude and ChatGPT.

---

## 1. How each agent type finds and picks merchants

### Shopping agents in ChatGPT and Gemini (feeds and protocols)

- **ChatGPT shopping.** Results are organic and unsponsored. Products come from merchant feeds or third-party providers ([OpenAI help: Shopping with ChatGPT](https://help.openai.com/en/articles/11128490-shopping-with-chatgpt)). When several merchants sell the same item, ranking looks at availability, price, quality, primary seller and checkout support ([OpenAI: Buy it in ChatGPT](https://openai.com/index/buy-it-in-chatgpt/)). That post is from 2025, so it may be out of date.
- **OpenAI is retiring standalone Instant Checkout.** It now favours discovery plus checkout on the merchant's own site. Merchants apply to share a product feed, and there's a waitlist. Shopify and Etsy catalogs are included automatically. *"Shopping is currently live for ChatGPT users in the U.S."* A self-serve merchant platform is planned ([chatgpt.com/merchants](https://chatgpt.com/merchants)). Feeds are built on the Agentic Commerce Protocol, and onboarding is limited to approved partners ([OpenAI commerce docs: key concepts](https://developers.openai.com/commerce/guides/key-concepts)).
- **Google checkout in AI Mode and Gemini (UCP).** It's available to *"select US merchants"* for products eligible in the US, Canada and Australia. The merchant stays merchant of record ([Merchant Center help 16837055](https://support.google.com/merchants/answer/16837055), [onboarding 16992327](https://support.google.com/merchants/answer/16992327), [UCP FAQ](https://developers.google.com/merchant/ucp/faq)).
- **Google free listings (Merchant Center)** support Poland ([Free listings for products](https://support.google.com/merchants/answer/13889434)).
- **Stripe's Agentic Commerce Suite** launched through platforms such as Wix, WooCommerce and BigCommerce, plus a waitlist ([Stripe newsroom](https://stripe.com/newsroom/news/agentic-commerce-suite)). I found no 2026 source that lists supported merchant countries.
- **Verdict.** ACP and UCP checkout aren't realistically open to a Polish sole trader before Christmas 2026. Merchant Center free listings are open. A feed would also put the products in Google Shopping, which Gemini and AI Mode draw on.

### Web-searching assistants (Claude, ChatGPT search, Perplexity, Google AI Mode)

- **ChatGPT search** depends on **OAI-SearchBot**. Sites that opt out *"will not be shown in ChatGPT search answers."* OpenAI recommends allowing it and its IP ranges. **ChatGPT-User** (fetches a user asked for) isn't used to decide search inclusion ([OpenAI: Overview of crawlers](https://developers.openai.com/api/docs/bots)).
- **Claude** has three agents. **ClaudeBot** crawls for training, **Claude-SearchBot** for search quality, and **Claude-User** fetches what a user asked for. Blocking the last two *"may reduce visibility"* ([Anthropic support 8896518](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)).
- **Google AI Overviews and AI Mode** have *"no additional requirements"* and need no special optimisation beyond normal SEO. That includes letting robots.txt *and your CDN or hosting* allow crawling ([Google: AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)).
- **Trust checks.** I found no official source that lists the checks assistants run before recommending a purchase. The repeated advice (who runs it, independent mentions, known payment provider) is sensible but unpublished practitioner wisdom, not a documented ranking signal. Treat it as hypothesis.

### Browser agents

- Bot protection is the main way browser agents get blocked. Cloudflare has a "signed agents" class (ChatGPT agent, Browserbase and others) that verifies agents with Web Bot Auth ([Cloudflare blog: signed agents](https://blog.cloudflare.com/signed-agents/), [Cloudflare docs](https://developers.cloudflare.com/bots/concepts/bot/signed-agents)).
- Vercel allows verified bots by default even with its Bot Protection ruleset on, and AI Assistants default to Allow ([Vercel bot management](https://vercel.com/docs/bot-management), [verified bots](https://vercel.com/docs/botid/verified-bots)). This site uses neither BotID nor a challenge on public pages (see the audit).

### MCP clients and directories

- **MCP Registry.** The official registry is a *metaregistry*. Clients usually consume it through subregistries that add their own metadata ([MCP Registry: about](https://modelcontextprotocol.io/registry/about)). `description` is capped at **100 characters** and *"should focus on capabilities"* ([server.json schema 2025-12-11](https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json)). That one line is what directories show.
- **Claude's Connectors Directory.** Remote MCP servers are submitted through Anthropic's portal, scanned, and listed as *Community*, with optional deeper *Verified* review ([Claude docs: submission](https://claude.com/docs/connectors/building/submission), [review criteria](https://claude.com/docs/connectors/building/review-criteria)). A listing there puts the server **inside Claude's own connector picker**, which a general registry can't do.
- **ChatGPT apps and plugins.** Apps are now submitted as plugins. They need a verified publisher identity and correct tool annotations, and *"Projects with EU data residency cannot submit plugins that contain apps"* ([OpenAI: app submission](https://developers.openai.com/apps-sdk/deploy/submission), [app submission guidelines](https://developers.openai.com/apps-sdk/app-submission-guidelines)).

### What the studies say about agent choices

- **ACES** (Allouah et al., arXiv [2508.02630](https://arxiv.org/abs/2508.02630), v3 Dec 2025) put vision-language shopping agents in a randomised mock storefront.
  - Agents penalise price and reward ratings and review counts, but sensitivities "vary sharply" between models.
  - Position effects are large: up to 7× for Claude Sonnet 4 moving from slot 8 to slot 1.
  - Agents penalise "sponsored" tags and reward platform endorsements.
  - So reviews and ratings matter, and results move when models update. This supports Instinct's point 7.
- **llms.txt** ([Ahrefs, 2026](https://ahrefs.com/blog/llmstxt-study/)) studied **137,210 domains** (not 137K files):
  - ~28% publish an llms.txt.
  - ~97% of ~38K valid files got **no requests** in May 2026.
  - 77% of the bots that did fetch them weren't AI tools.
  - So it's a weak lever, though cheap to keep. Instinct's point 9 holds.

### Structured data that's documented to matter

- Google's Organization markup has no required fields. `sameAs`, `logo`, contact details, `taxID` and `hasMerchantReturnPolicy` feed the merchant knowledge panel. The logo must be **at least 112×112 px** in a format Google Images supports ([Google: Organization](https://developers.google.com/search/docs/appearance/structured-data/organization)).
- An organisation-level return policy can be given as `merchantReturnLink`, or as `applicableCountry` + `returnPolicyCategory` (up to 50 countries) ([Google: MerchantReturnPolicy](https://developers.google.com/search/docs/appearance/structured-data/return-policy)). Since Nov 2025, merchants can also set shipping and return policies in Search Console, and those **override** markup ([Search Central blog](https://developers.google.com/search/blog/2025/11/more-ways-to-share-shipping)).
- **Never** add `AggregateRating` or `Review` markup without real reviews. Nothing on this branch adds any.

### What's hype

- **"Agent SEO" files as ranking levers.** llms.txt, ARD and ai-catalog cost little and help agents that are already here, but no evidence shows they bring traffic (Ahrefs, above).
- **Directory counts.** Directories are a phone book. Only the in-product ones (Claude connectors, ChatGPT plugins) put you in front of users at decision time.
- **"Optimise for AI Overviews."** Google says there's nothing extra to do (above).
- **Agentic checkout for small EU merchants this season.** It's US-first and gated (above).

---

## 2. Live audit (fetched 4 Dec 2026, 14:10 UTC)

| Surface | Result |
| --- | --- |
| `robots.txt` | `User-agent: *` `Allow: /`, `Content-Signal: search=yes, ai-input=yes, ai-train=no`, sitemap and Agentmap lines. No AI crawler is blocked. No change needed. |
| Crawler access | `/`, `/llms.txt` and `/legal/imprint` all return **200** for OAI-SearchBot, ChatGPT-User, GPTBot, ClaudeBot, Claude-User, Claude-SearchBot, PerplexityBot, Perplexity-User, Googlebot, bingbot, curl and python-requests. No challenge pages. The code has no BotID or firewall rule on pages (`vercel.json` holds only a cron). Caveat: tested from one IP with spoofed UAs, so IP-based Vercel rules aren't proven. |
| `sitemap.xml` | 21 URLs with hreflang for 11 languages. |
| `llms.txt`, markdown twins | Present and detailed. **Gap (fixed):** neither said who runs the service or linked the imprint, terms or privacy pages. The proxy serves these twins to Claude-User, ChatGPT-User and the other AI UAs instead of HTML, so those agents never saw the JSON-LD or footer legal links. |
| `/.well-known/` | `ard.json`, `api-catalog`, `ai-catalog.json`, `agent-card.json`, `agent-skills/index.json` and `mcp/server-card.json` return 200. `security.txt` returns 404 (optional, see owner list). |
| JSON-LD | Organization and WebSite on every page; Service and 13 Products on home; FAQPage on /faq. **Gaps (fixed):** the logo was `favicon.ico` (not a supported 112 px+ image), `sameAs` had only GitHub, and there was no organisation-level return policy or contact URL. |
| Imprint | Legal name, sole proprietorship in CEIDG, NIP 5273168534, email. **No street address, and no link to the register (link fixed).** |
| MCP `/mcp` | `initialize` returns `protocolVersion 2025-11-25` with clear `instructions`. `tools/list` returns 7 tools, each with a title, a "use when…" description, an output schema and annotations (`readOnlyHint` and so on). Also one MCP App resource. **Strong. No change made.** |
| MCP Registry | `com.sendchristmaspostcard/postcards` v1.0.1 is active, published 2026-12-04 04:28 UTC ([API entry](https://registry.modelcontextprotocol.io/v0.1/servers/com.sendchristmaspostcard%2Fpostcards/versions/latest)). |
| Glama | Listed at [glama.ai/mcp/servers/rtsy0/sendchristmaspostcard](https://glama.ai/mcp/servers/rtsy0/sendchristmaspostcard), license grade A. |
| mcp.so | [chatmcp/mcpso#8817](https://github.com/chatmcp/mcpso/issues/8817) was opened **2026-12-04 04:25 UTC**, about 10 hours before this audit. It isn't stalled yet. Recheck after a week. |
| GitHub repo | Public, description and homepage set, **no topics**, 0 stars. |
| Stripe Checkout | The session set no seller text. Business name and support email come from dashboard settings I can't see (fixed in code, plus an owner action). |

### Inconsistent facts found (not changed; outside my remit)

1. **Where cards are printed.** llms.txt, `index.md` and `productSummary` in `src/server/seo/content.ts` say *"printed in the Netherlands, the US or the UK depending on destination."* The footer (`SiteFooter.tsx`), the FAQ and terms §1 say *Netherlands* only. A live `mode: "live"` quote for the US returns order-by 2026-12-08 with 5–14 days, which is the print.one worldwide rule, so the Lob route isn't active in live. Today the llms.txt wording overstates it. This depends on local-route activation, which overlaps the cutoff rework, so I left it for the coordinator.
2. **`Google-Extended`** in the proxy's `AGENT_UA` regex is a robots.txt token, not a user-agent, so it never matches. It's harmless.

---

## 3. What changed on this branch

| Commit | Change | Files |
| --- | --- | --- |
| `feat(seo): fuller Organization JSON-LD` | Logo is now `/icon.png` (512×512 PNG). `sameAs` adds the MCP Registry entry (the reverse-DNS name proves domain control) and the Glama listing. Adds organisation-level `hasMerchantReturnPolicy` (`MerchantReturnNotPermitted` + terms link, matching the product offers and terms §6), a top-level `email`, `description` and `contactPoint.url` → `/contact`. | `src/server/seo/site.ts`, `src/server/seo/jsonld.ts` (only `organizationJsonLd` and a new constant above it; `shippingDetails` and `productJsonLd` untouched), tests |
| `feat(discovery): say who runs the service` | New **"Who runs this service"** section in `llms.txt`, `llms-full.txt` and `index.md`: operator, CEIDG registration, NIP, support email, Stripe, and links to imprint, terms and privacy. The imprint now links the official [CEIDG company search](https://www.biznes.gov.pl/pl/wyszukiwarka-firm/) and says to search by NIP. There's no stable per-entry deep link, so I didn't invent one. | `src/content/legal.ts` (exports `OWNER_REGISTER` and `REGISTER_SEARCH_URL`; imprint text), `src/server/seo/content.ts` (new `operator` section; `priceAndCutoffTables` untouched), tests |
| `feat(checkout): name the seller on Stripe Checkout` | `custom_text.submit.message` now reads: *"Send Christmas Postcard is a service of Roman Tsyolkovskyi (sole proprietorship, Poland, NIP 5273168534). Questions about this order: hello@sendchristmaspostcard.com."* | `src/server/payments/stripe.ts`, `stripe.test.ts` |

Every new fact comes from `OWNER`, `CONTACT_EMAIL` or links I confirmed live today. No review or rating markup, no placeholders, no invented address.

**Not changed, on purpose:**
- **robots.txt** is already right.
- **MCP tool descriptions** are already strong.
- **Country landing pages** ("send a Christmas postcard to Germany") would repeat order-by dates while you rework them. Build them after that lands, and only for countries without a localized page. English "to the US" and "to the UK" pages are the obvious candidates.
- **No shared-contract edits.** Nothing is proposed for `constants.ts`, `schemas.ts` or `contracts.ts`.

---

## 4. Owner actions, in priority order

### 1. Send real cards and publish dated proof (highest payoff, ~1 week)
1. Order 5–10 **live** cards to friends in at least 4 countries (e.g. PL, DE, GB, US). Note each order date.
2. As they arrive, ask each recipient for a photo of the card in their hand or on their doormat, plus the arrival date. Get their consent to publish, and crop out their address.
3. Publish a short dated log ("ordered 5 Dec, arrived Berlin 9 Dec…") as a page or GitHub Discussion, then ask the coordinator to link it from the home page, llms.txt and `sameAs`.
4. Why: it answers "is this real?", the question an assistant can't settle from your own site, and it supports the delivery estimates.

### 2. Get independent reviews on Trustpilot
1. Claim the free profile: <https://business.trustpilot.com/signup>, using `sendchristmaspostcard.com` as the domain.
2. Invite **every** real customer, not only happy ones. No incentives ([Trustpilot guidelines for businesses](https://legal.trustpilot.com/for-businesses/guidelines-for-businesses)).
3. Once the profile exists, add its URL to `PROFILE_URLS` in `src/server/seo/site.ts`.
4. **Don't** add rating markup to the site. Agents can read Trustpilot directly.
5. **Skip Google Business Profile.** Online-only businesses that don't meet customers in person aren't eligible ([GBP eligibility](https://support.google.com/business/answer/13763036), [policies overview](https://support.google.com/business/answer/13762416)). This corrects Instinct's point 3.

### 3. Make the seller identity match everywhere
1. **Stripe → Settings → Public details:** <https://dashboard.stripe.com/settings/public>. Set:
   - **Public business name:** `Send Christmas Postcard`
   - **Support email:** `hello@sendchristmaspostcard.com`
   - **Support URL:** `https://sendchristmaspostcard.com/contact`
   - **Website:** `https://sendchristmaspostcard.com`
   - **Statement descriptor:** e.g. `SENDXMASPOSTCARD` (max 22 characters)

   Do this in both test and live mode.
2. **Stripe → Branding:** <https://dashboard.stripe.com/settings/branding>. Upload the logo (`src/app/icon.png`) and the brand colour.
3. **Imprint address.** The imprint has no geographic address. EU law asks information-society services and distance sellers to give one: E-Commerce Directive 2000/31/EC Art. 5(1)(b) ([EUR-Lex](https://eur-lex.europa.eu/eli/dir/2000/31/oj)) and Consumer Rights Directive 2011/83/EU Art. 6(1)(c) ([EUR-Lex](https://eur-lex.europa.eu/eli/dir/2011/83/oj)). This isn't legal advice, so check with an adviser. If you add one, use the address in your CEIDG entry (or a correspondence address you're allowed to publish). Put it in `OWNER` in `src/content/legal.ts` and `address.streetAddress`/`postalCode`/`addressLocality` in `organizationJsonLd`.
4. **Per-entry register link.** Look up your entry at <https://www.biznes.gov.pl/pl/wyszukiwarka-firm/> (search NIP 5273168534). If the result page has a stable URL, give it to the coordinator to replace the search link on the imprint.

### 4. Get listed where agents pick tools at decision time
1. **Claude Connectors Directory:**
   1. Read the [submission docs](https://claude.com/docs/connectors/building/submission) and [review criteria](https://claude.com/docs/connectors/building/review-criteria).
   2. Test `https://sendchristmaspostcard.com/mcp` as a custom connector in Claude and with the MCP Inspector.
   3. Submit from your claude.ai organisation's admin settings, or the directory management page the docs name.
2. **ChatGPT plugin** (`plugins/chatgpt/`):
   1. Verify your OpenAI organisation (publisher identity must match: use "Send Christmas Postcard" / Roman Tsyolkovskyi as on the imprint).
   2. Test in Developer Mode.
   3. Submit through the plugin portal per [OpenAI: app submission](https://developers.openai.com/apps-sdk/deploy/submission). Don't use an EU-data-residency project, which can't submit apps.
3. **mcp.so:** if [#8817](https://github.com/chatmcp/mcpso/issues/8817) has no reply by about 11 Dec, use the submit form on <https://mcp.so> or comment once on the issue.
4. **GitHub topics** (helps GitHub and directory crawlers classify the repo):
   ```
   gh repo edit rtsy0/sendchristmaspostcard --add-topic mcp --add-topic mcp-server --add-topic christmas --add-topic postcards --add-topic agentic-commerce --add-topic openapi
   ```

### 5. Independent mentions (launch post, newsletter, blog)
1. Write one honest launch post, e.g. "I built a postcard service AI agents can order from", on a platform with its own domain authority: Show HN (<https://news.ycombinator.com/submit>), dev.to, or a relevant newsletter. Include the delivery log from action 1.
2. Add any mention that really exists to `PROFILE_URLS` only if it's a profile you control. Leave press links out of `sameAs`.

### 6. Sharpen the one-line MCP description (needs a registry republish)
The registry `description` (100 characters max) is the line directories show. The current *"Design, print and mail real Christmas postcards worldwide."* doesn't mention price, physical cards or test mode. A candidate (96 characters):

> `Print and mail real paper Christmas postcards worldwide from €3.25 with postage. Free test mode.`

1. If you agree, change `DESCRIPTION` in `src/server/seo/site.ts` (it also feeds meta descriptions, ARD and the server card) and `server.json`.
2. Bump the version and republish with `mcp-publisher publish` ([registry docs](https://modelcontextprotocol.io/registry/about)).

Do it after the cutoff work, so the wording and the dates ship together.

### 7. Google Merchant Center free listings (optional, low effort, slow review)
1. Create an account at <https://merchants.google.com> (Poland is a supported country: [free listings](https://support.google.com/merchants/answer/13889434)).
2. Verify and claim `sendchristmaspostcard.com`.
3. Let Google read the Product markup, or upload a feed.
4. Set shipping and returns in Search Console's merchant settings ([Search Central blog](https://developers.google.com/search/blog/2025/11/more-ways-to-share-shipping)). They override markup, so keep them in step with the terms.

Review can take days, so the value is mainly for next season.

### 8. Test the assistants yourself and log the results
Once a week until Christmas:
1. Ask ChatGPT (search on), Claude (web search on), Gemini and Perplexity: *"send a printed Christmas postcard to Germany"*, *"cheapest way to mail a real Christmas postcard to the US"*, and *"is sendchristmaspostcard.com legit?"*
2. Log the date, model, whether you were named, who was named instead, and which pages were cited.
3. Keep the log in `docs/`. It's the only direct measure of whether any of this works.

### 9. Small hygiene (optional)
- Add `/.well-known/security.txt` (RFC 9116) with `Contact: mailto:hello@sendchristmaspostcard.com` and an `Expires` date within a year. Today it returns 404.
- Reconcile "printed in the Netherlands" against "NL, US or UK" across llms.txt, the footer, the FAQ and terms §1 once local routes go live (see §2).

---

## 5. Instinct's advice, checked

| # | Claim | Verdict |
| --- | --- | --- |
| 1 | Verifiable identity: address and register link | **Partly right.** The NIP and CEIDG registration were already on the imprint and in JSON-LD. The register link is now added. The street address is still missing (owner action 3). WHOIS privacy is normal and not a documented signal. |
| 2 | Proof of delivery | **Right**, and the highest payoff (owner action 1). |
| 3 | Trustpilot or Google Business Profile | **Trustpilot yes. GBP no:** online-only businesses are ineligible. |
| 4 | Order-by dates inconsistent | The coordinator is handling this. I also found a print-location inconsistency (§2). |
| 5 | Business name at Stripe checkout | **Right.** Seller text added in code; dashboard settings are owner action 3. |
| 6 | `sameAs` links; Merchant Center | **Done** for the GitHub, MCP Registry and Glama links. Merchant Center is optional (owner action 7). |
| 7 | How agents choose | **Consistent with sources.** ACES confirms price, rating and review sensitivity and drift between models. The assistant trust checklist is plausible but undocumented. |
| 8 | Payoff order | **Agree**, except Google Business Profile, plus Claude and ChatGPT directory listings ranked above generic directories. |
| 9 | llms.txt and directories are weak | **Supported** by Ahrefs for llms.txt. The exceptions are in-product directories. |

---

## 6. Verification

- `npm test`: 40 files passed, 1 skipped; 541 tests passed, 81 skipped. The skipped ones are the `describe.skipIf(!hasDb)` Postgres suites in `tests/api/rest.test.ts`, `src/server/uploads/service.test.ts`, `src/server/security/idempotency.test.ts` and others like them, because there's no `DATABASE_URL`.
- `npm run typecheck`: passes.
- `npm run lint`: 0 errors, 1 warning (`_request` unused in `src/app/api/[...path]/route.ts`), which was already there.
- `npm run build`: passes.
- New tests: `tests/discovery/trust-signals.test.ts` and one case in `src/server/payments/stripe.test.ts`. I wrote them first and saw them fail.
