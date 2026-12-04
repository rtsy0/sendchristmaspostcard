#!/usr/bin/env bash
# Scan the lines a push would add (default range origin/main..HEAD) for secrets and personal
# email addresses. The repo is PUBLIC. Prints offending lines and exits 1; silent + exit 0 when clean.
set -uo pipefail
RANGE=${1:-origin/main..HEAD}
# The scanner itself is excluded: its patterns would match themselves.
ADDED=$(git diff "$RANGE" -- . ':!.claude/skills/ops-deploy/scripts/secret-scan.sh' | grep -E '^\+' | grep -vE '^\+\+\+ ')
HITS=$(printf '%s\n' "$ADDED" | grep -nE '(sk_(test|live)_[A-Za-z0-9]{8,}|rk_(test|live)_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9]{8,}|vercel_blob_rw_|npg_[A-Za-z0-9]{8,}|postgres(ql)?://[^ "]*:[^ "@$][^ "@]*@|BEGIN [A-Z ]*PRIVATE KEY|Bearer [A-Za-z0-9._-]{20,})')
MAILS=$(printf '%s\n' "$ADDED" | grep -noE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' \
  | grep -vE '@(sendchristmaspostcard\.com|anthropic\.com|openai\.com|example\.(com|org)|users\.noreply\.github\.com)$')
[ -z "$HITS$MAILS" ] && exit 0
echo "possible secrets / personal emails in $RANGE:" >&2
printf '%s\n%s\n' "$HITS" "$MAILS" | sed '/^$/d' | cut -c1-160 >&2
exit 1
