#!/usr/bin/env bash
set -Eeuo pipefail

base_url=${INF_PROJECT_SMOKE_URL:-http://127.0.0.1}

curl --fail --silent --show-error "${base_url}/healthz" | grep -q '^ok'
curl --fail --silent --show-error "${base_url}/" | grep -q '<div id="root"></div>'
curl --fail --silent --show-error "${base_url}/api/health/live" | grep -q '"status":"live"'
curl --fail --silent --show-error "${base_url}/api/health/ready" | grep -q '"status":"ready"'
curl --fail --silent --show-error "${base_url}/api/state" | grep -q '"schemaVersion":2'

if ss -ltnH | awk '{print $4}' | grep -Eq ':3000$|0\.0\.0\.0:5432$|\[::\]:5432$'; then
  echo "An internal API or PostgreSQL port is exposed on the host." >&2
  exit 1
fi

echo "PREPROD smoke tests passed."
