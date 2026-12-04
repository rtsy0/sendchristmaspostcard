---
name: ops-credentials
description: Where every credential for sendchristmaspostcard lives and how to use one without exposing it. Use before any Vercel CLI or API call, env var change, provider API call (Stripe, Lob, Stannp, print.one, OpenAI), production database access or MCP Registry publish, and whenever a step seems to need a login, token or key.
---

# Credentials

**The secrets folder is the first stop.** Every credential the agents use is a file in `~/.config/xmas-postcards/` (override with `XMAS_SECRETS`). The Vercel CLI here has no saved login and needs none: pass `--token "$(cat ~/.config/xmas-postcards/vercel_token)"` on every call. Look in the folder before asking the owner for anything; asking for a token that is already on disk is the failure this skill exists to prevent.

Check the folder at any time (values never print):

```bash
.claude/skills/ops-credentials/scripts/check-secrets.sh
```

## The secrets folder

| File | What it is | Vercel env var |
|---|---|---|
| `vercel_token` | Vercel CLI and REST API (team `send-christmas-postcard`) | none: used to deploy and manage env |
| `stripe_test_secret` | Stripe test key (`sk_test_`/`rk_test_`) | `STRIPE_TEST_SECRET_KEY` |
| `stripe_live_secret` | Stripe live key | `STRIPE_LIVE_SECRET_KEY` |
| `stripe_live_webhook_secret` | Live webhook signing secret (`whsec_`) | `STRIPE_LIVE_WEBHOOK_SECRET` |
| `lob_test_secret` / `lob_live_secret` | Lob keys (`test_`/`live_`) | `LOB_TEST_API_KEY` / `LOB_LIVE_API_KEY` |
| `stannp_api_key` | Stannp key; test mode sends `test=true` | `STANNP_API_KEY` |
| `printone_live_api_key` | print.one key (live only; test orders use the mock) | `PRINTONE_LIVE_API_KEY` |
| `print_file_url_secret` | Signs the artwork URLs print.one fetches | `PRINT_FILE_URL_SECRET` |
| `admin_token` | `/admin`: HTTP Basic, any username, this as password | `ADMIN_TOKEN` |
| `openai_api_key` | Content moderation | `OPENAI_API_KEY` |
| `mcp-registry-key.pem` | Ed25519 key proving the domain to the MCP Registry | none (see `agent-surfaces` skill) |
| `mcp-registry-auth.txt` | Matching public proof line `v=MCPv1; k=ed25519; p=…` | `MCP_REGISTRY_AUTH` |
| `agentmail_api_key` | AgentMail API (agent inbox); the app does not use it | none |
| `ora_ingest_key` | ora Agent Front key (`ora_sk_`, scopes `agent-front:write`, `agent-front:serve`) | `ORA_INGEST_KEY` |
| `ora_salt` | Daily visitor pseudonymization salt for ora Agent Front | `ORA_SALT` |

Credentials that are **not** in the folder:
- **Vercel-managed:** `DATABASE_URL` (+ `PG*`/`POSTGRES_*`, Neon integration), `BLOB_READ_WRITE_TOKEN`, `PRIVATE_READ_WRITE_TOKEN`. Reach them with a production env pull into a private temp file. `ops-deploy/scripts/migrate-prod.sh` shows the pattern.
- **Generated, stored only in Vercel:** `CRON_SECRET`, `IP_HASH_SALT`, `STRIPE_TEST_WEBHOOK_SECRET`.
- **Not set in production:** provider webhook secrets (`LOB_*_WEBHOOK_SECRET`, `STANNP_WEBHOOK_SECRET`, `PRINTONE_WEBHOOK_SECRET`), so provider webhooks are rejected and status comes from the 10-minute sweep. Also unset: `STANNP_FIRST_CLASS` (UK cards go Standard Class) and `RESEND_API_KEY`.

## Using a secret

- Read it inline, at the point of use: `K=$(tr -d '[:space:]' < ~/.config/xmas-postcards/stripe_test_secret)`. Report only names, prefixes, lengths or a provider's yes/no.
- Temp files holding secrets: `umask 077`, a private `mktemp` path, deleted in a `trap`.
- The repo is **public**. A secret value goes in the secrets folder or a Vercel env var. Before a push, scan the diff (`ops-deploy` step 2).
- Quick validity checks:
  - Stripe: `curl -s -u "$K:" https://api.stripe.com/v1/account`.
  - Vercel: `npx -y vercel@latest whoami --token …`.

## Vercel env vars

```bash
.claude/skills/ops-credentials/scripts/vercel-env.sh ls                                   # names, types, targets
.claude/skills/ops-credentials/scripts/vercel-env.sh set KEY FILE TYPE TARGETS            # upsert from a file
DRY_RUN=1 .claude/skills/ops-credentials/scripts/vercel-env.sh set …                      # preview, value hidden
```

- **Types:**
  - `sensitive` is for secrets, production only. It can never be read back: `vercel env pull` returns a placeholder, so never use a pulled sensitive value.
  - `encrypted` is for secrets needed in preview or development too.
  - `plain` is for flags (`LIVE_MODE_ENABLED`, `MPP_ENABLED`, `SITE_URL`, `PRINTONE_CAMPAIGN_A6`, `ORA_DOMAIN_ID`).
- **An env change ships with the next deploy** (`ops-deploy` skill). Redeploy, then verify the behaviour that depends on it.
- **The project link** is `.vercel/project.json` in the main checkout (`git worktree list | head -1`). It is gitignored, so T3 worktrees lack it, and the scripts read it from the main checkout. If it is missing, relink:
  `npx -y vercel@latest link --yes --project sendchristmaspostcard --scope send-christmas-postcard --token "$(cat ~/.config/xmas-postcards/vercel_token)"`.
- **`.env.local` is stale.** It was pulled from the previous Vercel team and holds development values only, with no database. Use the `dev-testing` skill for a database.

## Adding or rotating a credential

1. Get the value from the owner with T3's `request_secret` (`delivery: "file"`). Never ask for it in chat.
2. `install -m600 "<delivered file>" ~/.config/xmas-postcards/<name>`. Then run `check-secrets.sh`; add a `check` line for a new file.
3. Validate it against the provider (a read-only call).
4. `vercel-env.sh set <VAR> ~/.config/xmas-postcards/<name> sensitive production`.
5. Redeploy and verify (`ops-deploy`).
6. Update the table above.

Done when the provider accepts the key, `vercel-env.sh ls` shows the var, and production behaves accordingly.

## Owner-only

Dashboards with no API key on this machine need the owner: Stripe settings, Lob, Stannp and print.one dashboards, the Vercel billing and integrations UI, and the OpenAI platform. Say exactly which page and setting, and what to send back.
