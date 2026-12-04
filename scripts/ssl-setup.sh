#!/usr/bin/env bash
# ==============================================================================
# StarMeet SSL Setup Helper (Self-Signed or Let's Encrypt)
# Repository: https://github.com/arimakomi/starmeet
# ==============================================================================
set -euo pipefail

INSTALL_DIR="${STARMEET_DIR:-/opt/starmeet}"
source "${INSTALL_DIR}/.env"

CERT_DIR="${INSTALL_DIR}/config/web/keys"
mkdir -p "${CERT_DIR}"

if [[ "${STARMEET_SSL_MODE}" == "letsencrypt" ]]; then
  echo "[ssl] Enabling Let's Encrypt in Jitsi Web container for ${LETSENCRYPT_DOMAIN}..."
  sed -i 's/^ENABLE_LETSENCRYPT=.*/ENABLE_LETSENCRYPT=1/' "${INSTALL_DIR}/.env"
  docker compose --project-directory "${INSTALL_DIR}" up -d --force-recreate web
  echo "[OK] Let's Encrypt certificate provisioning triggered."
else
  echo "[ssl] Generating 365-day self-signed TLS certificate for ${DOCKER_HOST_ADDRESS}..."
  openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
    -keyout "${CERT_DIR}/cert.key" \
    -out "${CERT_DIR}/cert.crt" \
    -subj "/CN=${DOCKER_HOST_ADDRESS}/O=${STARMEET_APP_NAME}"
  docker compose --project-directory "${INSTALL_DIR}" restart web
  echo "[OK] Self-signed TLS certificate installed in ${CERT_DIR}."
fi
