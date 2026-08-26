#!/usr/bin/env bash
# INF_PROJECT_DEPLOY_PROTOCOL=1
set -Eeuo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <git-tag-or-sha|--previous>" >&2
  exit 1
fi

requested_ref=$1
app_root=${INF_PROJECT_ROOT:-/opt/inf-project}
repository_url=${INF_PROJECT_REPOSITORY_URL:-https://github.com/nadirakpayev/INF-Project-Management-System.git}
repository_dir="${app_root}/repository"
releases_dir="${app_root}/releases"
shared_dir="${app_root}/shared"
env_file="${shared_dir}/.env"

if [[ ${EUID} -ne 0 ]]; then
  sudo -v
fi

mkdir -p "${releases_dir}" "${shared_dir}"
install -d -m 0700 "${shared_dir}/attachments" "${shared_dir}/backups"
if [[ ${EUID} -eq 0 ]]; then
  chown --reference="${shared_dir}" "${shared_dir}/attachments" "${shared_dir}/backups"
fi
export APP_RUNTIME_UID
export APP_RUNTIME_GID
APP_RUNTIME_UID=$(stat -c '%u' "${shared_dir}")
APP_RUNTIME_GID=$(stat -c '%g' "${shared_dir}")

lock_wait_seconds=${INF_PROJECT_LIFECYCLE_LOCK_WAIT_SECONDS:-900}
if [[ ! ${lock_wait_seconds} =~ ^[0-9]+$ ]] || (( lock_wait_seconds < 1 )); then
  echo "INF_PROJECT_LIFECYCLE_LOCK_WAIT_SECONDS must be a positive integer." >&2
  exit 1
fi
if [[ ${INF_PROJECT_LIFECYCLE_LOCK_HELD:-false} == true ]]; then
  lifecycle_lock_fd=${INF_PROJECT_LIFECYCLE_LOCK_FD:-}
  if [[ ! ${lifecycle_lock_fd} =~ ^[0-9]+$ ]] || \
    [[ ! -e /proc/$$/fd/${lifecycle_lock_fd} ]] || \
    [[ $(readlink -f "/proc/$$/fd/${lifecycle_lock_fd}") != "$(readlink -f "${shared_dir}")" ]]; then
    echo "The inherited PREPROD lifecycle lock is invalid." >&2
    exit 1
  fi
else
  exec {lifecycle_lock_fd}<"${shared_dir}"
  if ! flock -w "${lock_wait_seconds}" "${lifecycle_lock_fd}"; then
    echo "Another PREPROD deploy or service operation is still running." >&2
    exit 1
  fi
fi

service_needs_recovery=false
if systemctl cat inf-project-preprod.service >/dev/null 2>&1; then
  if systemctl is-active --quiet inf-project-preprod.service; then
    :
  elif systemctl is-failed --quiet inf-project-preprod.service; then
    service_needs_recovery=true
    echo "inf-project-preprod.service is failed; deploy will recover it after validation." >&2
  else
    echo "inf-project-preprod.service is intentionally inactive." >&2
    echo "Start the service before deploy so systemd and Compose cannot disagree." >&2
    exit 1
  fi
fi

if [[ ${requested_ref} == "--previous" ]]; then
  previous_file="${shared_dir}/previous-sha"
  if [[ ! -s ${previous_file} ]]; then
    echo "No previous compatible release has been recorded." >&2
    exit 1
  fi
  ref=$(tr -d '[:space:]' < "${previous_file}")
else
  ref=${requested_ref}
fi

if [[ ! -d ${repository_dir}/.git ]]; then
  git clone --filter=blob:none "${repository_url}" "${repository_dir}"
fi

git -C "${repository_dir}" fetch --prune --tags origin
sha=$(git -C "${repository_dir}" rev-parse --verify --end-of-options "${ref}^{commit}")
release_dir="${releases_dir}/${sha}"
git -C "${repository_dir}" worktree prune
if [[ ! -d ${release_dir} ]]; then
  git -C "${repository_dir}" worktree add --detach "${release_dir}" "${sha}"
fi

candidate_deploy="${release_dir}/scripts/preprod/deploy.sh"
running_deploy=$(readlink -f "${BASH_SOURCE[0]}")
if [[ -x ${candidate_deploy} ]] && [[ $(readlink -f "${candidate_deploy}") != "${running_deploy}" ]]; then
  candidate_protocol=$(sed -n 's/^# INF_PROJECT_DEPLOY_PROTOCOL=\([0-9][0-9]*\)$/\1/p' "${candidate_deploy}" | head -n 1)
  if [[ ${candidate_protocol} == 1 ]]; then
    echo "Switching to deploy implementation from candidate ${sha}."
    INF_PROJECT_LIFECYCLE_LOCK_HELD=true
    INF_PROJECT_LIFECYCLE_LOCK_FD=${lifecycle_lock_fd}
    source "${candidate_deploy}" "${sha}"
    exit $?
  fi
  if [[ -n ${candidate_protocol} ]]; then
    echo "Candidate ${sha} requires unsupported deploy protocol ${candidate_protocol}." >&2
    exit 1
  fi
fi

transaction_helpers="${release_dir}/scripts/preprod/release-db-transaction.sh"
if [[ ! -r ${transaction_helpers} ]]; then
  echo "Candidate ${sha} does not include release database transaction helpers." >&2
  exit 1
fi
# shellcheck source=release-db-transaction.sh
source "${transaction_helpers}"

if [[ ! -f ${env_file} ]]; then
  umask 077
  database_password=$(openssl rand -hex 32)
  cat > "${env_file}" <<EOF
POSTGRES_DB=inf_project_preprod
POSTGRES_USER=inf_project
POSTGRES_PASSWORD=${database_password}
APP_PORT=8080
ALLOW_SHARED_STATE_REPLACE=false
ATTACHMENT_RETENTION_HOURS=168
BODY_LIMIT_BYTES=5242880
COMMAND_RECEIPT_MAX_ROWS=10000
COMMAND_RECEIPT_RETENTION_HOURS=168
LOG_LEVEL=info
PG_POOL_MAX=10
PG_STATEMENT_TIMEOUT_MS=5000
BACKUP_RETENTION_DAYS=14
BACKUP_MIN_FREE_MB=1024
BACKUP_MIRROR_DIR=
EOF
fi
chmod 0600 "${env_file}"

version=$(sed -n 's/^[[:space:]]*"version": "\([^"]*\)",/\1/p' "${release_dir}/package.json" | head -n 1)
if [[ -z ${version} ]]; then
  echo "Cannot determine application version." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not available to the deploy account." >&2
  echo "Reconnect after bootstrap so the docker group membership takes effect." >&2
  exit 1
fi
docker_command=(docker)

current_sha_file_existed=false
current_sha=""
if [[ -f ${shared_dir}/current-sha ]]; then
  current_sha_file_existed=true
  current_sha=$(tr -d '[:space:]' < "${shared_dir}/current-sha")
fi
previous_sha_file_existed=false
recorded_previous_sha=""
if [[ -f ${shared_dir}/previous-sha ]]; then
  previous_sha_file_existed=true
  recorded_previous_sha=$(tr -d '[:space:]' < "${shared_dir}/previous-sha")
fi
current_link_existed=false
current_link_target=""
if [[ -L ${app_root}/current ]]; then
  current_link_existed=true
  current_link_target=$(readlink "${app_root}/current")
fi

cleanup_old_artifacts() {
  local keep_sha
  local release_path
  local release_sha
  local repository
  local tag
  local keep=("$@")

  for release_path in "${releases_dir}"/*; do
    [[ -d ${release_path} ]] || continue
    release_sha=$(basename "${release_path}")
    [[ ${release_sha} =~ ^[0-9a-f]{40,64}$ ]] || continue
    for keep_sha in "${keep[@]}"; do
      [[ -n ${keep_sha} && ${release_sha} == "${keep_sha}" ]] && continue 2
    done
    git -C "${repository_dir}" worktree remove --force "${release_path}" || true
  done

  while read -r repository tag; do
    [[ ${repository} == "inf-project-api" || ${repository} == "inf-project-web" ]] || continue
    [[ ${tag} =~ ^[0-9a-f]{40,64}$ ]] || continue
    for keep_sha in "${keep[@]}"; do
      [[ -n ${keep_sha} && ${tag} == "${keep_sha}" ]] && continue 2
    done
    "${docker_command[@]}" image rm "${repository}:${tag}" >/dev/null 2>&1 || true
  done < <("${docker_command[@]}" image ls --format '{{.Repository}} {{.Tag}}')
}

ensure_free_disk() {
  local minimum_mb=${MIN_FREE_DISK_MB:-4096}
  local available_kb
  [[ ${minimum_mb} =~ ^[0-9]+$ ]] || {
    echo "MIN_FREE_DISK_MB must be a positive integer." >&2
    return 1
  }
  (( minimum_mb > 0 )) || {
    echo "MIN_FREE_DISK_MB must be greater than zero." >&2
    return 1
  }
  available_kb=$(df -Pk "${app_root}" | awk 'NR == 2 { print $4 }')
  if (( available_kb < minimum_mb * 1024 )); then
    echo "PREPROD needs at least ${minimum_mb} MB free before a build." >&2
    return 1
  fi
}

cleanup_old_artifacts "${sha}" "${current_sha}" "${recorded_previous_sha}"
"${docker_command[@]}" builder prune --force >/dev/null || true
ensure_free_disk

current_release=""
current_version=""
current_compose=()
if [[ -n ${current_sha} ]]; then
  if [[ ! ${current_sha} =~ ^[0-9a-f]{40,64}$ ]]; then
    echo "The recorded current release SHA is invalid." >&2
    exit 1
  fi
  current_release="${releases_dir}/${current_sha}"
  if [[ ! -f ${current_release}/compose.preprod.yaml ]]; then
    echo "The recorded current release does not contain PREPROD infrastructure." >&2
    exit 1
  fi
  current_version=$(sed -n 's/^[[:space:]]*"version": "\([^"]*\)",/\1/p' "${current_release}/package.json" | head -n 1)
  if [[ -z ${current_version} ]]; then
    echo "Cannot determine the currently confirmed application version." >&2
    exit 1
  fi
  current_compose=(
    "${docker_command[@]}" compose
    --project-name inf-project-preprod
    --env-file "${env_file}"
    -f "${current_release}/compose.preprod.yaml"
  )
fi

restore_current_release() {
  if [[ -z ${current_sha} || ${#current_compose[@]} -eq 0 ]]; then
    echo "No previously confirmed infrastructure release is available for automatic restore." >&2
    return 1
  fi

  if ! APP_GIT_SHA=${current_sha} \
    APP_IMAGE_TAG=${current_sha} \
    APP_VERSION=${current_version} \
      "${current_compose[@]}" up -d --remove-orphans --wait; then
    echo "The previously confirmed release could not be restored." >&2
    return 1
  fi
  echo "The previously confirmed release ${current_sha} was restored." >&2
}

prepare_current_database_for_restore() {
  if [[ -z ${current_sha} || ${#current_compose[@]} -eq 0 ]]; then
    return 1
  fi

  APP_GIT_SHA=${current_sha} \
  APP_IMAGE_TAG=${current_sha} \
  APP_VERSION=${current_version} \
    "${current_compose[@]}" up -d --no-deps --wait db
}

export APP_GIT_SHA=${sha}
export APP_IMAGE_TAG=${sha}
export APP_VERSION=${version}

compose=(
  "${docker_command[@]}" compose
  --project-name inf-project-preprod
  --env-file "${env_file}"
  -f "${release_dir}/compose.preprod.yaml"
)
"${compose[@]}" build --pull

stop_application_containers() {
  local compose_name=$1
  local -n compose_ref=${compose_name}
  local service
  local container_output
  local -a container_ids=()

  if ! "${compose_ref[@]}" stop --timeout 30 api web; then
    echo "Compose could not stop all application containers; forcing the remaining containers down." >&2
  fi

  for service in api web; do
    if ! container_output=$("${docker_command[@]}" ps --quiet \
      --filter label=com.docker.compose.project=inf-project-preprod \
      --filter "label=com.docker.compose.service=${service}"); then
      echo "Cannot inspect the PREPROD ${service} container." >&2
      return 1
    fi
    mapfile -t container_ids <<<"${container_output}"
    if [[ -z ${container_output} ]]; then
      container_ids=()
    fi
    if (( ${#container_ids[@]} > 0 )); then
      # A container may finish between inspection and kill; the verification
      # pass below is the authoritative fail-closed check.
      "${docker_command[@]}" kill "${container_ids[@]}" >/dev/null 2>&1 || true
    fi
  done

  for service in api web; do
    if ! container_output=$("${docker_command[@]}" ps --quiet \
      --filter label=com.docker.compose.project=inf-project-preprod \
      --filter "label=com.docker.compose.service=${service}"); then
      echo "Cannot verify the PREPROD ${service} container state." >&2
      return 1
    fi
    if [[ -n ${container_output} ]]; then
      echo "The PREPROD ${service} container is still running." >&2
      return 1
    fi
  done
}

transaction_dir=""
transaction_snapshot=""
transaction_checksum=""
transaction_snapshot_created=false
transaction_needs_rollback=false
current_application_quiesced=false
candidate_attempted=false
deployment_confirmed=false
recovery_attempted=false
metadata_changed=false

site_available=/etc/nginx/sites-available/inf-project-preprod
site_enabled=/etc/nginx/sites-enabled/inf-project-preprod
site_enabled_target=""
site_backup=""
site_existed=false
site_was_enabled=false
site_backup_ready=false
site_configuration_changed=false

cleanup_release_snapshot() {
  [[ -n ${transaction_dir} ]] || return 0
  case ${transaction_dir} in
    "${shared_dir}"/deploy-transaction.*) ;;
    *)
      echo "Refusing to remove an unexpected release transaction path." >&2
      return 1
      ;;
  esac
  if [[ ${transaction_snapshot_created} == true ]] && \
    { [[ ! -s ${transaction_snapshot} ]] || [[ ! -s ${transaction_checksum} ]]; }; then
    echo "The release rollback snapshot disappeared before transaction cleanup." >&2
    return 1
  fi
  # Delete the checksum first. If deleting the dump then fails, regenerate the
  # checksum so the rollback artifact remains usable and fail closed.
  rm -f -- "${transaction_checksum}" || return 1
  if ! rm -f -- "${transaction_snapshot}"; then
    if [[ -s ${transaction_snapshot} ]]; then
      install -m 0600 /dev/null "${transaction_checksum}" || true
      sha256sum "${transaction_snapshot}" >"${transaction_checksum}" || true
      chmod 0600 "${transaction_checksum}" || true
    fi
    return 1
  fi
  if ! rmdir -- "${transaction_dir}"; then
    echo "The release snapshot was removed, but its now non-sensitive transaction directory could not be removed." >&2
  fi
  transaction_dir=""
  transaction_snapshot=""
  transaction_checksum=""
  transaction_snapshot_created=false
}

cleanup_nginx_backup() {
  if [[ -n ${site_backup} ]]; then
    rm -f -- "${site_backup}"
    site_backup=""
  fi
}

restore_nginx_configuration() {
  [[ ${site_backup_ready} == true ]] || return 0
  if [[ ${site_existed} == true ]]; then
    sudo install -m 0644 "${site_backup}" "${site_available}"
  else
    sudo rm -f "${site_available}"
  fi
  if [[ ${site_was_enabled} == true ]]; then
    sudo ln -sfn "${site_enabled_target}" "${site_enabled}"
  else
    sudo rm -f "${site_enabled}"
  fi
  sudo nginx -t
  sudo systemctl reload nginx
  site_configuration_changed=false
}

restore_release_metadata() {
  local metadata_tmp
  local current_link_tmp

  [[ ${metadata_changed} == true ]] || return 0
  if [[ ${current_sha_file_existed} == true ]]; then
    metadata_tmp=$(mktemp "${shared_dir}/current-sha.restore.XXXXXX")
    printf '%s\n' "${current_sha}" >"${metadata_tmp}"
    mv -f "${metadata_tmp}" "${shared_dir}/current-sha"
  else
    rm -f "${shared_dir}/current-sha"
  fi
  if [[ ${previous_sha_file_existed} == true ]]; then
    metadata_tmp=$(mktemp "${shared_dir}/previous-sha.restore.XXXXXX")
    printf '%s\n' "${recorded_previous_sha}" >"${metadata_tmp}"
    mv -f "${metadata_tmp}" "${shared_dir}/previous-sha"
  else
    rm -f "${shared_dir}/previous-sha"
  fi

  if [[ ${current_link_existed} == true ]]; then
    current_link_tmp="${app_root}/.current.restore.$$"
    rm -f "${current_link_tmp}"
    ln -s "${current_link_target}" "${current_link_tmp}"
    mv -Tf "${current_link_tmp}" "${app_root}/current"
  else
    rm -f "${app_root}/current"
  fi
  metadata_changed=false
}

rollback_release_transaction() {
  local recovery_failed=false

  recovery_attempted=true
  echo "Candidate validation failed; rolling back its database and application state." >&2

  if ! stop_application_containers compose; then
    recovery_failed=true
  fi
  if [[ ${recovery_failed} == false ]] && ! prepare_current_database_for_restore; then
    echo "The previous PostgreSQL service could not be prepared for release rollback." >&2
    recovery_failed=true
  fi
  if [[ ${recovery_failed} == false ]] && \
    ! release_snapshot_restore current_compose "${transaction_snapshot}" "${transaction_checksum}"; then
    recovery_failed=true
  fi
  if [[ ${recovery_failed} == false ]] && ! restore_current_release; then
    stop_application_containers current_compose || true
    recovery_failed=true
  fi

  if [[ ${site_configuration_changed} == true ]] && ! restore_nginx_configuration; then
    recovery_failed=true
  fi
  if [[ ${metadata_changed} == true ]] && ! restore_release_metadata; then
    recovery_failed=true
  fi
  cleanup_nginx_backup || recovery_failed=true

  if [[ ${recovery_failed} == true ]]; then
    stop_application_containers compose || true
    echo "Automatic release rollback failed closed: API/web remain stopped." >&2
    echo "Protected rollback snapshot retained at ${transaction_snapshot}." >&2
    return 1
  fi

  transaction_needs_rollback=false
  current_application_quiesced=false
  if ! cleanup_release_snapshot; then
    echo "The recovered release is running, but its temporary rollback snapshot could not be removed." >&2
    return 1
  fi
  echo "The database snapshot and previously confirmed release ${current_sha} were restored." >&2
}

finish_deploy_transaction() {
  local status=$?
  local recovery_status=0

  trap - EXIT INT TERM HUP
  set +e
  if [[ ${deployment_confirmed} != true ]]; then
    if [[ ${transaction_snapshot_created} == true && ${transaction_needs_rollback} == true && ${recovery_attempted} != true ]]; then
      rollback_release_transaction
      recovery_status=$?
    elif [[ ${current_application_quiesced} == true ]]; then
      if ! restore_current_release; then
        recovery_status=1
        stop_application_containers current_compose || true
      fi
      current_application_quiesced=false
      cleanup_release_snapshot || recovery_status=1
    elif [[ ${candidate_attempted} == true && -z ${current_sha} ]]; then
      "${compose[@]}" down --remove-orphans || recovery_status=1
    fi

    if [[ ${site_configuration_changed} == true ]]; then
      restore_nginx_configuration || recovery_status=1
    fi
    if [[ ${metadata_changed} == true ]]; then
      restore_release_metadata || recovery_status=1
    fi
    cleanup_nginx_backup || recovery_status=1
  fi
  if (( recovery_status != 0 )); then
    status=1
  fi
  exit "${status}"
}

trap finish_deploy_transaction EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

if [[ -n ${current_sha} ]]; then
  umask 077
  transaction_dir=$(mktemp -d "${shared_dir}/deploy-transaction.${sha}.XXXXXX")
  chmod 0700 "${transaction_dir}"
  transaction_snapshot="${transaction_dir}/database.dump"
  transaction_checksum="${transaction_snapshot}.sha256"

  # Quiesce writers before pg_dump, otherwise updates accepted between the
  # snapshot and candidate cutover could be lost by an automatic rollback.
  current_application_quiesced=true
  stop_application_containers current_compose
  release_snapshot_create current_compose "${transaction_snapshot}" "${transaction_checksum}"
  transaction_snapshot_created=true
  transaction_needs_rollback=true
  echo "A protected release rollback snapshot was created."
fi

candidate_attempted=true
"${compose[@]}" up -d --remove-orphans --wait

site_backup=$(mktemp)
if [[ -L ${site_enabled} ]]; then
  site_enabled_target=$(readlink "${site_enabled}")
  site_was_enabled=true
fi
if [[ -f ${site_available} ]]; then
  sudo cp "${site_available}" "${site_backup}"
  site_existed=true
fi
site_backup_ready=true
site_configuration_changed=true

sudo install -m 0644 "${release_dir}/infra/nginx/host-preprod.conf" "${site_available}"
sudo ln -sfn "${site_available}" "${site_enabled}"
sudo nginx -t
sudo systemctl reload nginx
"${release_dir}/scripts/preprod/smoke-test.sh"

previous_sha=${current_sha}
if [[ ${current_sha} == "${sha}" ]]; then
  previous_sha=${recorded_previous_sha}
fi
metadata_changed=true
if [[ -n ${previous_sha} && ${previous_sha} != "${sha}" ]]; then
  previous_tmp=$(mktemp "${shared_dir}/previous-sha.tmp.XXXXXX")
  printf '%s\n' "${previous_sha}" >"${previous_tmp}"
  mv -f "${previous_tmp}" "${shared_dir}/previous-sha"
fi
current_tmp=$(mktemp "${shared_dir}/current-sha.tmp.XXXXXX")
printf '%s\n' "${sha}" >"${current_tmp}"
mv -f "${current_tmp}" "${shared_dir}/current-sha"

current_link_tmp="${app_root}/.current.${sha}.$$"
rm -f "${current_link_tmp}"
ln -s "${release_dir}" "${current_link_tmp}"
mv -Tf "${current_link_tmp}" "${app_root}/current"

if [[ ${service_needs_recovery} == true ]]; then
  echo "Recovering inf-project-preprod.service on confirmed release ${sha}."
  flock -u "${lifecycle_lock_fd}"
  sudo systemctl stop inf-project-preprod.service || true
  sudo systemctl reset-failed inf-project-preprod.service
  sudo systemctl start inf-project-preprod.service
  "${release_dir}/scripts/preprod/smoke-test.sh"
fi

cleanup_release_snapshot
transaction_needs_rollback=false
current_application_quiesced=false
deployment_confirmed=true
trap - EXIT INT TERM HUP
if ! cleanup_nginx_backup; then
  echo "The non-sensitive temporary Nginx backup could not be removed." >&2
fi

cleanup_old_artifacts "${sha}" "${previous_sha}"
"${docker_command[@]}" builder prune --force >/dev/null || true

echo "INF Project ${version} (${sha}) is running on PREPROD."
