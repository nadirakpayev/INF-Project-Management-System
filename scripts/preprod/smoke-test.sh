#!/usr/bin/env bash
set -Eeuo pipefail

base_url=${INF_PROJECT_SMOKE_URL:-http://127.0.0.1:8081}

assert_response_contains() {
  local path=$1
  local expected=$2
  local response

  for _attempt in {1..15}; do
    if response=$(curl --fail --silent --max-time 5 "${base_url}${path}") &&
      grep -Fq "${expected}" <<<"${response}"; then
      return 0
    fi
    sleep 1
  done

  echo "PREPROD endpoint ${path} did not return the expected response." >&2
  return 1
}

assert_response_contains /healthz "ok"
assert_response_contains / '<div id="root"></div>'
assert_response_contains /overview '<div id="root"></div>'
assert_response_contains /inbox '<div id="root"></div>'
assert_response_contains /resources '<div id="root"></div>'
assert_response_contains /projects/PM/resources '<div id="root"></div>'
assert_response_contains /projects/SMOKE/board '<div id="root"></div>'
assert_response_contains '/browse/SMOKE-1?view=panel' '<div id="root"></div>'
assert_response_contains /api/health/live '"status":"live"'
assert_response_contains /api/health/ready '"status":"ready"'
assert_response_contains /api/state '"schemaVersion":2'

if ss -ltnH | awk '{print $4}' | grep -Eq ':3000$|0\.0\.0\.0:5432$|\[::\]:5432$'; then
  echo "An internal API or PostgreSQL port is exposed on the host." >&2
  exit 1
fi

echo "PREPROD smoke tests passed."
