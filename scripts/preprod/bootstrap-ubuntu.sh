#!/usr/bin/env bash
set -Eeuo pipefail

if [[ ${EUID} -ne 0 ]]; then
  echo "Run this script with sudo." >&2
  exit 1
fi

if [[ ! -r /etc/os-release ]]; then
  echo "Cannot detect the operating system." >&2
  exit 1
fi

source /etc/os-release
if [[ ${ID:-} != "ubuntu" || ${VERSION_ID:-} != "22.04" ]]; then
  echo "This bootstrap is validated only for Ubuntu 22.04." >&2
  exit 1
fi
if [[ $(dpkg --print-architecture) != "amd64" ]]; then
  echo "This bootstrap is validated only for amd64." >&2
  exit 1
fi

deploy_user=${SUDO_USER:-}
if [[ -z ${deploy_user} || ${deploy_user} == "root" ]]; then
  echo "Run through sudo from the account that will deploy the application." >&2
  exit 1
fi

conflicts=()
for package in docker.io docker-compose docker-compose-v2 podman-docker containerd runc; do
  if dpkg-query -W -f='${Status}' "${package}" 2>/dev/null | grep -q "install ok installed"; then
    conflicts+=("${package}")
  fi
done
if (( ${#conflicts[@]} > 0 )); then
  echo "Conflicting container packages are installed: ${conflicts[*]}" >&2
  echo "Review and remove them manually before continuing." >&2
  exit 1
fi

apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl git nginx openssl

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y \
  docker-ce \
  docker-ce-cli \
  containerd.io \
  docker-buildx-plugin \
  docker-compose-plugin

systemctl enable --now docker nginx
install -d -m 0750 -o "${deploy_user}" -g "${deploy_user}" /opt/inf-project
install -d -m 0700 -o "${deploy_user}" -g "${deploy_user}" /opt/inf-project/shared
install -d -m 0750 -o "${deploy_user}" -g "${deploy_user}" /opt/inf-project/releases
usermod -aG docker "${deploy_user}"

docker version >/dev/null
docker compose version >/dev/null

echo "Bootstrap complete. Sign out and reconnect so Docker group membership takes effect."
