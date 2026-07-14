#!/usr/bin/env bash
set -Eeuo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=release-db-transaction.sh
source "${script_dir}/release-db-transaction.sh"

test_dir=$(mktemp -d)
cleanup() {
  rm -f -- \
    "${test_dir}/compose.log" \
    "${test_dir}/mock-compose.sh" \
    "${test_dir}/rollback.dump" \
    "${test_dir}/rollback.dump.sha256" \
    "${test_dir}/tampered.dump" \
    "${test_dir}/tampered.dump.sha256"
  rmdir -- "${test_dir}"
}
trap cleanup EXIT

cat >"${test_dir}/mock-compose.sh" <<'MOCK'
#!/usr/bin/env bash
set -Eeuo pipefail

printf '%s\n' "$*" >>"${MOCK_COMPOSE_LOG}"
case "$*" in
  *"SELECT pg_database_size"*)
    printf '1024\n'
    ;;
  *"pg_dump"*)
    printf 'MOCK_CUSTOM_ARCHIVE\n'
    ;;
  *"pg_restore --list"*)
    grep -qx 'MOCK_CUSTOM_ARCHIVE'
    ;;
  *"exec pg_restore"*)
    grep -qx 'MOCK_CUSTOM_ARCHIVE'
    if [[ ${MOCK_FAIL_RESTORE:-false} == true ]]; then
      exit 42
    fi
    ;;
  *"SELECT 1"*)
    printf '1\n'
    ;;
  *"pg_terminate_backend"*)
    ;;
  *)
    echo "Unexpected mock Compose call: $*" >&2
    exit 1
    ;;
esac
MOCK
chmod 0700 "${test_dir}/mock-compose.sh"

export MOCK_COMPOSE_LOG="${test_dir}/compose.log"
export RELEASE_SNAPSHOT_MIN_FREE_MB=1
export RELEASE_SNAPSHOT_SIZE_FACTOR=1
mock_compose=("${test_dir}/mock-compose.sh")

snapshot_file="${test_dir}/rollback.dump"
checksum_file="${snapshot_file}.sha256"
release_snapshot_create mock_compose "${snapshot_file}" "${checksum_file}"

if [[ $(uname -s) != MINGW* ]]; then
  [[ $(stat -c '%a' "${snapshot_file}") == 600 ]]
  [[ $(stat -c '%a' "${checksum_file}") == 600 ]]
fi
release_snapshot_restore mock_compose "${snapshot_file}" "${checksum_file}"

grep -Fq -- '--format=custom' "${MOCK_COMPOSE_LOG}"
grep -Fq -- '--single-transaction' "${MOCK_COMPOSE_LOG}"
grep -Fq -- 'pg_terminate_backend' "${MOCK_COMPOSE_LOG}"

tampered_file="${test_dir}/tampered.dump"
tampered_checksum="${tampered_file}.sha256"
cp "${snapshot_file}" "${tampered_file}"
sha256sum "${tampered_file}" >"${tampered_checksum}"
printf 'tampered\n' >>"${tampered_file}"
if release_snapshot_restore mock_compose "${tampered_file}" "${tampered_checksum}" 2>/dev/null; then
  echo "A tampered rollback snapshot was accepted." >&2
  exit 1
fi

export MOCK_FAIL_RESTORE=true
if release_snapshot_restore mock_compose "${snapshot_file}" "${checksum_file}" 2>/dev/null; then
  echo "A failed atomic pg_restore was reported as successful." >&2
  exit 1
fi
unset MOCK_FAIL_RESTORE

assert_before() {
  local content=$1
  local first=$2
  local second=$3
  local first_line
  local second_line

  first_line=$(grep -nF -- "${first}" <<<"${content}" | head -n 1 | cut -d: -f1)
  second_line=$(grep -nF -- "${second}" <<<"${content}" | head -n 1 | cut -d: -f1)
  if [[ -z ${first_line} || -z ${second_line} || ${first_line} -ge ${second_line} ]]; then
    echo "Expected '${first}' before '${second}' in deploy rollback flow." >&2
    exit 1
  fi
}

deploy_script="${script_dir}/deploy.sh"
rollback_body=$(sed -n '/^rollback_release_transaction()/,/^}/p' "${deploy_script}")
assert_before "${rollback_body}" 'stop_application_containers compose' 'release_snapshot_restore current_compose'
assert_before "${rollback_body}" 'release_snapshot_restore current_compose' 'restore_current_release'

cutover_body=$(sed -n '/# Quiesce writers/,/^candidate_attempted=true/p' "${deploy_script}")
assert_before "${cutover_body}" 'stop_application_containers current_compose' 'release_snapshot_create current_compose'
assert_before "${cutover_body}" 'release_snapshot_create current_compose' 'candidate_attempted=true'

echo "Release database transaction helper tests passed."
