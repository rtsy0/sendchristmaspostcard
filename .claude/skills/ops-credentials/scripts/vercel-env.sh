#!/usr/bin/env bash
# Vercel project env vars through the REST API, using the local token. Values are read from a
# file and never printed.
#   vercel-env.sh ls                                   names, types and targets
#   vercel-env.sh set KEY FILE TYPE TARGETS            upsert one var; TARGETS like production or production,preview,development
#                                                      TYPE: sensitive (secrets, production only) | encrypted | plain (flags)
#   DRY_RUN=1 vercel-env.sh set ...                    show what would be sent, without the value
# A changed var takes effect on the next deploy (ops-deploy skill).
set -euo pipefail
SECRETS=${XMAS_SECRETS:-$HOME/.config/xmas-postcards}
MAIN=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
read -r PROJECT TEAM < <(python3 -c 'import json,sys;d=json.load(open(sys.argv[1]));print(d["projectId"],d["orgId"])' "$MAIN/.vercel/project.json")
API="https://api.vercel.com/v10/projects/$PROJECT/env?teamId=$TEAM"
AUTH="Authorization: Bearer $(cat "$SECRETS/vercel_token")"

case "${1:-}" in
  ls)
    curl -s -H "$AUTH" "$API" | python3 -c '
import json,sys
for e in sorted(json.load(sys.stdin)["envs"], key=lambda e: e["key"]): print(e["key"], e["type"], ",".join(e["target"]))' ;;
  set)
    KEY=$2 FILE=$3 TYPE=$4 TARGETS=$5
    [ -s "$FILE" ] || { echo "empty or missing $FILE" >&2; exit 1; }
    BODY=$(python3 -I -c '
import json,sys
key,file,typ,targets=sys.argv[1:5]
print(json.dumps({"key":key,"value":open(file).read().strip(),"type":typ,"target":targets.split(",")}))' "$KEY" "$FILE" "$TYPE" "$TARGETS")
    if [ -n "${DRY_RUN:-}" ]; then
      echo "$BODY" | python3 -c 'import json,sys;d=json.load(sys.stdin);d["value"]="<%d chars>"%len(d["value"]);print(d)'; exit 0
    fi
    curl -s -X POST -H "$AUTH" -H 'content-type: application/json' "$API&upsert=true" --data-binary @- <<<"$BODY" | python3 -c '
import json,sys
d=json.load(sys.stdin)
if "error" in d: sys.exit("error: %s" % d["error"].get("message"))
c=d.get("created"); c=c[0] if isinstance(c,list) else c
print("set", c["key"], c["type"], ",".join(c["target"]))' ;;
  *) sed -n '2,10p' "$0"; exit 1 ;;
esac
