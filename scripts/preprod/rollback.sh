#!/usr/bin/env bash
set -Eeuo pipefail

app_root=${INF_PROJECT_ROOT:-/opt/inf-project}
previous_file="${app_root}/shared/previous-sha"
if [[ ! -s ${previous_file} ]]; then
  echo "No previous compatible release has been recorded." >&2
  exit 1
fi

previous_sha=$(tr -d '[:space:]' < "${previous_file}")
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
exec "${script_dir}/deploy.sh" "${previous_sha}"
