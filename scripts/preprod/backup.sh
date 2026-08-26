#!/usr/bin/env bash
set -Eeuo pipefail

app_root=${INF_PROJECT_ROOT:-/opt/inf-project}
shared_dir="${app_root}/shared"
env_file="${shared_dir}/.env"
backup_root="${shared_dir}/backups"
attachments_root="${shared_dir}/attachments"
current_sha_file="${shared_dir}/current-sha"

read_env_value() {
  local name=$1
  local fallback=${2:-}
  local value
  value=$(sed -n "s/^${name}=//p" "${env_file}" | tail -n 1)
  printf '%s' "${value:-${fallback}}"
}

positive_integer() {
  local name=$1
  local value=$2
  if [[ ! ${value} =~ ^[0-9]+$ ]] || (( value < 1 )); then
    echo "${name} must be a positive integer." >&2
    exit 1
  fi
}

if [[ ! -r ${env_file} || ! -s ${current_sha_file} ]]; then
  echo "Confirmed release metadata or environment is missing." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not available." >&2
  exit 1
fi

current_sha=$(tr -d '[:space:]' <"${current_sha_file}")
if [[ ! ${current_sha} =~ ^[0-9a-f]{40,64}$ ]]; then
  echo "The confirmed release SHA is invalid." >&2
  exit 1
fi
release_dir="${app_root}/releases/${current_sha}"
compose_file="${release_dir}/compose.preprod.yaml"
if [[ ! -f ${compose_file} || ! -f ${release_dir}/package.json ]]; then
  echo "The confirmed release is incomplete." >&2
  exit 1
fi
version=$(sed -n 's/^[[:space:]]*"version": "\([^"]*\)",/\1/p' "${release_dir}/package.json" | head -n 1)
if [[ -z ${version} ]]; then
  echo "Cannot determine the confirmed application version." >&2
  exit 1
fi

retention_days=$(read_env_value BACKUP_RETENTION_DAYS 14)
minimum_free_mb=$(read_env_value BACKUP_MIN_FREE_MB 1024)
mirror_dir=$(read_env_value BACKUP_MIRROR_DIR "")
lock_wait_seconds=${BACKUP_LOCK_WAIT_SECONDS:-900}
positive_integer BACKUP_RETENTION_DAYS "${retention_days}"
positive_integer BACKUP_MIN_FREE_MB "${minimum_free_mb}"
positive_integer BACKUP_LOCK_WAIT_SECONDS "${lock_wait_seconds}"

install -d -m 0700 "${backup_root}" "${attachments_root}"
backup_root=$(realpath "${backup_root}")
shared_dir=$(realpath "${shared_dir}")
case ${backup_root} in
  "${shared_dir}"/backups) ;;
  *)
    echo "Refusing to use an unexpected backup directory: ${backup_root}" >&2
    exit 1
    ;;
esac

available_kb=$(df -Pk "${backup_root}" | awk 'NR == 2 { print $4 }')
if [[ ! ${available_kb} =~ ^[0-9]+$ ]] || (( available_kb < minimum_free_mb * 1024 )); then
  echo "At least ${minimum_free_mb} MB of free space is required for backup." >&2
  exit 1
fi

export APP_GIT_SHA=${current_sha}
export APP_IMAGE_TAG=${current_sha}
export APP_VERSION=${version}
compose=(
  docker compose
  --project-name inf-project-preprod
  --env-file "${env_file}"
  -f "${compose_file}"
)

exec {lifecycle_lock_fd}<"${shared_dir}"
if ! flock -w "${lock_wait_seconds}" "${lifecycle_lock_fd}"; then
  echo "Another lifecycle or backup operation is still running." >&2
  exit 1
fi

backup_id="$(date -u +%Y%m%dT%H%M%SZ)-${current_sha:0:12}"
working_dir=$(mktemp -d "${backup_root}/.incomplete.${backup_id}.XXXXXX")
final_dir="${backup_root}/${backup_id}"
chmod 0700 "${working_dir}"
api_was_running=false
api_stopped=false
committed=false
verify_container=""
verify_volume=""
extract_dir=""
mirror_tmp=""

safe_remove_working_dir() {
  [[ -n ${working_dir:-} ]] || return 0
  case $(realpath -m "${working_dir}") in
    "${backup_root}"/.incomplete.*) rm -rf -- "${working_dir}" ;;
    *) echo "Refusing to remove unexpected working directory." >&2; return 1 ;;
  esac
}

restart_api() {
  if [[ ${api_stopped} == true && ${api_was_running} == true ]]; then
    "${compose[@]}" up -d --no-deps --wait api
    api_stopped=false
  fi
}

cleanup() {
  local status=$?
  trap - EXIT INT TERM HUP
  set +e
  if [[ -n ${verify_container} ]]; then
    docker rm -f "${verify_container}" >/dev/null 2>&1 || true
  fi
  if [[ -n ${verify_volume} ]]; then
    docker volume rm "${verify_volume}" >/dev/null 2>&1 || true
  fi
  if [[ -n ${extract_dir} ]]; then
    case $(realpath -m "${extract_dir}") in
      "${backup_root}"/.verify.*) rm -rf -- "${extract_dir}" ;;
    esac
  fi
  if [[ -n ${mirror_tmp} ]]; then
    case $(realpath -m "${mirror_tmp}") in
      "${mirror_dir}"/.incomplete.*) rm -rf -- "${mirror_tmp}" ;;
    esac
  fi
  restart_api || status=1
  if [[ ${committed} != true ]]; then
    safe_remove_working_dir || status=1
  fi
  exit "${status}"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

if [[ -n $("${compose[@]}" ps --status running --quiet api) ]]; then
  api_was_running=true
  api_stopped=true
  "${compose[@]}" stop --timeout 30 api
fi

install -m 0600 /dev/null "${working_dir}/database.dump"
"${compose[@]}" exec -T db sh -eu -c '
  export PGPASSWORD="${POSTGRES_PASSWORD}"
  exec pg_dump --format=custom --compress=6 --no-owner --no-privileges \
    --username="${POSTGRES_USER}" --dbname="${POSTGRES_DB}"
' >"${working_dir}/database.dump"
if [[ ! -s ${working_dir}/database.dump ]]; then
  echo "PostgreSQL produced an empty backup." >&2
  exit 1
fi

tar --create --gzip --file "${working_dir}/attachments.tar.gz" \
  --directory "${attachments_root}" .
chmod 0600 "${working_dir}/attachments.tar.gz"

cat >"${working_dir}/manifest.json" <<EOF
{
  "formatVersion": 1,
  "createdAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "applicationVersion": "${version}",
  "gitSha": "${current_sha}",
  "databaseFormat": "postgres-custom",
  "attachmentsFormat": "tar-gzip"
}
EOF
chmod 0600 "${working_dir}/manifest.json"
(
  cd "${working_dir}"
  sha256sum database.dump attachments.tar.gz manifest.json >checksums.sha256
)
chmod 0600 "${working_dir}/checksums.sha256"

restart_api

(
  cd "${working_dir}"
  sha256sum --check --strict checksums.sha256
)
"${compose[@]}" exec -T db pg_restore --list <"${working_dir}/database.dump" >/dev/null

verify_container="inf-project-backup-verify-$$"
verify_volume="inf-project-backup-verify-$$"
verify_password=$(openssl rand -hex 24)
docker volume create "${verify_volume}" >/dev/null
docker run --detach --name "${verify_container}" --network none \
  --security-opt no-new-privileges:true \
  --env POSTGRES_DB=verify --env POSTGRES_USER=verify \
  --env "POSTGRES_PASSWORD=${verify_password}" \
  --volume "${verify_volume}:/var/lib/postgresql/data" \
  postgres:16.14-alpine3.23 >/dev/null

for _ in $(seq 1 60); do
  if docker exec "${verify_container}" pg_isready -U verify -d verify >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
if ! docker exec "${verify_container}" pg_isready -U verify -d verify >/dev/null 2>&1; then
  echo "Disposable restore-verification PostgreSQL did not become ready." >&2
  exit 1
fi
docker exec -i "${verify_container}" pg_restore \
  --exit-on-error --single-transaction --no-owner --no-privileges \
  --username=verify --dbname=verify <"${working_dir}/database.dump"

integrity_count=$(docker exec "${verify_container}" psql --no-psqlrc --tuples-only --no-align \
  --username=verify --dbname=verify --set=ON_ERROR_STOP=1 \
  --command="select count(*) from inf_shared_state where id = 'primary' and revision >= 0 and schema_version > 0 and jsonb_typeof(state) = 'object' and schema_version = (state->>'schemaVersion')::integer;")
integrity_count=${integrity_count//[[:space:]]/}
if [[ ${integrity_count} != 1 ]]; then
  echo "Restored shared state failed its integrity probe." >&2
  exit 1
fi

# psql's regular unaligned output preserves the JSONB text exactly. COPY text
# format is not suitable here: it doubles backslashes, so a valid JSON string
# containing an escaped quote (for example an imported smart-link fragment)
# becomes invalid before the attachment verification parser reads it.
docker exec "${verify_container}" psql --no-psqlrc --tuples-only --no-align \
  --username=verify --dbname=verify --set=ON_ERROR_STOP=1 \
  --command="select state::text from inf_shared_state where id = 'primary';" \
  >"${working_dir}/verified-state.json"
chmod 0600 "${working_dir}/verified-state.json"

extract_dir=$(mktemp -d "${backup_root}/.verify.${backup_id}.XXXXXX")
chmod 0700 "${extract_dir}"
python3 - "${working_dir}/attachments.tar.gz" "${extract_dir}" <<'PY'
import sys
import tarfile
from pathlib import Path

archive = Path(sys.argv[1])
root = Path(sys.argv[2]).resolve()
with tarfile.open(archive, "r:gz") as bundle:
    members = bundle.getmembers()
    for member in members:
        target = (root / member.name).resolve()
        if target != root and root not in target.parents:
            raise SystemExit("Attachment archive contains an unsafe path.")
        if member.issym() or member.islnk() or member.isdev():
            raise SystemExit("Attachment archive contains an unsupported entry.")
    bundle.extractall(root)
PY

python3 - "${working_dir}/verified-state.json" "${extract_dir}" <<'PY'
import hashlib
import json
import sys
from pathlib import Path

state = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
root = Path(sys.argv[2]).resolve()
attachments = state.get("workItemAttachments")
if not isinstance(attachments, list):
    raise SystemExit("Restored state has no attachment metadata collection.")
for item in attachments:
    storage_key = item.get("storageKey")
    if not isinstance(storage_key, str):
        raise SystemExit("Attachment metadata contains an invalid storage key.")
    path = (root / storage_key).resolve()
    if root not in path.parents or not path.is_file() or path.is_symlink():
        raise SystemExit(f"Attachment blob is missing or unsafe: {storage_key}")
    if path.stat().st_size != item.get("sizeBytes"):
        raise SystemExit(f"Attachment size mismatch: {storage_key}")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != item.get("sha256"):
        raise SystemExit(f"Attachment checksum mismatch: {storage_key}")
PY
rm -f -- "${working_dir}/verified-state.json"

docker rm -f "${verify_container}" >/dev/null
verify_container=""
docker volume rm "${verify_volume}" >/dev/null
verify_volume=""
rm -rf -- "${extract_dir}"
extract_dir=""

if [[ -e ${final_dir} ]]; then
  echo "Backup destination already exists: ${final_dir}" >&2
  exit 1
fi
mv "${working_dir}" "${final_dir}"
working_dir=""
committed=true

if [[ -n ${mirror_dir} ]]; then
  if [[ ${mirror_dir} != /* ]]; then
    echo "BACKUP_MIRROR_DIR must be an absolute path." >&2
    exit 1
  fi
  install -d -m 0700 "${mirror_dir}"
  mirror_dir=$(realpath "${mirror_dir}")
  if [[ ${mirror_dir} == "${backup_root}" || ${mirror_dir} == "${backup_root}"/* ]]; then
    echo "BACKUP_MIRROR_DIR must be outside the local backup directory." >&2
    exit 1
  fi
  mirror_tmp="${mirror_dir}/.incomplete.${backup_id}.$$"
  cp -a "${final_dir}" "${mirror_tmp}"
  mv "${mirror_tmp}" "${mirror_dir}/${backup_id}"
  mirror_tmp=""
fi

prune_backups() {
  local root=$1
  local candidate
  while IFS= read -r -d '' candidate; do
    case $(realpath -m "${candidate}") in
      "${root}"/20*T*-*) rm -rf -- "${candidate}" ;;
      *) echo "Refusing to prune unexpected backup path." >&2; return 1 ;;
    esac
  done < <(find "${root}" -mindepth 1 -maxdepth 1 -type d \
    -name '20*T*-*' -mtime "+${retention_days}" -print0)
}
prune_backups "${backup_root}"
if [[ -n ${mirror_dir} ]]; then
  prune_backups "${mirror_dir}"
fi

echo "Verified backup ${backup_id} created successfully."
