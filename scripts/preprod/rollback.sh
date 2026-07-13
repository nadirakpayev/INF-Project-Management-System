#!/usr/bin/env bash
set -Eeuo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
deploy_command=/usr/local/sbin/inf-project-preprod-deploy
if [[ ! -x ${deploy_command} ]]; then
  deploy_command="${script_dir}/deploy.sh"
fi
exec "${deploy_command}" --previous
