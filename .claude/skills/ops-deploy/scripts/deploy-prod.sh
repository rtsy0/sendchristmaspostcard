#!/usr/bin/env bash
# Deploy a pushed commit to production from a clean, detached worktree, so other agents'
# uncommitted changes in the shared checkout never ship.
#   .claude/skills/ops-deploy/scripts/deploy-prod.sh [commit]      (default: origin/main)
#   DRY_RUN=1 ...deploy-prod.sh   checks token, link, commit and worktree, and checks the token with `vercel whoami`; deploys nothing
set -euo pipefail
SECRETS=${XMAS_SECRETS:-$HOME/.config/xmas-postcards}
TOKEN_FILE=$SECRETS/vercel_token
[ -s "$TOKEN_FILE" ] || { echo "missing $TOKEN_FILE: see the ops-credentials skill" >&2; exit 1; }
MAIN=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
[ -f "$MAIN/.vercel/project.json" ] || { echo "missing $MAIN/.vercel/project.json: see the ops-credentials skill (Vercel link)" >&2; exit 1; }

git -C "$MAIN" fetch -q origin main
SHA=$(git -C "$MAIN" rev-parse "${1:-origin/main}^{commit}")
git -C "$MAIN" merge-base --is-ancestor "$SHA" origin/main \
  || { echo "$SHA is not on origin/main: push it first (production = what GitHub has)" >&2; exit 1; }

W=$(mktemp -d "${TMPDIR:-/tmp}/scp-deploy.XXXXXX"); rmdir "$W"
LOG=$(mktemp "${TMPDIR:-/tmp}/scp-deploy-log.XXXXXX")
trap 'git -C "$MAIN" worktree remove --force "$W" 2>/dev/null || rm -rf "$W"; rm -f "$LOG"' EXIT
git -C "$MAIN" worktree add -q --detach "$W" "$SHA"
cp -r "$MAIN/.vercel" "$W/"
ln -s "$MAIN/node_modules" "$W/node_modules"

echo "deploying $(git -C "$W" log --oneline -1)" >&2
if [ -n "${DRY_RUN:-}" ]; then
  (cd "$W" && npx -y vercel@latest whoami --token "$(cat "$TOKEN_FILE")" 2>&1 | grep -v -i token | tail -1)
  echo "dry run: not deployed" >&2; exit 0
fi
set +e
(cd "$W" && timeout 900 npx -y vercel@latest deploy --prod --yes --token "$(cat "$TOKEN_FILE")") >"$LOG" 2>&1
STATUS=$?
set -e
grep -v -i token "$LOG" | grep -E "Production|Error|error|ready" || true
if [ "$STATUS" -ne 0 ]; then
  echo "deploy failed (exit $STATUS); last lines:" >&2
  grep -v -i token "$LOG" | tail -15 >&2 || true
  exit "$STATUS"
fi

# An older rollback target may predate IndexNow. Every release that supports it
# submits after Vercel has promoted the canonical domain.
if [ -f "$W/scripts/indexnow.py" ]; then
  (cd "$W" && python3 scripts/indexnow.py) || {
    echo "Production deployed. Retry the IndexNow notification from commit $SHA with: python3 scripts/indexnow.py" >&2
    exit 1
  }
fi
