#!/usr/bin/env bash
# ==============================================================================
# StarMeet Automated Backup Script
# Repository: https://github.com/arimakomi/starmeet
# ==============================================================================
set -euo pipefail

INSTALL_DIR="${STARMEET_DIR:-/opt/starmeet}"
BACKUP_DIR="${INSTALL_DIR}/backups"
RETENTION_DAYS=14
STAMP="$(date +%Y%m%d-%H%M%S)"
ARCHIVE="${BACKUP_DIR}/starmeet-backup-${STAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"
cd "${INSTALL_DIR}"

echo "[backup] Archiving .env, branding assets, and Prosody user data..."
tar -czf "${ARCHIVE}" \
  .env \
  branding \
  docker-compose.yml \
  config/prosody/config/data 2>/dev/null || tar -czf "${ARCHIVE}" .env branding docker-compose.yml

# Prune old backups beyond retention window
find "${BACKUP_DIR}" -type f -name "starmeet-backup-*.tar.gz" -mtime +${RETENTION_DAYS} -delete 2>/dev/null || true

echo "[OK] Backup saved: ${ARCHIVE} ($(du -h "${ARCHIVE}" | cut -f1))"
