#!/usr/bin/env bash
# Publish server.json to the official MCP Registry as com.sendchristmaspostcard/postcards.
# Bump "version" in server.json first: the registry rejects a version it already has.
# Auth is the HTTP domain proof: https://sendchristmaspostcard.com/.well-known/mcp-registry-auth
# must serve the public line in mcp-registry-auth.txt (Vercel env MCP_REGISTRY_AUTH).
set -euo pipefail
SECRETS=${XMAS_SECRETS:-$HOME/.config/xmas-postcards}
PUB=${MCP_PUBLISHER:-$HOME/.local/bin/mcp-publisher}
ROOT=$(git rev-parse --show-toplevel)
[ -x "$PUB" ] || { echo "mcp-publisher not found at $PUB (releases: github.com/modelcontextprotocol/registry)" >&2; exit 1; }
LIVE=$(curl -s https://sendchristmaspostcard.com/.well-known/mcp-registry-auth)
[ "$LIVE" = "$(tr -d '\n' < "$SECRETS/mcp-registry-auth.txt")" ] || { echo "live domain proof does not match mcp-registry-auth.txt" >&2; exit 1; }
umask 077
K=$(mktemp "${TMPDIR:-/tmp}/scp-reg.XXXXXX"); trap 'rm -f "$K"' EXIT
openssl pkey -in "$SECRETS/mcp-registry-key.pem" -outform DER 2>/dev/null | tail -c 32 | xxd -p -c 64 > "$K"
cd "$ROOT"
echo "publishing $(python3 -c 'import json;d=json.load(open("server.json"));print(d["name"], d["version"])')" >&2
"$PUB" login http -domain sendchristmaspostcard.com -private-key-file "$K" 2>&1 | tail -1
"$PUB" publish 2>&1 | tail -3
