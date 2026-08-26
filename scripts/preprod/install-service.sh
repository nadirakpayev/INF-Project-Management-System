#!/usr/bin/env bash
set -Eeuo pipefail

if [[ ${EUID} -ne 0 ]]; then
  echo "Run this script with sudo." >&2
  exit 1
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
release_dir=$(cd -- "${script_dir}/../.." && pwd)
unit_source="${release_dir}/infra/systemd/inf-project-preprod.service"
backup_unit_source="${release_dir}/infra/systemd/inf-project-preprod-backup.service"
backup_timer_source="${release_dir}/infra/systemd/inf-project-preprod-backup.timer"
unit_target=/etc/systemd/system/inf-project-preprod.service
backup_unit_target=/etc/systemd/system/inf-project-preprod-backup.service
backup_timer_target=/etc/systemd/system/inf-project-preprod-backup.timer
control_target=/usr/local/sbin/inf-project-preprod-control
deploy_target=/usr/local/sbin/inf-project-preprod-deploy
rollback_target=/usr/local/sbin/inf-project-preprod-rollback
backup_target=/usr/local/sbin/inf-project-preprod-backup
shared_dir="${INF_PROJECT_ROOT:-/opt/inf-project}/shared"

for required_file in \
  "${unit_source}" \
  "${backup_unit_source}" \
  "${backup_timer_source}" \
  "${script_dir}/service-control.sh" \
  "${script_dir}/deploy.sh" \
  "${script_dir}/rollback.sh" \
  "${script_dir}/backup.sh"; do
  if [[ ! -f ${required_file} ]]; then
    echo "Required service artifact is missing: ${required_file}" >&2
    exit 1
  fi
done

if [[ ! -d ${shared_dir} ]]; then
  echo "PREPROD shared directory is missing: ${shared_dir}" >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not available." >&2
  exit 1
fi

staging_dir=$(mktemp -d /run/inf-project-preprod-install.XXXXXX)
committed=false
lock_held=false
service_was_enabled=false
service_was_active=false
stack_was_running=false
backup_timer_was_enabled=false
backup_timer_was_active=false

targets=(
  "${control_target}"
  "${deploy_target}"
  "${rollback_target}"
  "${backup_target}"
  "${unit_target}"
  "${backup_unit_target}"
  "${backup_timer_target}"
)
staged=(
  "${staging_dir}/inf-project-preprod-control"
  "${staging_dir}/inf-project-preprod-deploy"
  "${staging_dir}/inf-project-preprod-rollback"
  "${staging_dir}/inf-project-preprod-backup"
  "${staging_dir}/inf-project-preprod.service"
  "${staging_dir}/inf-project-preprod-backup.service"
  "${staging_dir}/inf-project-preprod-backup.timer"
)

restore_installation() {
  local index
  echo "Service installation failed; restoring the previous control plane." >&2
  systemctl stop inf-project-preprod-backup.timer >/dev/null 2>&1 || true
  if [[ ${lock_held} != true ]]; then
    systemctl stop inf-project-preprod.service >/dev/null 2>&1 || true
    flock "${installer_lock_fd}"
    lock_held=true
  fi
  for index in "${!targets[@]}"; do
    rm -f "${targets[$index]}"
    if [[ -e ${staging_dir}/backup-${index} || -L ${staging_dir}/backup-${index} ]]; then
      cp -a "${staging_dir}/backup-${index}" "${targets[$index]}"
    fi
  done
  systemctl daemon-reload || true
  systemctl reset-failed inf-project-preprod.service 2>/dev/null || true
  if [[ ${service_was_enabled} == true ]]; then
    systemctl enable inf-project-preprod.service >/dev/null 2>&1 || true
  else
    systemctl disable inf-project-preprod.service >/dev/null 2>&1 || true
  fi
  if [[ ${backup_timer_was_enabled} == true ]]; then
    systemctl enable inf-project-preprod-backup.timer >/dev/null 2>&1 || true
  else
    systemctl disable inf-project-preprod-backup.timer >/dev/null 2>&1 || true
  fi
  if [[ ${lock_held} == true ]]; then
    flock -u "${installer_lock_fd}" || true
    lock_held=false
  fi
  if [[ ${service_was_active} == true ]]; then
    systemctl restart inf-project-preprod.service || true
  elif [[ ${stack_was_running} == true ]]; then
    INF_PROJECT_ROOT=${INF_PROJECT_ROOT:-/opt/inf-project} \
      "${script_dir}/service-control.sh" start || true
  fi
  if [[ ${backup_timer_was_active} == true ]]; then
    systemctl start inf-project-preprod-backup.timer >/dev/null 2>&1 || true
  else
    systemctl stop inf-project-preprod-backup.timer >/dev/null 2>&1 || true
  fi
}

finish() {
  local status=$?
  trap - EXIT
  if [[ ${committed} != true ]]; then
    restore_installation
  fi
  rm -rf -- "${staging_dir}"
  exit "${status}"
}

cleanup_staging() {
  local status=$?
  trap - EXIT
  rm -rf -- "${staging_dir}"
  exit "${status}"
}
trap cleanup_staging EXIT

install -m 0755 "${script_dir}/service-control.sh" "${staged[0]}"
install -m 0755 "${script_dir}/deploy.sh" "${staged[1]}"
install -m 0755 "${script_dir}/rollback.sh" "${staged[2]}"
install -m 0755 "${script_dir}/backup.sh" "${staged[3]}"
install -m 0644 "${unit_source}" "${staged[4]}"
install -m 0644 "${backup_unit_source}" "${staged[5]}"
install -m 0644 "${backup_timer_source}" "${staged[6]}"
bash -n "${staged[0]}" "${staged[1]}" "${staged[2]}" "${staged[3]}"

exec {installer_lock_fd}<"${shared_dir}"
if ! flock -w 600 "${installer_lock_fd}"; then
  echo "Another PREPROD lifecycle operation is still running." >&2
  exit 1
fi
lock_held=true

systemctl is-enabled --quiet inf-project-preprod.service 2>/dev/null && service_was_enabled=true
systemctl is-active --quiet inf-project-preprod.service && service_was_active=true
systemctl is-enabled --quiet inf-project-preprod-backup.timer 2>/dev/null && backup_timer_was_enabled=true
systemctl is-active --quiet inf-project-preprod-backup.timer && backup_timer_was_active=true
if [[ $(docker ps --quiet --filter label=com.docker.compose.project=inf-project-preprod | wc -l) -gt 0 ]]; then
  stack_was_running=true
fi
for index in "${!targets[@]}"; do
  if [[ -e ${targets[$index]} || -L ${targets[$index]} ]]; then
    cp -a "${targets[$index]}" "${staging_dir}/backup-${index}"
  fi
done
trap finish EXIT

install -d -m 0755 /usr/local/sbin
install -m 0755 "${staged[0]}" "${control_target}"
install -m 0755 "${staged[1]}" "${deploy_target}"
install -m 0755 "${staged[2]}" "${rollback_target}"
install -m 0755 "${staged[3]}" "${backup_target}"
systemd-analyze verify "${staged[4]}" "${staged[5]}" "${staged[6]}"
install -m 0644 "${staged[4]}" "${unit_target}"
install -m 0644 "${staged[5]}" "${backup_unit_target}"
install -m 0644 "${staged[6]}" "${backup_timer_target}"
systemd-analyze verify "${unit_target}" "${backup_unit_target}" "${backup_timer_target}"

for index in "${!targets[@]}"; do
  cmp --silent "${staged[$index]}" "${targets[$index]}"
done

systemctl daemon-reload
systemctl enable inf-project-preprod.service
systemctl enable --now inf-project-preprod-backup.timer
flock -u "${installer_lock_fd}"
lock_held=false

if [[ ${service_was_active} == true ]]; then
  systemctl reload inf-project-preprod.service
else
  systemctl start inf-project-preprod.service
fi
systemctl is-enabled --quiet inf-project-preprod.service
systemctl is-active --quiet inf-project-preprod.service
systemctl is-enabled --quiet inf-project-preprod-backup.timer
systemctl is-active --quiet inf-project-preprod-backup.timer

committed=true
echo "INF Project PREPROD service and verified backup timer are installed and active."
