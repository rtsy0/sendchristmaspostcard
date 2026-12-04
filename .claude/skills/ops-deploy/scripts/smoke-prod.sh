#!/usr/bin/env bash
# Read-only production smoke check: key pages and discovery files answer 200, quotes route each
# country to its supplier's dates, and MCP lists its tools. Creates nothing.
#   .claude/skills/ops-deploy/scripts/smoke-prod.sh [base-url]
set -uo pipefail
B=${1:-https://sendchristmaspostcard.com}
FAIL=0
for p in / /pricing /pricing.md /faq /create /llms.txt /openapi.json /.well-known/ard.json \
         /.well-known/agent-card.json /.well-known/mcp/server-card.json /api/v1/designs /api/v1/cutoffs; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$B$p"); printf '%s %s\n' "$c" "$p"; [ "$c" = 200 ] || FAIL=1
done
echo "== quote without mode/format (US→Lob, GB→Stannp, else print.one)"
curl -s -X POST "$B/api/v1/quotes" -H 'content-type: application/json' \
  -d '{"countries":["US","GB","DE","NL","CA"],"currency":"EUR"}' | python3 -c '
import json,sys
d=json.load(sys.stdin)
for l in d["lines"]: print(l["country"], l["orderBy"][:10], l["estimatedDeliveryDays"], l["unitPrice"]["formatted"])
print("nextPrintRun", d["nextPrintRun"])' || FAIL=1
if [ "$B" = https://sendchristmaspostcard.com ]; then
  echo "== production refuses test mode (quote with mode=test must be 400)"
  c=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/quotes" -H 'content-type: application/json' \
    -d '{"countries":["DE"],"currency":"EUR","mode":"test"}'); printf '%s\n' "$c"; [ "$c" = 400 ] || FAIL=1
fi
echo "== MCP tools/list"
curl -s -X POST "$B/mcp" -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | python3 -c '
# Streamable HTTP may answer as SSE ("data: {...}") or as plain JSON (e.g. when a gateway relays /mcp).
import json,sys
body = sys.stdin.read().strip()
if not body.startswith("{"):
    body = "\n".join(l[6:] for l in body.splitlines() if l.startswith("data: "))
names = [t["name"] for t in json.loads(body)["result"]["tools"]]
print(", ".join(names))
missing = {"list_designs", "quote_postcard", "prepare_postcard", "get_order_status"} - set(names)
sys.exit(f"missing tools: {sorted(missing)}" if missing else 0)' || FAIL=1
[ $FAIL -eq 0 ] && echo "smoke: OK" || { echo "smoke: FAILED" >&2; exit 1; }
