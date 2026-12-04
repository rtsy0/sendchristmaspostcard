#!/usr/bin/env bash
# Check the local secrets folder without printing any value: each file present, private (600),
# with the expected prefix; and the Vercel token accepted by Vercel.
set -uo pipefail
S=${XMAS_SECRETS:-$HOME/.config/xmas-postcards}
check() { # file  expected-prefix-regex (empty = any)
  local f=$S/$1
  if [ ! -s "$f" ]; then echo "MISSING  $1"; return; fi
  local mode; mode=$(stat -c %a "$f")
  local head; head=$(head -c 12 "$f" | tr -d '[:space:]')
  if [ -n "$2" ] && ! [[ "$head" =~ $2 ]]; then echo "BAD-PREFIX $1 (expected $2)"; return; fi
  [ "$mode" = 600 ] && echo "ok       $1" || echo "ok       $1 (mode $mode: run chmod 600)"
}
check vercel_token ""
check stripe_test_secret '^(sk|rk)_test_'
check stripe_live_secret '^(sk|rk)_live_'
check stripe_live_webhook_secret '^whsec_'
check lob_test_secret '^test_'
check lob_live_secret '^live_'
check stannp_api_key ""
check printone_live_api_key ""
check print_file_url_secret ""
check admin_token ""
check openai_api_key '^sk-'
check agentmail_api_key ""
check mcp-registry-key.pem '^-----BEGIN'
check mcp-registry-auth.txt '^v=MCPv1'
check ora_ingest_key '^ora_sk_'
check ora_salt ""
printf 'vercel   '; npx -y vercel@latest whoami --token "$(cat "$S/vercel_token")" 2>&1 | grep -v -i token | tail -1
