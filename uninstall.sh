#!/usr/bin/env bash
# ==============================================================================
# StarMeet Clean Uninstaller
# Repository: https://github.com/arimakomi/starmeet
# ==============================================================================
set -euo pipefail

INSTALL_DIR="${STARMEET_DIR:-/opt/starmeet}"
BIN_PATH="/usr/local/bin/starmeet"

read -rp "Are you sure you want to completely remove StarMeet? [y/N]: " confirm
if [[ "${confirm,,}" != "y" ]]; then
  echo "Aborted."
  exit 0
fi

if [[ -d "${INSTALL_DIR}" ]]; then
  read -rp "Create a final backup before deleting? [Y/n]: " do_bak
  if [[ "${do_bak,,}" != "n" && -x "${INSTALL_DIR}/scripts/backup.sh" ]]; then
    bash "${INSTALL_DIR}/scripts/backup.sh" || true
    cp -a "${INSTALL_DIR}/backups" "/root/starmeet-final-backups" 2>/dev/null || true
    echo "Final backup copied to /root/starmeet-final-backups"
  fi
  docker compose --project-directory "${INSTALL_DIR}" down --volumes --remove-orphans || true
  rm -rf "${INSTALL_DIR}"
fi

rm -f "${BIN_PATH}"
(crontab -l 2>/dev/null | grep -v "starmeet/scripts/backup.sh") | crontab - 2>/dev/null || true

echo "[OK] StarMeet and its CLI have been removed cleanly."
