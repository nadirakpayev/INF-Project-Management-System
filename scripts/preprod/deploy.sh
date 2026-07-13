#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <git-tag-or-sha>" >&2
  exit 1
fi

ref=$1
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
if [[ ! -d ${repository_dir}/.git ]]; then
  git clone --filter=blob:none "${repository_url}" "${repository_dir}"
fi

git -C "${repository_dir}" fetch --prune --tags origin
sha=$(git -C "${repository_dir}" rev-parse --verify "${ref}^{commit}")
release_dir="${releases_dir}/${sha}"
git -C "${repository_dir}" worktree prune
if [[ ! -d ${release_dir} ]]; then
  git -C "${repository_dir}" worktree add --detach "${release_dir}" "${sha}"
fi

if [[ ! -f ${env_file} ]]; then
  umask 077
  database_password=$(openssl rand -hex 32)
  cat > "${env_file}" <<EOF
POSTGRES_DB=inf_project_preprod
POSTGRES_USER=inf_project
POSTGRES_PASSWORD=${database_password}
APP_PORT=8080
ALLOW_SHARED_STATE_REPLACE=false
BODY_LIMIT_BYTES=5242880
COMMAND_RECEIPT_MAX_ROWS=10000
COMMAND_RECEIPT_RETENTION_HOURS=168
LOG_LEVEL=info
PG_POOL_MAX=10
PG_STATEMENT_TIMEOUT_MS=5000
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

current_sha=""
if [[ -s ${shared_dir}/current-sha ]]; then
  current_sha=$(tr -d '[:space:]' < "${shared_dir}/current-sha")
fi
recorded_previous_sha=""
if [[ -s ${shared_dir}/previous-sha ]]; then
  recorded_previous_sha=$(tr -d '[:space:]' < "${shared_dir}/previous-sha")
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

restore_current_release() {
  if [[ -z ${current_sha} || ! -f ${releases_dir}/${current_sha}/compose.preprod.yaml ]]; then
    echo "No previously confirmed infrastructure release is available for automatic restore." >&2
    return 1
  fi

  local current_release="${releases_dir}/${current_sha}"
  local current_version
  current_version=$(sed -n 's/^[[:space:]]*"version": "\([^"]*\)",/\1/p' "${current_release}/package.json" | head -n 1)
  APP_GIT_SHA=${current_sha} \
  APP_IMAGE_TAG=${current_sha} \
  APP_VERSION=${current_version} \
    "${docker_command[@]}" compose \
      --env-file "${env_file}" \
      -f "${current_release}/compose.preprod.yaml" \
      up -d --remove-orphans --wait
  echo "The previously confirmed release ${current_sha} was restored." >&2
}

export APP_GIT_SHA=${sha}
export APP_IMAGE_TAG=${sha}
export APP_VERSION=${version}

compose=("${docker_command[@]}" compose --env-file "${env_file}" -f "${release_dir}/compose.preprod.yaml")
"${compose[@]}" build --pull

restore_or_stop_containers() {
  if ! restore_current_release; then
    "${compose[@]}" down --remove-orphans || true
  fi
}

if ! "${compose[@]}" up -d --remove-orphans --wait; then
  restore_or_stop_containers
  exit 1
fi

site_available=/etc/nginx/sites-available/inf-project-preprod
site_enabled=/etc/nginx/sites-enabled/inf-project-preprod
default_enabled=/etc/nginx/sites-enabled/default
default_target=""
site_enabled_target=""
site_backup=$(mktemp)
site_existed=false
site_was_enabled=false
default_was_enabled=false
if [[ -L ${default_enabled} ]]; then
  default_target=$(readlink "${default_enabled}")
  default_was_enabled=true
fi
if [[ -L ${site_enabled} ]]; then
  site_enabled_target=$(readlink "${site_enabled}")
  site_was_enabled=true
fi
if [[ -f ${site_available} ]]; then
  sudo cp "${site_available}" "${site_backup}"
  site_existed=true
fi

restore_nginx_configuration() {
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
  if [[ ${default_was_enabled} == true ]]; then
    sudo ln -sfn "${default_target}" "${default_enabled}"
  else
    sudo rm -f "${default_enabled}"
  fi
  sudo nginx -t
  sudo systemctl reload nginx
}

if ! {
  sudo install -m 0644 "${release_dir}/infra/nginx/host-preprod.conf" "${site_available}"
  sudo ln -sfn "${site_available}" "${site_enabled}"
  sudo rm -f "${default_enabled}"
  sudo nginx -t
  sudo systemctl reload nginx
  "${release_dir}/scripts/preprod/smoke-test.sh"
}; then
  echo "PREPROD validation failed; restoring the previous confirmed state." >&2
  restore_or_stop_containers
  restore_nginx_configuration || true
  rm -f "${site_backup}"
  exit 1
fi
rm -f "${site_backup}"

previous_sha=${current_sha}
if [[ ${current_sha} == "${sha}" ]]; then
  previous_sha=${recorded_previous_sha}
fi
if [[ -n ${previous_sha} && ${previous_sha} != "${sha}" ]]; then
  printf '%s\n' "${previous_sha}" > "${shared_dir}/previous-sha"
fi
printf '%s\n' "${sha}" > "${shared_dir}/current-sha"
ln -sfn "${release_dir}" "${app_root}/current"

cleanup_old_artifacts "${sha}" "${previous_sha}"
"${docker_command[@]}" builder prune --force >/dev/null || true

echo "INF Project ${version} (${sha}) is running on PREPROD."
