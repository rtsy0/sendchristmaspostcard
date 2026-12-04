---
name: dev-testing
description: Run sendchristmaspostcard's test suites, including the database-backed integration tests that skip without a database. Use when running, writing or debugging tests, when vitest reports skipped tests, or before merging changes to orders, payments, fulfilment, storage or the schema.
---

# Testing

| Check | Command | Notes |
|---|---|---|
| Unit + integration | `npm test` | Without `DATABASE_URL`, about 80 database-backed tests **skip**. |
| Types | `npm run typecheck` | Runs `next typegen` first. |
| Lint | `npm run lint` | One known warning: `_request` in `src/app/api/[...path]/route.ts`. |
| Build | `npm run build` | |
| Browser | `npm run e2e` | Playwright against `next start`, or `PLAYWRIGHT_BASE_URL`. |

Write the failing test first for logic (TDD). Pure logic lives in `src/core/*` and tests sit beside it. Cross-cutting checks live in `tests/` (`tests/discovery`, `tests/api`, `tests/mcp`).

## Full suite with a local database

```bash
eval "$(.claude/skills/dev-testing/scripts/local-db.sh)"
npx vitest run --maxWorkers=2 --testTimeout=60000 --hookTimeout=30000
```

Done when vitest reports **0 skipped** and 0 failed. On 2026-12-04 that was 646 passed across 42 files.

How it works:
- The app uses Neon's HTTP driver. `local-db.sh` starts `scp-test-pg` (Postgres 17) and `scp-test-neon` (`ghcr.io/timowilhelm/local-neon-http-proxy`), applies migrations, and prints `DATABASE_URL` and `NEON_LOCAL_FETCH_ENDPOINT`.
- The proxy holds the real connection, so the host in `DATABASE_URL` is ignored. The proxy must be on loopback; the db client refuses anything else.
- The containers persist and the script reuses them; it is idempotent. Run it again after a reboot.
- Another agent may be using the same database. Pass `SCP_TEST_DB=<name>` for a private pair, and remove it afterwards with `docker rm -f <name>-pg <name>-neon && docker network rm <name>-net`.
- Point tests only at a local database. The production `DATABASE_URL` is for `ops-deploy/scripts/migrate-prod.sh` alone.

## Testing against production

Production refuses `mode: "test"` on the website, REST, MCP and WebMCP (`test_mode` rule: `testModeAllowed` in `src/core/test-mode.ts`). Production checks are therefore read-only: `ops-deploy/scripts/smoke-prod.sh` and quotes without a `mode`. Never create a live order to test. Status lookups of old test orders still work.

Run end-to-end test-mode flows (prepare, Stripe test card 4242 4242 4242 4242, cancel) on a Vercel preview deployment or local dev, where `VERCEL_ENV` is not `production`.
