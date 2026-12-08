#!/usr/bin/env bash
# ==============================================================================
# StarMeet Quick-Link Legacy & Live Updater Bootstrapper
# Repository: https://github.com/arimakomi/starmeet
# Always fetches the latest update.sh (cache-busted), updates the local updater
# itself, and upgrades any older StarMeet installation cleanly.
# Quick Usage:
#   curl -fsSL https://raw.githubusercontent.com/arimakomi/starmeet/main/upgrade.sh | sudo bash
# ==============================================================================
set -euo pipefail

REPO_SLUG="arimakomi/starmeet"
BRANCH="${STARMEET_BRANCH:-main}"
INSTALL_DIR="${STARMEET_DIR:-/opt/starmeet}"

if [[ "${EUID}" -ne 0 ]]; then
  printf "[ERR] Please run upgrade.sh as root or with sudo.\n" >&2
  exit 1
fi

CACHE_BUST="$(date +%s)"
UPDATER_URL="https://raw.githubusercontent.com/${REPO_SLUG}/${BRANCH}/update.sh?t=${CACHE_BUST}"
TMP_UPDATER="$(mktemp /tmp/starmeet-quick-update.XXXXXX.sh)"
trap 'rm -f "${TMP_UPDATER}"' EXIT

printf "[upgrade] Fetching latest StarMeet updater from GitHub (${REPO_SLUG}@${BRANCH})...\n"
curl -fsSL --retry 2 --connect-timeout 15 --max-time 60 "${UPDATER_URL}" -o "${TMP_UPDATER}"

if ! head -n 1 "${TMP_UPDATER}" | grep -q '^#!'; then
  printf "[ERR] Downloaded updater is invalid. Check your connection to GitHub.\n" >&2
  exit 1
fi

chmod 0755 "${TMP_UPDATER}"
if [[ -d "${INSTALL_DIR}" ]]; then
  cp "${TMP_UPDATER}" "${INSTALL_DIR}/update.sh"
  chmod 0755 "${INSTALL_DIR}/update.sh"
fi

exec env STARMEET_DIR="${INSTALL_DIR}" STARMEET_BRANCH="${BRANCH}" bash "${TMP_UPDATER}" --no-self-update "$@"
