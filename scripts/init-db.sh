#!/usr/bin/env bash
# ==============================================================================
# StarMeet Local SQLite Database Initializer & Backup Helper
# Repository: https://github.com/arimakomi/starmeet
# Automatically called by install.sh, update.sh, and "starmeet db"
# ==============================================================================
set -euo pipefail

INSTALL_DIR="${STARMEET_DIR:-/opt/starmeet}"
DATA_DIR="${INSTALL_DIR}/data"
DB_FILE="${DATA_DIR}/starmeet.db"
ACTION="${1:-init}"

info() { printf "\033[0;34m[db]\033[0m %s\n" "$1"; }
ok()   { printf "\033[0;32m[OK]\033[0m %s\n" "$1"; }

case "${ACTION}" in
  init|migrate)
    mkdir -p "${DATA_DIR}" "${DATA_DIR}/avatars"
    chmod 775 "${DATA_DIR}"
    chmod 755 "${DATA_DIR}/avatars"
    # Node user inside node:22-alpine uses uid/gid 1000
    chown -R 1000:1000 "${DATA_DIR}" 2>/dev/null || true
    if [[ -f "${DB_FILE}" ]]; then
      info "Existing local SQLite database preserved at ${DB_FILE}."
    else
      info "Prepared local SQLite data directory at ${DATA_DIR} (auto-initialized on portal boot)."
    fi
    ok "Local SQLite & user avatar storage ready."
    ;;
  status)
    if [[ -f "${DB_FILE}" ]]; then
      size="$(du -h "${DB_FILE}" | awk '{print $1}')"
      ok "Local SQLite DB active: ${DB_FILE} (${size})"
    else
      info "SQLite DB file will be created at ${DB_FILE} on first portal start."
    fi
    ;;
  backup)
    mkdir -p "${INSTALL_DIR}/backups"
    stamp="$(date +%Y%m%d-%H%M%S)"
    if [[ -f "${DB_FILE}" ]]; then
      cp "${DB_FILE}" "${INSTALL_DIR}/backups/starmeet-db-${stamp}.sqlite"
      ok "SQLite backup saved: ${INSTALL_DIR}/backups/starmeet-db-${stamp}.sqlite"
    else
      info "No SQLite database file found yet at ${DB_FILE}."
    fi
    ;;
  *)
    printf "Usage: bash scripts/init-db.sh <init|status|backup>\n"
    exit 1
    ;;
esac
