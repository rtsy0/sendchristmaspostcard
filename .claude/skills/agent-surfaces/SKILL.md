---
name: agent-surfaces
description: Everything AI agents read or install for sendchristmaspostcard — MCP server and tool descriptions, WebMCP, llms.txt and markdown twins, /.well-known files (ARD, agent card, agent-skills, MCP server card), OpenAPI, the published SKILL.md, the MCP Registry entry, the ChatGPT plugin and directory listings. Use when changing what agents see, fixing a discovery audit, publishing to the MCP Registry, rebuilding the ChatGPT plugin, or checking a listing.
---

# Agent surfaces

**Facts must agree everywhere.** Agents cross-check prices, dates and identity across surfaces and distrust a site that contradicts itself. Each surface renders shared data: prices from `PRICES`, dates from the `fulfilment-timing` tables, identity from `OWNER` (`src/content/legal.ts`) and `src/server/seo/site.ts`. Change the data, never a surface's copy of it.

## Map

| Surface | Source | Guarded by |
|---|---|---|
| MCP server `/mcp`: tools, instructions, UI | `src/app/mcp/route.ts`, `src/agent/tool-specs.ts`, `src/agent/tools.ts`, `src/agent/ui` | `tests/mcp/*` |
| WebMCP (in-browser tools) | `src/components/webmcp/WebMcpTools.tsx` (same specs) | |
| REST `/api/v1/*`, `/openapi.json` | `src/app/api/v1`, `src/server/http/openapi.ts`, `catalog.ts` | `tests/api/*` |
| `llms.txt`, `llms-full.txt`, `.md` twins of pages | `src/server/seo/content.ts` (markdown also served on `Accept: text/markdown` via `src/proxy.ts`) | `tests/discovery/routes.test.ts` |
| `/.well-known/*`: `ard.json`, `agent-card.json`, `ai-catalog.json`, `api-catalog`, `mcp/server-card.json`, `agent-skills/…`, `glama.json`, `mcp-registry-auth` | `src/app/.well-known/*/route.ts` → `src/server/seo/discovery.ts` | `tests/discovery/*` |
| JSON-LD (Organization, Product, FAQ, shipping) | `src/server/seo/jsonld.ts` | `tests/discovery/jsonld.test.ts`, `trust-signals.test.ts` |
| robots.txt, sitemap | `discovery.ts` (`robotsText`, `sitemapXml`) | |
| Published product skill | `skills/send-christmas-postcard/SKILL.md` = `SKILL_MARKDOWN` in `content.ts` | `tests/discovery/skill-file.test.ts` keeps them identical |
| MCP Registry entry | `server.json`; its `version` equals `MCP_SERVER_VERSION` in `src/server/seo/site.ts` (serverInfo, server card) | `tests/discovery/server-listing.test.ts`, publish script below |
| ChatGPT / Codex plugin | `plugins/chatgpt/` (manifest, skill copy, logo, review test cases) | sync test; build with `scripts/build-chatgpt-plugin.sh` → `dist/…zip` (not committed) |

Rules from `AGENTS.md` that bind every surface:
- Status endpoints and tools never return names, addresses or message text.
- Tool descriptions never echo user free text.
- Writes carry an explicit `test|live` mode. Production accepts only `live`: surface text must never offer test mode (guarded by `tests/discovery/no-test-mode.test.ts`).

## Gotchas

- **ARD identifiers** must match `^urn:air:[a-zA-Z0-9.-]+(:[a-zA-Z0-9._-]+)+$`, with only `:` between parts (`urn:air:sendchristmaspostcard.com:postcards:mcp`). This is a Lighthouse agentic-browsing audit.
- **`pay_with_mpp`** appears only when `MPP_ENABLED=true`. Reviewers reject tools that always error. The MPP lines in the MCP instructions and in the serverInfo, server card, agent card and ARD descriptions (`serviceDescription` in `site.ts`) follow the same flag. Static listings (`server.json`, the ChatGPT plugin, SKILL.md) cannot follow it, so they stay neutral about MPP.
- **Checkout links** are first-party: `sendchristmaspostcard.com/checkout/…`, which redirects to Stripe. They never contain the order reference.
- **Installs count:** a `npx skills add rtsy0/sendchristmaspostcard` run counts toward the skills.sh listing. Test installs go into a scratch folder, and only when asked.

## Publishing to the MCP Registry

1. Bump `version` in `server.json` and `MCP_SERVER_VERSION` in `src/server/seo/site.ts` together (a test keeps them equal); the registry rejects a version it already has. Commit and deploy if anything else changed (`ops-deploy`).
2. Run `.claude/skills/agent-surfaces/scripts/publish-mcp-registry.sh`. It checks the live domain proof against the local key, logs in with HTTP domain auth and publishes. Keys: `ops-credentials`.

Done when this shows the new version:
`curl -s "https://registry.modelcontextprotocol.io/v0.1/servers/com.sendchristmaspostcard%2Fpostcards/versions/latest"`

## Listings (as of 2026-12-04)

| Where | State |
|---|---|
| Official MCP Registry | `com.sendchristmaspostcard/postcards` v1.0.3 prepared, not yet published. v1.0.2 is live (published 2026-12-04). |
| Glama | Verified via `glama.json` |
| mcp.so | GitHub issue chatmcp/mcpso#8817 open. Faster route: the form at https://mcp.so/submit (sign in, "Remote Server"; free review or $39 instant). |
| skills.sh | Listed only after real installs |
| ChatGPT plugin directory | Package v1.0.2 ready (`scripts/build-chatgpt-plugin.sh`); its review note explains `pay_with_mpp`. Blocked on the owner's OpenAI identity verification and a demo video. |
| Claude connectors directory | Not submitted |

The prioritised owner actions (reviews, delivery proof, Stripe public details, directories) are in `docs/findability-2026-12-04.md`.

## Verify after a change

Run `.claude/skills/ops-deploy/scripts/smoke-prod.sh`, then fetch the surface you changed the way an agent would: `curl -H 'accept: text/markdown' …`, the MCP `tools/list` call in the smoke script, or the `.well-known` URL. Done when the live response shows the change and agrees with the other surfaces.
