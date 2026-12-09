#!/usr/bin/env bash
# ==============================================================================
# StarMeet Self-Updating Standalone Updater (GitHub Release + SQLite + Docker)
# Repository: https://github.com/arimakomi/starmeet
# Works on both new and older installations (with or without .git).
# Automatically updates itself first, syncs all newly added files/folders,
# migrates .env & local SQLite DB, and rebuilds containers without data loss.
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/arimakomi/starmeet/main/update.sh | sudo bash
#   curl -fsSL https://raw.githubusercontent.com/arimakomi/starmeet/main/upgrade.sh | sudo bash
#   sudo bash update.sh [--skip-docker] [--branch main] [--dir /opt/starmeet]
# ==============================================================================
set -euo pipefail

INSTALL_DIR="${STARMEET_DIR:-/opt/starmeet}"
REPO_SLUG="arimakomi/starmeet"
BRANCH="${STARMEET_BRANCH:-main}"
REPO_GIT_URL="https://github.com/${REPO_SLUG}.git"
REPO_TAR_URL="https://github.com/${REPO_SLUG}/archive/refs/heads/${BRANCH}.tar.gz"
SKIP_DOCKER="0"
NO_SELF_UPDATE="0"
ORIG_ARGS=("$@")

C_RESET='\033[0m'
C_BOLD='\033[1m'
C_BLUE='\033[0;34m'
C_CYAN='\033[0;36m'
C_GREEN='\033[0;32m'
C_AMBER='\033[0;33m'
C_RED='\033[0;31m'

info() { printf "${C_BLUE}[update]${C_RESET} %s\n" "$1"; }
ok()   { printf "${C_GREEN}[OK]${C_RESET} %s\n" "$1"; }
warn() { printf "${C_AMBER}[WARN]${C_RESET} %s\n" "$1"; }
err()  { printf "${C_RED}[ERR]${C_RESET} %s\n" "$1" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-docker)    SKIP_DOCKER="1"; shift ;;
    --no-self-update) NO_SELF_UPDATE="1"; shift ;;
    --branch)         BRANCH="${2:-main}"; REPO_TAR_URL="https://github.com/${REPO_SLUG}/archive/refs/heads/${BRANCH}.tar.gz"; shift 2 ;;
    --dir)            INSTALL_DIR="${2:-/opt/starmeet}"; shift 2 ;;
    -h|--help)
      printf "Usage: sudo bash update.sh [--skip-docker] [--branch main] [--dir /opt/starmeet]\n"
      exit 0
      ;;
    *) warn "Ignoring unknown option: $1"; shift ;;
  esac
done

if [[ "${EUID}" -ne 0 ]]; then
  err "Please run update.sh as root or with sudo."
fi

if [[ ! -d "${INSTALL_DIR}" ]]; then
  err "StarMeet installation not found at ${INSTALL_DIR}. Run install.sh first."
fi

# 0. Self-update local updater first so even an older local update.sh always runs the latest upgrade logic
if [[ "${NO_SELF_UPDATE}" != "1" ]] && command -v curl >/dev/null 2>&1; then
  SELF_TMP="$(mktemp /tmp/starmeet-self-update.XXXXXX.sh)"
  SELF_URL="https://raw.githubusercontent.com/${REPO_SLUG}/${BRANCH}/update.sh?t=$(date +%s)"
  if curl -fsSL --connect-timeout 10 --max-time 30 "${SELF_URL}" -o "${SELF_TMP}" 2>/dev/null && head -n 1 "${SELF_TMP}" | grep -q '^#!'; then
    chmod 0755 "${SELF_TMP}"
    cp "${SELF_TMP}" "${INSTALL_DIR}/update.sh"
    chmod 0755 "${INSTALL_DIR}/update.sh"
    ok "Updater refreshed to latest GitHub release (${REPO_SLUG}@${BRANCH})."
    exec env STARMEET_DIR="${INSTALL_DIR}" STARMEET_BRANCH="${BRANCH}" bash "${INSTALL_DIR}/update.sh" --no-self-update "${ORIG_ARGS[@]}"
  else
    rm -f "${SELF_TMP}"
  fi
fi

TMP_DIR="$(mktemp -d /tmp/starmeet-upgrade.XXXXXX)"
trap 'rm -rf "${TMP_DIR}"' EXIT

printf "\n${C_CYAN}${C_BOLD}================================================================${C_RESET}\n"
printf "${C_BOLD}  StarMeet Updater — github.com/${REPO_SLUG} (${BRANCH})${C_RESET}\n"
printf "${C_CYAN}================================================================${C_RESET}\n"

# 1. Pre-update safety snapshot of user configuration, custom logo assets & local SQLite DB
if [[ -f "${INSTALL_DIR}/.env" ]]; then
  cp "${INSTALL_DIR}/.env" "${TMP_DIR}/env.backup"
  info "Preserved existing .env configuration."
fi
if [[ -d "${INSTALL_DIR}/branding/assets" ]]; then
  mkdir -p "${TMP_DIR}/assets_backup"
  cp -a "${INSTALL_DIR}/branding/assets/." "${TMP_DIR}/assets_backup/" 2>/dev/null || true
fi
if [[ -f "${INSTALL_DIR}/data/starmeet.db" ]]; then
  mkdir -p "${TMP_DIR}/db_backup"
  cp -a "${INSTALL_DIR}/data/starmeet.db"* "${TMP_DIR}/db_backup/" 2>/dev/null || true
  info "Preserved existing local SQLite database."
fi
if [[ -d "${INSTALL_DIR}/data/avatars" ]]; then
  mkdir -p "${TMP_DIR}/avatars_backup"
  cp -a "${INSTALL_DIR}/data/avatars/." "${TMP_DIR}/avatars_backup/" 2>/dev/null || true
  info "Preserved user profile avatars."
fi
if [[ -x "${INSTALL_DIR}/scripts/backup.sh" ]]; then
  info "Creating pre-update backup archive..."
  STARMEET_DIR="${INSTALL_DIR}" bash "${INSTALL_DIR}/scripts/backup.sh" >/dev/null 2>&1 || warn "Pre-update backup skipped."
fi

# 2. Fetch latest StarMeet release from GitHub (git clone or tarball fallback)
SRC_DIR="${TMP_DIR}/repo"
info "Downloading latest StarMeet files from GitHub (${REPO_SLUG}@${BRANCH})..."
if command -v git >/dev/null 2>&1 && git clone --depth 1 --branch "${BRANCH}" "${REPO_GIT_URL}" "${SRC_DIR}" >/dev/null 2>&1; then
  COMMIT_SHA="$(git -C "${SRC_DIR}" rev-parse --short HEAD 2>/dev/null || echo 'latest')"
  ok "Fetched latest GitHub commit (${COMMIT_SHA}) via git."
else
  info "Using GitHub tarball download fallback..."
  mkdir -p "${TMP_DIR}/tar"
  curl -fsSL --retry 2 --connect-timeout 15 "${REPO_TAR_URL}" | tar -xz -C "${TMP_DIR}/tar"
  SRC_DIR="$(find "${TMP_DIR}/tar" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  [[ -n "${SRC_DIR}" && -d "${SRC_DIR}" ]] || err "Failed to extract GitHub archive from ${REPO_TAR_URL}."
  COMMIT_SHA="tarball-${BRANCH}"
  ok "Fetched latest GitHub release via tarball."
fi

# 3. Dynamically sync ALL repo scripts, portal files, compose templates & newly added assets
#    Strictly preserves user .env, data/starmeet.db, data/avatars, backups/, config/, and branding/assets/
info "Syncing all StarMeet CLI, scripts, portal files, and new release additions..."
mkdir -p "${INSTALL_DIR}/bin" "${INSTALL_DIR}/scripts" "${INSTALL_DIR}/branding/assets" "${INSTALL_DIR}/nginx" "${INSTALL_DIR}/assets" "${INSTALL_DIR}/portal/public" "${INSTALL_DIR}/data/avatars"

copy_if_exists() {
  local rel="$1"
  local mode="${2:-}"
  if [[ -f "${SRC_DIR}/${rel}" ]]; then
    mkdir -p "$(dirname "${INSTALL_DIR}/${rel}")"
    cp "${SRC_DIR}/${rel}" "${INSTALL_DIR}/${rel}"
    if [[ -n "${mode}" ]]; then
      chmod "${mode}" "${INSTALL_DIR}/${rel}"
    fi
  fi
}

sync_dir_files() {
  local rel_dir="$1"
  local exec_mode="${2:-}"
  if [[ -d "${SRC_DIR}/${rel_dir}" ]]; then
    mkdir -p "${INSTALL_DIR}/${rel_dir}"
    cp -a "${SRC_DIR}/${rel_dir}/." "${INSTALL_DIR}/${rel_dir}/"
    if [[ -n "${exec_mode}" ]]; then
      find "${INSTALL_DIR}/${rel_dir}" -type f -exec chmod "${exec_mode}" {} +
    fi
  fi
}

# Sync full managed directories automatically (adds any new files in future releases)
sync_dir_files "bin" 0755
sync_dir_files "scripts" 0755
sync_dir_files "portal"
sync_dir_files "nginx"
sync_dir_files "assets"

# Sync root-level updaters, installer, compose & docs
copy_if_exists "update.sh" 0755
copy_if_exists "upgrade.sh" 0755
copy_if_exists "install.sh" 0755
copy_if_exists "uninstall.sh" 0755
copy_if_exists "docker-compose.yml"
copy_if_exists "README.md"
copy_if_exists "LICENSE"
copy_if_exists ".env.example"
copy_if_exists "starmeet.env.example"

# Register global CLI & quick-updater symlinks
ln -sf "${INSTALL_DIR}/bin/starmeet" /usr/local/bin/starmeet
ln -sf "${INSTALL_DIR}/update.sh" /usr/local/bin/starmeet-update
chmod +x "${INSTALL_DIR}/bin/starmeet" /usr/local/bin/starmeet "${INSTALL_DIR}/update.sh" /usr/local/bin/starmeet-update

# Restore preserved .env, local SQLite DB, and custom logo assets explicitly
if [[ -f "${TMP_DIR}/env.backup" ]]; then
  cp "${TMP_DIR}/env.backup" "${INSTALL_DIR}/.env"
fi
if [[ -d "${TMP_DIR}/assets_backup" ]]; then
  cp -a "${TMP_DIR}/assets_backup/." "${INSTALL_DIR}/branding/assets/" 2>/dev/null || true
fi
if [[ -d "${TMP_DIR}/db_backup" ]]; then
  cp -a "${TMP_DIR}/db_backup/." "${INSTALL_DIR}/data/" 2>/dev/null || true
fi
if [[ -d "${TMP_DIR}/avatars_backup" ]]; then
  mkdir -p "${INSTALL_DIR}/data/avatars"
  cp -a "${TMP_DIR}/avatars_backup/." "${INSTALL_DIR}/data/avatars/" 2>/dev/null || true
fi

# Keep local .git remote tracking fresh if installed via git clone
if [[ -d "${INSTALL_DIR}/.git" ]] && command -v git >/dev/null 2>&1; then
  git -C "${INSTALL_DIR}" fetch origin "${BRANCH}" >/dev/null 2>&1 || true
fi

# 4. Migrate missing .env keys from older versions without overwriting user settings
ENV_FILE="${INSTALL_DIR}/.env"
if [[ -f "${ENV_FILE}" ]]; then
  ensure_env_key() {
    local key="$1"
    local val="$2"
    if ! grep -q "^${key}=" "${ENV_FILE}"; then
      printf '%s=%s\n' "${key}" "${val}" >> "${ENV_FILE}"
      info "Added new config key ${key} for upgraded version."
    fi
  }

  # Detect real server IPv4 so JVB media & IP-first Portal never disconnect due to a hostname mismatch
  DETECTED_SERVER_IP="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo '127.0.0.1')"
  [[ -z "${DETECTED_SERVER_IP}" ]] && DETECTED_SERVER_IP="127.0.0.1"

  ensure_env_key "STARMEET_APP_NAME" "\"StarMeet\""
  ensure_env_key "STARMEET_SUBTITLE" "\"پلتفرم امن و اختصاصی جلسات ویدیویی با کیفیت بالا\""
  ensure_env_key "STARMEET_PRIMARY_COLOR" "\"#2563EB\""
  ensure_env_key "STARMEET_THEME_MODE" "\"dark\""
  ensure_env_key "STARMEET_DEFAULT_LANG" "\"fa\""
  ensure_env_key "STARMEET_LOGO_SOURCE" "\"https://raw.githubusercontent.com/arimakomi/starmeet/main/assets/default-logo.svg\""
  ensure_env_key "STARMEET_SSL_MODE" "\"self-signed\""
  ensure_env_key "STARMEET_REDIRECT_DOMAIN" ""
  ensure_env_key "PORTAL_PROXY_PATH" "\"/\""
  ensure_env_key "HTTPS_PROXY_PATH" "\"/meet\""
  ensure_env_key "HTTP_PROXY_PATH" "\"/http\""
  ensure_env_key "JVB_PROXY_PATH" "\"/colibri-ws\""
  ensure_env_key "SERVER_IP" "${DETECTED_SERVER_IP}"
  ensure_env_key "ENABLE_LOBBY" "1"
  ensure_env_key "ENABLE_GUESTS" "1"
  ensure_env_key "ENABLE_XMPP_WEBSOCKET" "1"
  ensure_env_key "ENABLE_COLIBRI_WEBSOCKET" "1"
  ensure_env_key "PORTAL_PORT" "3080"
  ensure_env_key "STARMEET_DB_PATH" "/data/starmeet.db"

  # Auto-fix legacy broken Jitsi guest/websocket flags if ENABLE_GUESTS=0 caused room disconnects
  if grep -q '^ENABLE_GUESTS=0' "${ENV_FILE}"; then
    sed -i 's/^ENABLE_GUESTS=0/ENABLE_GUESTS=1/' "${ENV_FILE}"
    info "Fixed ENABLE_GUESTS=1 to prevent guest room disconnections."
  fi

  # Auto-import any future non-secret keys added to starmeet.env.example / .env.example
  ENV_TEMPLATE=""
  if [[ -f "${INSTALL_DIR}/starmeet.env.example" ]]; then
    ENV_TEMPLATE="${INSTALL_DIR}/starmeet.env.example"
  elif [[ -f "${INSTALL_DIR}/.env.example" ]]; then
    ENV_TEMPLATE="${INSTALL_DIR}/.env.example"
  fi
  if [[ -n "${ENV_TEMPLATE}" ]]; then
    while IFS='=' read -r k v; do
      [[ -z "${k}" || "${k}" =~ ^# ]] && continue
      [[ "${v}" == *"CHANGE_ME"* ]] && continue
      if [[ "${k}" =~ ^[A-Z0-9_]+$ ]] && ! grep -q "^${k}=" "${ENV_FILE}"; then
        printf '%s=%s\n' "${k}" "${v}" >> "${ENV_FILE}"
        info "Auto-migrated new release key ${k}."
      fi
    done < "${ENV_TEMPLATE}"
  fi

  # shellcheck disable=SC1090
  source "${ENV_FILE}"

  # Ensure SERVER_IP is a valid IPv4 for JVB ICE advertisement
  if [[ ! "${SERVER_IP:-}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    sed -i "s/^SERVER_IP=.*/SERVER_IP=${DETECTED_SERVER_IP}/" "${ENV_FILE}"
    SERVER_IP="${DETECTED_SERVER_IP}"
    info "Set SERVER_IP=${SERVER_IP} for reliable JVB WebRTC connections."
  fi

  # 4b. Open Portal Port in UFW if firewall is active (for upgrades from older versions)
  if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi "Status: active"; then
    ufw allow "${PORTAL_PORT:-3080}/tcp" >/dev/null 2>&1 || true
  fi

  # 4c. Initialize / preserve local SQLite database storage
  if [[ -x "${INSTALL_DIR}/scripts/init-db.sh" ]]; then
    info "Initializing / verifying local SQLite database at ${INSTALL_DIR}/data/starmeet.db..."
    STARMEET_DIR="${INSTALL_DIR}" bash "${INSTALL_DIR}/scripts/init-db.sh" init
  fi

  # 5. Ensure favicon & watermark exist (for upgrades from older versions)
  if [[ ! -f "${INSTALL_DIR}/branding/assets/favicon.ico" || ! -f "${INSTALL_DIR}/branding/assets/watermark.png" ]]; then
    info "Generating missing logo/favicon variants for upgraded branding..."
    bash "${INSTALL_DIR}/scripts/resize-logo.sh" \
      "${STARMEET_LOGO_SOURCE:-${INSTALL_DIR}/assets/default-logo.svg}" \
      "${INSTALL_DIR}/branding/assets" \
      "${STARMEET_PRIMARY_COLOR:-#2563EB}" \
      "${STARMEET_APP_NAME:-StarMeet}" || warn "Auto logo generation skipped; keeping existing assets."
  fi

  # 6. Rebuild all branding files (title.html, head.html, admin.html, custom.css, custom-interface_config.js)
  info "Rebuilding branding files (favicon, title, welcome page & /admin/ panel)..."
  STARMEET_DIR="${INSTALL_DIR}" bash "${INSTALL_DIR}/bin/starmeet" rebuild-branding
fi

# 7. Pull latest Jitsi Meet Docker images & build/recreate local SQLite Portal + Jitsi containers cleanly
if [[ "${SKIP_DOCKER}" != "1" ]]; then
  if command -v docker >/dev/null 2>&1; then
    info "Pulling latest Jitsi Meet Docker images..."
    docker compose --project-directory "${INSTALL_DIR}" -f "${INSTALL_DIR}/docker-compose.yml" pull --ignore-buildable || docker compose --project-directory "${INSTALL_DIR}" -f "${INSTALL_DIR}/docker-compose.yml" pull || true
    info "Building local SQLite Portal & recreating containers..."
    docker compose --project-directory "${INSTALL_DIR}" -f "${INSTALL_DIR}/docker-compose.yml" up -d --build --remove-orphans
    docker compose --project-directory "${INSTALL_DIR}" -f "${INSTALL_DIR}/docker-compose.yml" up -d --force-recreate --no-deps web portal
    ok "StarMeet Portal (SQLite) & Jitsi Meet containers updated and running."
  else
    warn "Docker not found; skipped container image pull."
  fi
else
  info "Skipped Docker image pull (--skip-docker)."
fi

printf "\n${C_GREEN}${C_BOLD}================================================================${C_RESET}\n"
printf "${C_GREEN}${C_BOLD}  StarMeet Updated Successfully! (${COMMIT_SHA})${C_RESET}\n"
printf "${C_GREEN}================================================================${C_RESET}\n"
if [[ -n "${PUBLIC_URL:-}" ]]; then
  printf "  Meet URL:      ${C_BOLD}%s${C_RESET}\n" "${PUBLIC_URL}"
  printf "  Portal Panel:  ${C_BOLD}http://%s:%s${C_RESET}  (Neo-Brutalism Auth & Panel)\n" "${DOCKER_HOST_ADDRESS:-localhost}" "${PORTAL_PORT:-3080}"
  printf "  Admin Panel:   ${C_BOLD}%s${C_RESET}\n" "${PUBLIC_URL%/}/admin/"
  printf "  Local DB:      ${INSTALL_DIR}/data/starmeet.db (SQLite)\n"
fi
printf "  Quick Update:  run ${C_BOLD}starmeet update${C_RESET} or ${C_BOLD}starmeet-update${C_RESET}\n"
printf "  Control Menu:  run ${C_BOLD}starmeet${C_RESET} in terminal\n"
printf "${C_GREEN}================================================================${C_RESET}\n\n"
