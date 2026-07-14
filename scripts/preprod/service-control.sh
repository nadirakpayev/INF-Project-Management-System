#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  echo "Usage: $0 <start|reconcile|stop|status>" >&2
}

if [[ $# -ne 1 ]]; then
  usage
  exit 1
fi

action=$1
case ${action} in
  start|reconcile|stop|status) ;;
  *)
    usage
    exit 1
    ;;
esac

stop_timeout_seconds=${INF_PROJECT_STOP_TIMEOUT_SECONDS:-30}
if [[ ${action} == stop ]]; then
  if [[ ! ${stop_timeout_seconds} =~ ^[0-9]+$ ]] || (( stop_timeout_seconds < 1 )); then
    echo "INF_PROJECT_STOP_TIMEOUT_SECONDS must be a positive integer." >&2
    exit 1
  fi
fi

app_root=${INF_PROJECT_ROOT:-/opt/inf-project}
shared_dir="${app_root}/shared"
releases_dir="${app_root}/releases"
current_file="${shared_dir}/current-sha"
env_file="${shared_dir}/.env"
current_link="${app_root}/current"
if [[ -n ${INF_PROJECT_LIFECYCLE_LOCK_WAIT_SECONDS:-} ]]; then
  lock_wait_seconds=${INF_PROJECT_LIFECYCLE_LOCK_WAIT_SECONDS}
else
  case ${action} in
    start|reconcile) lock_wait_seconds=300 ;;
    stop) lock_wait_seconds=60 ;;
    status) lock_wait_seconds=30 ;;
  esac
fi

if [[ ! ${lock_wait_seconds} =~ ^[0-9]+$ ]] || (( lock_wait_seconds < 1 )); then
  echo "INF_PROJECT_LIFECYCLE_LOCK_WAIT_SECONDS must be a positive integer." >&2
  exit 1
fi
if [[ ! -d ${shared_dir} ]]; then
  echo "PREPROD shared directory is missing: ${shared_dir}" >&2
  exit 1
fi

export APP_RUNTIME_UID
export APP_RUNTIME_GID
APP_RUNTIME_UID=$(stat -c '%u' "${shared_dir}")
APP_RUNTIME_GID=$(stat -c '%g' "${shared_dir}")

exec {lifecycle_lock_fd}<"${shared_dir}"
if ! flock -w "${lock_wait_seconds}" "${lifecycle_lock_fd}"; then
  echo "Another PREPROD lifecycle operation is still running." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not available." >&2
  exit 1
fi

fallback_project_operation() {
  local containers=()
  case ${action} in
    stop)
      mapfile -t containers < <(docker ps --quiet --filter label=com.docker.compose.project=inf-project-preprod)
      if (( ${#containers[@]} > 0 )); then
        docker stop --time "${stop_timeout_seconds}" "${containers[@]}"
      fi
      echo "INF Project containers were stopped by project label; volumes were preserved."
      ;;
    status)
      docker ps --all \
        --filter label=com.docker.compose.project=inf-project-preprod \
        --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'
      ;;
  esac
  exit 0
}

context_valid=true
if [[ ! -s ${current_file} ]]; then
  context_valid=false
else
  sha=$(tr -d '[:space:]' < "${current_file}")
  [[ ${sha} =~ ^[0-9a-f]{40,64}$ ]] || context_valid=false
fi

if [[ ${context_valid} == true ]]; then
  release_dir="${releases_dir}/${sha}"
  compose_file="${release_dir}/compose.preprod.yaml"
  package_file="${release_dir}/package.json"
  smoke_script="${release_dir}/scripts/preprod/smoke-test.sh"
  if [[ ! -f ${env_file} || ! -f ${compose_file} ]]; then
    context_valid=false
  fi
fi

if [[ ${context_valid} != true ]]; then
  if [[ ${action} == stop || ${action} == status ]]; then
    echo "Confirmed release metadata is unavailable; using the safe project-label fallback." >&2
    fallback_project_operation
  fi
  echo "Confirmed PREPROD release metadata is missing or invalid." >&2
  exit 1
fi

version=unknown
if [[ ${action} == start || ${action} == reconcile ]]; then
  for required_file in "${package_file}" "${smoke_script}"; do
    if [[ ! -f ${required_file} ]]; then
      echo "Required PREPROD file is missing: ${required_file}" >&2
      exit 1
    fi
  done
  if [[ ! -x ${smoke_script} ]]; then
    echo "PREPROD smoke test is not executable: ${smoke_script}" >&2
    exit 1
  fi
  version=$(python3 -c 'import json, sys; value = json.load(open(sys.argv[1], encoding="utf-8")).get("version"); print(value if isinstance(value, str) else "")' "${package_file}")
  if [[ -z ${version} ]]; then
    echo "Cannot determine the confirmed application version." >&2
    exit 1
  fi
fi

resolved_release=$(readlink -f "${release_dir}")
resolved_current=$(readlink -f "${current_link}" 2>/dev/null || true)
if [[ -n ${resolved_current} && ${resolved_current} != "${resolved_release}" ]]; then
  echo "Warning: current symlink differs from current-sha; using confirmed SHA ${sha}." >&2
fi

export APP_GIT_SHA=${sha}
export APP_IMAGE_TAG=${sha}
export APP_VERSION=${version}

compose=(
  docker compose
  --project-name inf-project-preprod
  --env-file "${env_file}"
  -f "${compose_file}"
)

case ${action} in
  start|reconcile)
    for image in "inf-project-api:${sha}" "inf-project-web:${sha}"; do
      if ! docker image inspect "${image}" >/dev/null 2>&1; then
        echo "Confirmed image is missing: ${image}. Redeploy ${sha}; service start never builds or pulls." >&2
        exit 1
      fi
      image_revision=$(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "${image}")
      if [[ ${image_revision} != "${sha}" ]]; then
        echo "Image ${image} does not belong to confirmed SHA ${sha}." >&2
        exit 1
      fi
    done

    stack_touched=false
    stop_partial_stack() {
      local status=$?
      trap - ERR
      if [[ ${stack_touched} == true ]]; then
        echo "PREPROD start failed; stopping the partially started stack without removing its volume." >&2
        "${compose[@]}" stop --timeout 30 || true
      fi
      exit "${status}"
    }
    trap stop_partial_stack ERR

    "${compose[@]}" config --quiet
    stack_touched=true
    "${compose[@]}" up \
      --detach \
      --no-build \
      --pull never \
      --remove-orphans \
      --wait \
      --wait-timeout 180
    "${smoke_script}"
    trap - ERR
    echo "INF Project ${version} (${sha}) is ready."
    ;;
  stop)
    if ! "${compose[@]}" stop --timeout "${stop_timeout_seconds}"; then
      echo "Compose stop failed; using the safe project-label fallback." >&2
      fallback_project_operation
    fi
    echo "INF Project ${version} (${sha}) is stopped; the PostgreSQL volume was preserved."
    ;;
  status)
    if ! "${compose[@]}" ps; then
      echo "Compose status failed; using the project-label fallback." >&2
      fallback_project_operation
    fi
    ;;
esac
