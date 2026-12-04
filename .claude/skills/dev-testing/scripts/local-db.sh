#!/usr/bin/env bash
# Start (or reuse) a throwaway Postgres 17 + local Neon HTTP proxy for the DB-backed tests,
# apply the drizzle migrations, and print the two env exports.
#   eval "$(.claude/skills/dev-testing/scripts/local-db.sh)"
# Logs go to stderr; only the export lines go to stdout. Fixture password, local only.
set -euo pipefail
NAME=${SCP_TEST_DB:-scp-test}
NET=$NAME-net PG=$NAME-pg PROXY=$NAME-neon PW=scp_fixture DB=scp_test
ROOT=$(git rev-parse --show-toplevel)
exists() { docker ps -a --format '{{.Names}}' | grep -qx "$1"; }

docker network inspect "$NET" >/dev/null 2>&1 || docker network create "$NET" >/dev/null
exists "$PG" || docker run -d --name "$PG" --network "$NET" -e POSTGRES_PASSWORD=$PW -e POSTGRES_DB=$DB postgres:17-alpine >/dev/null
docker start "$PG" >/dev/null
for _ in $(seq 1 30); do docker exec "$PG" pg_isready -U postgres -d $DB >/dev/null 2>&1 && break; sleep 1; done
exists "$PROXY" || docker run -d --name "$PROXY" --network "$NET" -p 127.0.0.1::4444 \
  -e PG_CONNECTION_STRING="postgres://postgres:$PW@$PG:5432/$DB" ghcr.io/timowilhelm/local-neon-http-proxy:main >/dev/null
docker start "$PROXY" >/dev/null

port() { docker port "$PROXY" 4444/tcp | head -1 | sed 's/.*://'; }
migrate() {
  (cd "$ROOT" && DATABASE_URL="postgres://postgres:$PW@localhost:5432/$DB" \
    NEON_LOCAL_FETCH_ENDPOINT="http://127.0.0.1:$(port)/sql" npm run -s db:migrate) >&2
}
# The proxy can come up before Postgres accepts connections: restart it once and retry.
sleep 2
migrate || { docker restart "$PROXY" >/dev/null; sleep 5; migrate; }

echo "export DATABASE_URL=postgres://postgres:$PW@localhost:5432/$DB"
echo "export NEON_LOCAL_FETCH_ENDPOINT=http://127.0.0.1:$(port)/sql"
