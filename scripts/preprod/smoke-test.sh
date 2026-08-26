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

assert_response_header_contains() {
  local path=$1
  local header_name=$2
  local expected=$3
  local headers
  local actual

  if ! headers=$(curl --fail --silent --show-error --max-time 5 \
    --dump-header - --output /dev/null "${base_url}${path}"); then
    echo "PREPROD endpoint ${path} did not return response headers." >&2
    return 1
  fi

  actual=$(awk -F: -v name="${header_name}" \
    'tolower($1) == tolower(name) { sub(/^[^:]*:[[:space:]]*/, ""); sub(/\r$/, ""); print; exit }' \
    <<<"${headers}")
  if [[ -z ${actual} ]] || ! grep -Fqi -- "${expected}" <<<"${actual}"; then
    echo "PREPROD endpoint ${path} is missing ${header_name}: ${expected}." >&2
    return 1
  fi
}

assert_response_header_absent() {
  local path=$1
  local header_name=$2
  local headers

  if ! headers=$(curl --fail --silent --show-error --max-time 5 \
    --dump-header - --output /dev/null "${base_url}${path}"); then
    echo "PREPROD endpoint ${path} did not return response headers." >&2
    return 1
  fi
  if awk -F: -v name="${header_name}" \
    'tolower($1) == tolower(name) { found = 1 } END { exit !found }' \
    <<<"${headers}"; then
    echo "PREPROD endpoint ${path} must not return ${header_name} over plain HTTP." >&2
    return 1
  fi
}

assert_status() {
  local method=$1
  local path=$2
  local expected_codes=$3
  shift 3
  local status

  if ! status=$(curl --silent --show-error --output /dev/null --max-time 15 \
    --write-out '%{http_code}' --request "${method}" "$@" "${base_url}${path}"); then
    echo "PREPROD ${method} ${path} did not return an HTTP response." >&2
    return 1
  fi
  if [[ " ${expected_codes} " != *" ${status} "* ]]; then
    echo "PREPROD ${method} ${path} returned ${status}; expected ${expected_codes}." >&2
    return 1
  fi
}

assert_read_only_container() {
  local service=$1
  local container_id
  local read_only
  local security_options

  container_id=$(docker ps --quiet \
    --filter label=com.docker.compose.project=inf-project-preprod \
    --filter "label=com.docker.compose.service=${service}")
  if [[ -z ${container_id} ]]; then
    echo "PREPROD ${service} container is not running." >&2
    return 1
  fi
  read_only=$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "${container_id}")
  if [[ ${read_only} != true ]]; then
    echo "PREPROD ${service} container root filesystem is writable." >&2
    return 1
  fi
  security_options=$(docker inspect --format '{{json .HostConfig.SecurityOpt}}' "${container_id}")
  if [[ ${security_options} != *no-new-privileges* ]]; then
    echo "PREPROD ${service} container allows privilege escalation." >&2
    return 1
  fi
}

assert_response_contains /healthz "ok"
assert_response_contains / '<div id="root"></div>'
assert_response_contains /overview '<div id="root"></div>'
assert_response_contains /inbox '<div id="root"></div>'
assert_response_contains /resources '<div id="root"></div>'
assert_response_contains /projects/PM/resources '<div id="root"></div>'
assert_response_contains /projects/PM/decisions '<div id="root"></div>'
assert_response_contains /projects/PM/budget '<div id="root"></div>'
assert_response_contains /financials '<div id="root"></div>'
assert_response_contains /projects/SMOKE/board '<div id="root"></div>'
assert_response_contains '/browse/SMOKE-1?view=panel' '<div id="root"></div>'
assert_response_contains /api/health/live '"status":"live"'
assert_response_contains /api/health/ready '"status":"ready"'
expected_version=${INF_PROJECT_EXPECTED_VERSION:-${APP_VERSION:-0.16.0}}
assert_response_contains /api/health/live "\"version\":\"${expected_version}\""
assert_response_contains /api/health/ready "\"version\":\"${expected_version}\""
expected_git_sha=${INF_PROJECT_EXPECTED_SHA:-${APP_GIT_SHA:-}}
if [[ -n ${expected_git_sha} && ${expected_git_sha} != development ]]; then
  assert_response_contains /api/health/live "\"gitSha\":\"${expected_git_sha}\""
  assert_response_contains /api/health/ready "\"gitSha\":\"${expected_git_sha}\""
fi
assert_response_contains /api/state '"schemaVersion":6'

assert_response_header_contains / X-Content-Type-Options nosniff
assert_response_header_contains / Referrer-Policy same-origin
assert_response_header_contains / X-Frame-Options SAMEORIGIN
assert_response_header_contains / Content-Security-Policy "default-src 'self'"
assert_response_header_contains / Content-Security-Policy "object-src 'none'"
assert_response_header_contains / Permissions-Policy 'camera=()'
assert_response_header_contains / Cross-Origin-Opener-Policy same-origin
assert_response_header_contains / Cross-Origin-Resource-Policy same-origin
assert_response_header_absent /api/health/live Strict-Transport-Security

assert_status TRACE / "403 405"

oversized_header=$(head -c 9000 /dev/zero | tr '\0' a)
assert_status GET / "400 414 431" --header "X-Smoke-Oversized: ${oversized_header}"

oversized_body=$(mktemp)
trap 'rm -f -- "${oversized_body}"' EXIT
head -c 6291457 /dev/zero >"${oversized_body}"
assert_status POST /api/commands 413 \
  --header 'Content-Type: application/json' \
  --data-binary "@${oversized_body}"

assert_read_only_container db
assert_read_only_container api
assert_read_only_container web

if ss -ltnH | awk '{print $4}' | grep -Eq ':3000$|0\.0\.0\.0:5432$|\[::\]:5432$'; then
  echo "An internal API or PostgreSQL port is exposed on the host." >&2
  exit 1
fi

echo "PREPROD smoke tests passed."
