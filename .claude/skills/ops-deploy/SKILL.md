---
name: ops-deploy
description: Ship sendchristmaspostcard to production with the Vercel CLI and verify it live. Use when asked to deploy, release, ship, go live, run a production migration, roll back, or check production after a change.
---

# Deploy to production

**Pushing to GitHub does not deploy.** The Vercel project is not connected to the repo. Production is whatever `deploy-prod.sh` last uploaded, always from a commit already on `origin/main`. Credentials come from the `ops-credentials` skill; the scripts read them themselves.

The main checkout (`/srv/projects/sendchristmaspostcard`) is shared by several agents at once. Deploy from a **clean detached worktree** of the pushed commit, never from a working tree: the script does this.

## Steps

1. **Verify the commit you will ship.** Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. Run the database-backed suite too (`dev-testing` skill) when the change touches orders, payments, fulfilment or the schema.
   Done when all are green; the one known lint warning (`_request` in `src/app/api/[...path]/route.ts`) is allowed.
2. **Secret scan.** The repo is public. Run `.claude/skills/ops-deploy/scripts/secret-scan.sh [range]` (default `origin/main..HEAD`).
   Done when it exits 0 silently. A hit is fixed by removing the value from the commit (amend or rewrite before pushing), not by ignoring it.
3. **Land on main.** Commit on a branch (conventional messages with the `Co-Authored-By` line), fast-forward `main` and run `git push origin main`.
   Done when `git rev-parse origin/main` is your commit.
4. **Migrate, only if `drizzle/` changed:** run `.claude/skills/ops-deploy/scripts/migrate-prod.sh`. Old code keeps serving until the deploy finishes, so a migration must work with both versions (add, don't rename or drop).
5. **Deploy:** run `.claude/skills/ops-deploy/scripts/deploy-prod.sh [commit]` (default `origin/main`). Use `DRY_RUN=1` to check the token, link and commit without deploying.
   Done when the alias is ready and IndexNow reports HTTP 200, HTTP 202, or no changed URLs. If IndexNow fails after promotion, production is already live. Retry with `python3 scripts/indexnow.py` from the deployed commit. The deploy machine keeps the last accepted page fingerprints in the shared Git directory.
6. **Verify live:** run `.claude/skills/ops-deploy/scripts/smoke-prod.sh`. It checks key pages and discovery files, routes quotes by supplier and lists the MCP tools. Then curl the specific thing you changed.
   Done when smoke prints `smoke: OK` **and** your change is visible on `https://sendchristmaspostcard.com`.

## Also

- **Env var changes** take effect only on the next deploy: set with `ops-credentials/scripts/vercel-env.sh`, then run steps 5–6.
- **Roll back** by redeploying the last good commit: `deploy-prod.sh <sha>`, then smoke-check.
- **Cron:** `vercel.json` runs `/api/cron/sweep` every 10 minutes (authorised by `CRON_SECRET`). It dispatches paid orders, resumes refunds, polls supplier status and redacts personal data after retention.
- **Live switch:** live orders need `LIVE_MODE_ENABLED=true`, a Stripe live key and a print.one key in production. Machine payments (`pay_with_mpp`) stay hidden until `MPP_ENABLED=true`.
- **A real end-to-end check:** production refuses `mode: "test"` on every surface, so run the test-mode flow (`/api/v1/orders` or MCP `prepare_postcard`, Stripe test card 4242 4242 4242 4242, then cancel) on a preview deployment or local dev (`dev-testing` skill). On production use only `scripts/smoke-prod.sh`, which is read-only and also checks that a `mode: "test"` quote is refused. Never create live orders to test; the owner places real ones.
