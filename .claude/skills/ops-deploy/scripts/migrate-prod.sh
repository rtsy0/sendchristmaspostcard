#!/usr/bin/env bash
# Apply drizzle migrations (./drizzle) to the PRODUCTION Neon database. Run before deploying
# code that needs a new migration. Pulls the production env to a private temp file, uses only
# DATABASE_URL, and deletes the file. Never prints the URL.
set -euo pipefail
SECRETS=${XMAS_SECRETS:-$HOME/.config/xmas-postcards}
MAIN=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
umask 077
E=$(mktemp "${TMPDIR:-/tmp}/scp-prod-env.XXXXXX"); trap 'rm -f "$E"' EXIT
(cd "$MAIN" && npx -y vercel@latest env pull "$E" --environment=production --yes --token "$(cat "$SECRETS/vercel_token")" >/dev/null 2>&1)
DB=$(grep -E '^DATABASE_URL=' "$E" | head -1 | cut -d= -f2- | tr -d '"')
[ -n "$DB" ] || { echo "DATABASE_URL not found in the production env pull" >&2; exit 1; }
echo "migrating host $(python3 -c 'import sys,urllib.parse;print(urllib.parse.urlparse(sys.argv[1]).hostname)' "$DB")" >&2
(cd "$MAIN" && env -u NEON_LOCAL_FETCH_ENDPOINT DATABASE_URL="$DB" npm run -s db:migrate)
