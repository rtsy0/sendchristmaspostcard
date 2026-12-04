<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project: Send Christmas Postcard (sendchristmaspostcard.com)

Agent-first service that prints and mails real Christmas postcards (fulfilment: print.one). One Next.js app serves the site, REST API (`/api/v1`), MCP (`/mcp`), WebMCP and discovery files over one domain core.

- **Shared contracts — do not change without the coordinator:** `src/core/constants.ts`, `src/core/schemas.ts`, `src/server/contracts.ts`.
- **Layout:** `src/core/*` pure logic (no I/O); `src/server/*` services with I/O; `src/agent/*` tool definitions shared by MCP + WebMCP; `src/app/*` routes and pages.
- **Money** is integer minor units. **Modes** `test|live` are explicit on every write; never default to live. Production (`VERCEL_ENV=production`) accepts only `live` on every surface (`testModeAllowed` in `src/core/test-mode.ts`); `test` works only in local dev and Vercel previews.
- **Never** return names, addresses or message text from status endpoints/tools. Never echo user free-text into tool descriptions.
- **Secrets** come from env only (`.env.local`, never committed — this repo is PUBLIC).
- **Ops skills** in `.claude/skills/` (Codex: read the matching `SKILL.md` first): `ops-credentials` (every token and key is a file in `~/.config/xmas-postcards/`; the Vercel CLI takes `--token` from there, so look before asking the owner), `ops-deploy` (pushing does not deploy), `dev-testing` (local database for the full suite), `fulfilment-timing` (order-by dates, routing), `agent-surfaces` (discovery files, MCP Registry, listings).
- **Tests:** `npm test` (vitest), `npm run typecheck`, `npm run lint`, `npm run build`. Write tests first for logic.
- **Commits:** small, conventional (`feat:`, `fix:`, `test:`, `docs:`), each ending with the `Co-Authored-By` line given in the task brief.
