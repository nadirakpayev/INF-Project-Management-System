#!/usr/bin/env bash

# Helpers for the short-lived database snapshot used by a release transaction.
# The caller must enable strict mode and pass the name of a Docker Compose
# command array. Runtime credentials stay inside the PostgreSQL container.

release_snapshot_validate_positive_integer() {
  local name=$1
  local value=$2

  if [[ ! ${value} =~ ^[0-9]+$ ]] || (( value < 1 )); then
    echo "${name} must be a positive integer." >&2
    return 1
  fi
}

release_snapshot_assert_space() {
  local compose_name=$1
  local snapshot_parent=$2
  local -n compose_ref=${compose_name}
  local reserve_mb=${RELEASE_SNAPSHOT_MIN_FREE_MB:-512}
  local size_factor=${RELEASE_SNAPSHOT_SIZE_FACTOR:-2}
  local database_size
  local available_kb
  local required_bytes
  local available_bytes

  release_snapshot_validate_positive_integer RELEASE_SNAPSHOT_MIN_FREE_MB "${reserve_mb}" || return 1
  release_snapshot_validate_positive_integer RELEASE_SNAPSHOT_SIZE_FACTOR "${size_factor}" || return 1

  database_size=$("${compose_ref[@]}" exec -T db sh -eu -c '
    export PGPASSWORD="${POSTGRES_PASSWORD}"
    exec psql --no-psqlrc --tuples-only --no-align \
      --username="${POSTGRES_USER}" \
      --dbname="${POSTGRES_DB}" \
      --command="SELECT pg_database_size(current_database());"
  ')
  database_size=${database_size//[[:space:]]/}
  if [[ ! ${database_size} =~ ^[0-9]+$ ]]; then
    echo "Cannot determine the PREPROD database size." >&2
    return 1
  fi

  available_kb=$(df -Pk "${snapshot_parent}" | awk 'NR == 2 { print $4 }')
  if [[ ! ${available_kb} =~ ^[0-9]+$ ]]; then
    echo "Cannot determine free space for the release rollback snapshot." >&2
    return 1
  fi

  required_bytes=$(( database_size * size_factor + reserve_mb * 1024 * 1024 ))
  available_bytes=$(( available_kb * 1024 ))
  if (( available_bytes < required_bytes )); then
    echo "There is not enough free space for a protected release rollback snapshot." >&2
    echo "Required: $(( (required_bytes + 1048575) / 1048576 )) MB; available: $(( available_bytes / 1048576 )) MB." >&2
    return 1
  fi
}

release_snapshot_validate_archive() {
  local compose_name=$1
  local snapshot_file=$2
  local checksum_file=$3
  local -n compose_ref=${compose_name}

  if [[ ! -s ${snapshot_file} || ! -s ${checksum_file} ]]; then
    echo "The release rollback snapshot is incomplete." >&2
    return 1
  fi
  if ! sha256sum --check --status "${checksum_file}"; then
    echo "The release rollback snapshot checksum is invalid." >&2
    return 1
  fi
  if ! "${compose_ref[@]}" exec -T db pg_restore --list <"${snapshot_file}" >/dev/null; then
    echo "PostgreSQL rejected the release rollback snapshot archive." >&2
    return 1
  fi
}

release_snapshot_create() {
  local compose_name=$1
  local snapshot_file=$2
  local checksum_file=$3
  local -n compose_ref=${compose_name}

  release_snapshot_assert_space "${compose_name}" "$(dirname -- "${snapshot_file}")" || return 1
  if ! install -m 0600 /dev/null "${snapshot_file}"; then
    echo "Cannot create the protected release rollback snapshot file." >&2
    return 1
  fi

  if ! "${compose_ref[@]}" exec -T db sh -eu -c '
    export PGPASSWORD="${POSTGRES_PASSWORD}"
    exec pg_dump \
      --format=custom \
      --compress=6 \
      --no-owner \
      --no-privileges \
      --username="${POSTGRES_USER}" \
      --dbname="${POSTGRES_DB}"
  ' >"${snapshot_file}"; then
    echo "Cannot create the release rollback snapshot." >&2
    return 1
  fi
  if [[ ! -s ${snapshot_file} ]]; then
    echo "PostgreSQL produced an empty release rollback snapshot." >&2
    return 1
  fi

  if ! install -m 0600 /dev/null "${checksum_file}"; then
    echo "Cannot create the protected release rollback checksum file." >&2
    return 1
  fi
  sha256sum "${snapshot_file}" >"${checksum_file}"
  release_snapshot_validate_archive "${compose_name}" "${snapshot_file}" "${checksum_file}" || return 1
}

release_snapshot_restore() {
  local compose_name=$1
  local snapshot_file=$2
  local checksum_file=$3
  local -n compose_ref=${compose_name}

  release_snapshot_validate_archive "${compose_name}" "${snapshot_file}" "${checksum_file}" || return 1

  # Candidate API/web containers are stopped by the caller. Terminate any
  # remaining sessions before restore so no writer can race the rollback.
  if ! "${compose_ref[@]}" exec -T db sh -eu -c '
    export PGPASSWORD="${POSTGRES_PASSWORD}"
    exec psql --no-psqlrc --quiet \
      --set=ON_ERROR_STOP=1 \
      --set=target_database="${POSTGRES_DB}" \
      --username="${POSTGRES_USER}" \
      --dbname=postgres \
      --command="SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'\''target_database'\'' AND pid <> pg_backend_pid();"
  '; then
    echo "Cannot terminate database sessions before release rollback." >&2
    return 1
  fi

  # --single-transaction makes all object/data changes visible together. If
  # pg_restore fails, PostgreSQL retains the candidate state and the deploy
  # remains fail-closed instead of starting an incompatible previous API.
  if ! "${compose_ref[@]}" exec -T db sh -eu -c '
    export PGPASSWORD="${POSTGRES_PASSWORD}"
    exec pg_restore \
      --clean \
      --if-exists \
      --exit-on-error \
      --single-transaction \
      --no-owner \
      --no-privileges \
      --username="${POSTGRES_USER}" \
      --dbname="${POSTGRES_DB}"
  ' <"${snapshot_file}"; then
    echo "The release rollback snapshot could not be restored atomically." >&2
    return 1
  fi

  if ! "${compose_ref[@]}" exec -T db sh -eu -c '
    export PGPASSWORD="${POSTGRES_PASSWORD}"
    exec psql --no-psqlrc --tuples-only --no-align \
      --username="${POSTGRES_USER}" \
      --dbname="${POSTGRES_DB}" \
      --command="SELECT 1;"
  ' | grep -qx 1; then
    echo "The restored PREPROD database did not pass its integrity probe." >&2
    return 1
  fi
}
