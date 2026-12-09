#!/usr/bin/env bash
# ==============================================================================
# StarMeet — Custom Jitsi Meet Automated Installer
# Repository: https://github.com/arimakomi/starmeet
# ==============================================================================
set -euo pipefail

REPO_URL="https://github.com/arimakomi/starmeet.git"
INSTALL_DIR="/opt/starmeet"
BIN_PATH="/usr/local/bin/starmeet"

# Default presets from repository configuration
DEFAULT_APP_NAME='StarMeet'
DEFAULT_SUBTITLE='پلتفرم امن و اختصاصی جلسات ویدیویی با کیفیت بالا'
DEFAULT_LOGO_URL='https://raw.githubusercontent.com/arimakomi/starmeet/main/assets/default-logo.svg'
DEFAULT_PRIMARY_COLOR='#2563EB'
DEFAULT_THEME_MODE='dark'
DEFAULT_LANG='fa'
DEFAULT_DOMAIN='meet.example.com'
DEFAULT_HTTP_PORT='8080'
DEFAULT_HTTPS_PORT='8443'
DEFAULT_JVB_PORT='10000'
DEFAULT_PORTAL_PORT='3080'
DEFAULT_SSL_MODE='self-signed'
DEFAULT_ADMIN_EMAIL='admin@example.com'
DEFAULT_TZ='Asia/Tehran'
DEFAULT_AUTH='y'
DEFAULT_LOBBY='y'
DEFAULT_RECORDING='n'
DEFAULT_UFW='y'
DEFAULT_BACKUP='y'

# Colors
C_RESET='\033[0m'
C_BOLD='\033[1m'
C_BLUE='\033[0;34m'
C_GREEN='\033[0;32m'
C_AMBER='\033[0;33m'
C_RED='\033[0;31m'

info()  { printf "${C_BLUE}[StarMeet]${C_RESET} %s\n" "$1"; }
ok()    { printf "${C_GREEN}[OK]${C_RESET} %s\n" "$1"; }
warn()  { printf "${C_AMBER}[WARN]${C_RESET} %s\n" "$1"; }
fail()  { printf "${C_RED}[ERROR]${C_RESET} %s\n" "$1" >&2; exit 1; }

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    fail "Please run as root or with sudo: sudo bash install.sh"
  fi
}

install_dependencies() {
  info "Checking system packages (curl, git, openssl, imagemagick, docker)..."
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq
    apt-get install -y -qq curl git openssl imagemagick ca-certificates gnupg lsb-release ufw >/dev/null
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y -q curl git openssl ImageMagick ca-certificates >/dev/null
  elif command -v yum >/dev/null 2>&1; then
    yum install -y -q curl git openssl ImageMagick ca-certificates >/dev/null
  fi

  if ! command -v docker >/dev/null 2>&1; then
    info "Docker not found. Installing official Docker Engine..."
    curl -fsSL https://get.docker.com | sh
    systemctl enable --now docker
  fi

  if ! docker compose version >/dev/null 2>&1; then
    fail "Docker Compose v2 plugin is required (docker compose version failed)."
  fi
  ok "System dependencies and Docker Compose v2 are ready."
}

sync_repository() {
  if [[ -f "./docker-compose.yml" && -f "./bin/starmeet" ]]; then
    info "Installing from local repository directory into ${INSTALL_DIR}..."
    mkdir -p "${INSTALL_DIR}"
    cp -a . "${INSTALL_DIR}/"
  else
    if [[ -d "${INSTALL_DIR}/.git" ]]; then
      info "Updating existing StarMeet repository in ${INSTALL_DIR}..."
      git -C "${INSTALL_DIR}" pull --ff-only
    else
      info "Cloning https://github.com/arimakomi/starmeet into ${INSTALL_DIR}..."
      git clone --depth 1 "${REPO_URL}" "${INSTALL_DIR}"
    fi
  fi
  chmod +x "${INSTALL_DIR}/install.sh" "${INSTALL_DIR}/uninstall.sh" "${INSTALL_DIR}/bin/starmeet" "${INSTALL_DIR}/scripts/"*.sh
}

prompt_value() {
  local label="$1"
  local default_val="$2"
  local var_name="$3"
  local input=""
  printf "${C_BOLD}%s${C_RESET} [%s]: " "${label}" "${default_val}"
  if [[ -r /dev/tty ]]; then
    read -r input </dev/tty || true
  else
    read -r input || true
  fi
  if [[ -z "${input}" ]]; then
    printf -v "${var_name}" '%s' "${default_val}"
  else
    printf -v "${var_name}" '%s' "${input}"
  fi
}

validate_hex() {
  [[ "$1" =~ ^#?[0-9a-fA-F]{6}$ ]]
}

validate_port() {
  [[ "$1" =~ ^[0-9]+$ ]] && (( "$1" >= 1 && "$1" <= 65535 ))
}

collect_configuration() {
  printf "\n${C_BOLD}====================================================${C_RESET}\n"
  printf "${C_BOLD}  StarMeet — Interactive Jitsi Meet Custom Setup${C_RESET}\n"
  printf "  Repo: https://github.com/arimakomi/starmeet\n"
  printf "${C_BOLD}====================================================${C_RESET}\n\n"

  prompt_value "1) Meet / Brand Name (اسم میت)" "${DEFAULT_APP_NAME}" APP_NAME
  prompt_value "2) Welcome Subtitle (توضیح صفحه ورود)" "${DEFAULT_SUBTITLE}" WELCOME_SUBTITLE
  prompt_value "3) Logo URL or local file path (آدرس یا مسیر لوگو)" "${DEFAULT_LOGO_URL}" LOGO_SOURCE

  printf "\nPrimary Color Presets:\n"
  printf "  1) #2563EB (Cobalt Blue)   2) #059669 (Emerald)   3) #0284C7 (Sky)\n"
  printf "  4) #E11D48 (Rose)          5) #D97706 (Amber)     6) #4F46E5 (Indigo)\n"
  while true; do
    prompt_value "4) Primary Color Hex or preset 1-6 (رنگ اصلی)" "${DEFAULT_PRIMARY_COLOR}" COLOR_CHOICE
    case "${COLOR_CHOICE}" in
      1) PRIMARY_COLOR="#2563EB"; break ;;
      2) PRIMARY_COLOR="#059669"; break ;;
      3) PRIMARY_COLOR="#0284C7"; break ;;
      4) PRIMARY_COLOR="#E11D48"; break ;;
      5) PRIMARY_COLOR="#D97706"; break ;;
      6) PRIMARY_COLOR="#4F46E5"; break ;;
      *)
        if validate_hex "${COLOR_CHOICE}"; then
          PRIMARY_COLOR="#${COLOR_CHOICE#\#}"
          break
        fi
        warn "Invalid hex color. Please enter #RRGGBB or choose 1-6."
        ;;
    esac
  done

  detect_server_ip() {
    local ip=""
    ip="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || curl -fsS --max-time 4 https://ifconfig.me/ip 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
    ip="$(printf '%s' "${ip}" | tr -d '[:space:]')"
    if [[ ! "${ip}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      ip="127.0.0.1"
    fi
    printf '%s' "${ip}"
  }

  normalize_proxy_path() {
    local raw="${1:-}"
    local fallback="${2:-/}"
    raw="$(printf '%s' "${raw}" | tr -d '[:space:]')"
    if [[ -z "${raw}" ]]; then
      printf '%s' "${fallback}"
      return
    fi
    if [[ "${raw,,}" == "none" || "${raw}" == "-" ]]; then
      printf ''
      return
    fi
    if [[ "${raw}" == "/" ]]; then
      printf '/'
      return
    fi
    raw="/${raw#/}"
    raw="${raw%/}"
    printf '%s' "${raw:-/}"
  }

  DETECTED_IP="$(detect_server_ip)"
  info "Auto-detected Server Public IP: ${DETECTED_IP}"

  prompt_value "5) Theme Mode [dark/light]" "${DEFAULT_THEME_MODE}" THEME_MODE
  prompt_value "6) Default UI Language [fa/en]" "${DEFAULT_LANG}" DEFAULT_LANG_VAL
  prompt_value "7) Server Public IP (آی‌پی سرور — تشخیص خودکار؛ برای تایید Enter بزنید)" "${DETECTED_IP}" SERVER_IP

  prompt_value "8) Do you want to reverse-proxy StarMeet behind a domain? [y/n] (می‌خواهید روی دامنه پروکسی کنید؟ y=بله / n=خیر، فقط آی‌پی)" "n" USE_PROXY_YN
  REDIRECT_DOMAIN=""
  PORTAL_PROXY_PATH="/"
  HTTPS_PROXY_PATH="/meet"
  HTTP_PROXY_PATH="/http"
  JVB_PROXY_PATH="/colibri-ws"

  if [[ "${USE_PROXY_YN,,}" == "y" || "${USE_PROXY_YN,,}" == "yes" ]]; then
    while true; do
      prompt_value "9) Proxied Domain (دامنه‌ای که به این سرور پروکسی شده، مثلاً meet.starly.me)" "" REDIRECT_DOMAIN
      REDIRECT_DOMAIN="${REDIRECT_DOMAIN#https://}"
      REDIRECT_DOMAIN="${REDIRECT_DOMAIN#http://}"
      REDIRECT_DOMAIN="${REDIRECT_DOMAIN%%/}"
      [[ -n "${REDIRECT_DOMAIN}" ]] && break
      warn "Proxied domain cannot be empty when proxy mode is enabled."
    done
    SSL_MODE="reverse-proxy"

    printf "\n${C_BOLD}  [ Per-Port Proxy Paths on https://${REDIRECT_DOMAIN} ]${C_RESET}\n"
    printf "  Assign a distinct URL path for each port on your single domain (or type 'none' to skip HTTP):\n"
    prompt_value "  9a) Portal Panel Proxy Path (مسیر پنل و صفحه اصلی، مثلاً / یا /portal)" "/" PORTAL_PROXY_PATH
    PORTAL_PROXY_PATH="$(normalize_proxy_path "${PORTAL_PROXY_PATH}" "/")"

    local default_https_path="/meet"
    [[ "${PORTAL_PROXY_PATH}" != "/" ]] && default_https_path="/"
    while true; do
      prompt_value "  9b) Meet HTTPS Proxy Path (مسیر اتاق‌های جلسه، مثلاً /meet)" "${default_https_path}" HTTPS_PROXY_PATH
      HTTPS_PROXY_PATH="$(normalize_proxy_path "${HTTPS_PROXY_PATH}" "${default_https_path}")"
      if [[ -n "${HTTPS_PROXY_PATH}" && "${HTTPS_PROXY_PATH}" != "${PORTAL_PROXY_PATH}" ]]; then
        break
      fi
      warn "Meet HTTPS path cannot be empty or identical to Portal path ('${PORTAL_PROXY_PATH}') on the same domain."
    done

    prompt_value "  9c) HTTP Port Proxy Path (مسیر پورت HTTP یا none برای غیرفعال)" "/http" HTTP_PROXY_PATH
    HTTP_PROXY_PATH="$(normalize_proxy_path "${HTTP_PROXY_PATH}" "/http")"

    prompt_value "  9d) JVB Media WebSocket Proxy Path (مسیر وب‌سوکت مدیا؛ UDP مستقیم روی IP است)" "/colibri-ws" JVB_PROXY_PATH
    JVB_PROXY_PATH="$(normalize_proxy_path "${JVB_PROXY_PATH}" "/colibri-ws")"
  else
    SSL_MODE="self-signed"
  fi

  while true; do
    prompt_value "10) Custom HTTP Port (پورت HTTP)" "${DEFAULT_HTTP_PORT}" HTTP_PORT
    validate_port "${HTTP_PORT}" && break
    warn "Invalid port number (1-65535)."
  done

  while true; do
    prompt_value "11) Custom HTTPS Port (پورت HTTPS)" "${DEFAULT_HTTPS_PORT}" HTTPS_PORT
    if validate_port "${HTTPS_PORT}" && [[ "${HTTPS_PORT}" != "${HTTP_PORT}" ]]; then
      break
    fi
    warn "Invalid HTTPS port or same as HTTP port."
  done

  while true; do
    prompt_value "12) JVB Media UDP Port (پورت مدیا UDP)" "${DEFAULT_JVB_PORT}" JVB_PORT
    validate_port "${JVB_PORT}" && break
    warn "Invalid UDP port."
  done

  while true; do
    prompt_value "13) Portal Panel Port (پورت پنل و صفحه اصلی)" "${DEFAULT_PORTAL_PORT}" PORTAL_PORT
    if validate_port "${PORTAL_PORT}" && [[ "${PORTAL_PORT}" != "${HTTP_PORT}" && "${PORTAL_PORT}" != "${HTTPS_PORT}" ]]; then
      break
    fi
    warn "Invalid Portal port or duplicates HTTP/HTTPS port."
  done

  prompt_value "14) Require separate Prosody host login inside Jitsi? [y/n] (recommended: n when using StarMeet Portal)" "n" ENABLE_AUTH_YN
  prompt_value "15) Enable Waiting Room Lobby? [y/n]" "${DEFAULT_LOBBY}" ENABLE_LOBBY_YN
  if [[ -n "${REDIRECT_DOMAIN}" ]]; then
    prompt_value "16) SSL Mode for Proxied Domain [reverse-proxy/letsencrypt/self-signed]" "reverse-proxy" SSL_MODE
  fi
  if [[ "${SSL_MODE}" == "letsencrypt" && -n "${REDIRECT_DOMAIN}" ]]; then
    prompt_value "17) Admin Email for Let's Encrypt" "${DEFAULT_ADMIN_EMAIL}" ADMIN_EMAIL
  else
    ADMIN_EMAIL="${DEFAULT_ADMIN_EMAIL}"
  fi
  prompt_value "18) Configure UFW Firewall automatically for ALL ports? [y/n]" "${DEFAULT_UFW}" ENABLE_UFW_YN
  prompt_value "19) Enable daily scheduled backup? [y/n]" "${DEFAULT_BACKUP}" ENABLE_BACKUP_YN
}

generate_secrets_and_env() {
  info "Generating cryptographic secrets and writing ${INSTALL_DIR}/.env..."
  local jicofo_auth_pass jvb_auth_pass jigasi_pass jibri_pass
  jicofo_auth_pass="$(openssl rand -hex 16)"
  jvb_auth_pass="$(openssl rand -hex 16)"
  jigasi_pass="$(openssl rand -hex 16)"
  jibri_pass="$(openssl rand -hex 16)"

  local enable_auth="0"
  local enable_guests="1"
  if [[ "${ENABLE_AUTH_YN,,}" == "y" ]]; then
    enable_auth="1"
    enable_guests="1"
  fi

  local enable_lobby="0"
  [[ "${ENABLE_LOBBY_YN,,}" == "y" ]] && enable_lobby="1"

  local enable_le="0"
  [[ "${SSL_MODE}" == "letsencrypt" && -n "${REDIRECT_DOMAIN}" ]] && enable_le="1"

  # Run all services on SERVER_IP; if proxied behind REDIRECT_DOMAIN, expose clean HTTPS domain + path URL
  local https_path_suffix=""
  if [[ -n "${HTTPS_PROXY_PATH:-}" && "${HTTPS_PROXY_PATH}" != "/" ]]; then
    https_path_suffix="${HTTPS_PROXY_PATH}"
  fi
  local public_url="https://${SERVER_IP}:${HTTPS_PORT}"
  if [[ -n "${REDIRECT_DOMAIN}" ]]; then
    if [[ "${SSL_MODE}" == "reverse-proxy" || "${HTTPS_PORT}" == "443" ]]; then
      public_url="https://${REDIRECT_DOMAIN}${https_path_suffix}"
    else
      public_url="https://${REDIRECT_DOMAIN}:${HTTPS_PORT}${https_path_suffix}"
    fi
  elif [[ "${HTTPS_PORT}" == "443" ]]; then
    public_url="https://${SERVER_IP}"
  fi

  mkdir -p "${INSTALL_DIR}/config"/{web,transcripts,prosody/config,prosody/prosody-plugins-custom,jicofo,jvb,jibri}
  mkdir -p "${INSTALL_DIR}/branding/assets" "${INSTALL_DIR}/backups" "${INSTALL_DIR}/nginx"

  cat > "${INSTALL_DIR}/.env" <<EOF
# Generated by StarMeet Installer (https://github.com/arimakomi/starmeet)
CONFIG=${INSTALL_DIR}/config
STARMEET_APP_NAME="${APP_NAME}"
STARMEET_SUBTITLE="${WELCOME_SUBTITLE}"
STARMEET_PRIMARY_COLOR="${PRIMARY_COLOR}"
STARMEET_THEME_MODE="${THEME_MODE}"
STARMEET_DEFAULT_LANG="${DEFAULT_LANG_VAL}"
STARMEET_LOGO_SOURCE="${LOGO_SOURCE}"
STARMEET_SSL_MODE="${SSL_MODE}"
STARMEET_REDIRECT_DOMAIN="${REDIRECT_DOMAIN}"

# Per-port reverse proxy paths on a single domain
PORTAL_PROXY_PATH="${PORTAL_PROXY_PATH:-/}"
HTTPS_PROXY_PATH="${HTTPS_PROXY_PATH:-/meet}"
HTTP_PROXY_PATH="${HTTP_PROXY_PATH:-/http}"
JVB_PROXY_PATH="${JVB_PROXY_PATH:-/colibri-ws}"

SERVER_IP=${SERVER_IP}
HTTP_PORT=${HTTP_PORT}
HTTPS_PORT=${HTTPS_PORT}
JVB_PORT=${JVB_PORT}
PORTAL_PORT=${PORTAL_PORT:-${DEFAULT_PORTAL_PORT}}
STARMEET_DB_PATH=/data/starmeet.db
TZ=${DEFAULT_TZ}
PUBLIC_URL=${public_url}
DOCKER_HOST_ADDRESS=${SERVER_IP}

ENABLE_AUTH=${enable_auth}
ENABLE_GUESTS=${enable_guests}
ENABLE_XMPP_WEBSOCKET=1
ENABLE_COLIBRI_WEBSOCKET=1
AUTH_TYPE=internal
ENABLE_LOBBY=${enable_lobby}
ENABLE_LETSENCRYPT=${enable_le}
LETSENCRYPT_DOMAIN=${REDIRECT_DOMAIN:-${SERVER_IP}}
LETSENCRYPT_EMAIL=${ADMIN_EMAIL}
ENABLE_HTTP_REDIRECT=1

JICOFO_AUTH_PASSWORD=${jicofo_auth_pass}
JVB_AUTH_PASSWORD=${jvb_auth_pass}
JIGASI_XMPP_PASSWORD=${jigasi_pass}
JIBRI_RECORDER_PASSWORD=${jibri_pass}
JIBRI_XMPP_PASSWORD=${jibri_pass}
EOF

  chmod 600 "${INSTALL_DIR}/.env"
  ok "Environment configuration saved to ${INSTALL_DIR}/.env"
}

apply_branding_and_logo() {
  info "Processing logo and auto-resizing all Jitsi Meet asset dimensions..."
  bash "${INSTALL_DIR}/scripts/resize-logo.sh" \
    "${LOGO_SOURCE}" \
    "${INSTALL_DIR}/branding/assets" \
    "${PRIMARY_COLOR}" \
    "${APP_NAME}"

  local https_path_suffix=""
  if [[ -n "${HTTPS_PROXY_PATH:-}" && "${HTTPS_PROXY_PATH}" != "/" ]]; then
    https_path_suffix="${HTTPS_PROXY_PATH}"
  fi
  local public_url="https://${SERVER_IP}:${HTTPS_PORT}"
  if [[ -n "${REDIRECT_DOMAIN}" ]]; then
    if [[ "${SSL_MODE}" == "reverse-proxy" || "${HTTPS_PORT}" == "443" ]]; then
      public_url="https://${REDIRECT_DOMAIN}${https_path_suffix}"
    else
      public_url="https://${REDIRECT_DOMAIN}:${HTTPS_PORT}${https_path_suffix}"
    fi
  elif [[ "${HTTPS_PORT}" == "443" ]]; then
    public_url="https://${SERVER_IP}"
  fi

  local bg_color="#0F172A"
  local card_color="#111827"
  local text_color="#F8FAFC"
  if [[ "${THEME_MODE}" == "light" ]]; then
    bg_color="#F8FAFC"
    card_color="#FFFFFF"
    text_color="#0F172A"
  fi

  local safe_app_js="${APP_NAME//\'/\\\'}"
  local safe_sub_js="${WELCOME_SUBTITLE//\'/\\\'}"
  local lobby_bool="false"
  [[ "${ENABLE_LOBBY_YN,,}" == "y" ]] && lobby_bool="true"

  info "Writing custom Jitsi Meet branding files for '${APP_NAME}' (${PRIMARY_COLOR})..."
  cat > "${INSTALL_DIR}/branding/custom-interface_config.js" <<EOF
interfaceConfig.APP_NAME = '${safe_app_js}';
interfaceConfig.NATIVE_APP_NAME = '${safe_app_js}';
interfaceConfig.PROVIDER_NAME = '${safe_app_js}';
interfaceConfig.DEFAULT_BACKGROUND = '${bg_color}';
interfaceConfig.DEFAULT_WELCOME_PAGE_LOGO_URL = 'images/watermark.png';
interfaceConfig.DEFAULT_LOGO_URL = 'images/watermark.png';
interfaceConfig.JITSI_WATERMARK_LINK = '${public_url}';
interfaceConfig.BRAND_WATERMARK_LINK = '${public_url}';
interfaceConfig.SHOW_JITSI_WATERMARK = false;
interfaceConfig.SHOW_WATERMARK_FOR_GUESTS = true;
interfaceConfig.SHOW_BRAND_WATERMARK = true;
interfaceConfig.SHOW_POWERED_BY = false;
interfaceConfig.SHOW_PROMOTIONAL_CLOSE_PAGE = false;
interfaceConfig.MOBILE_APP_PROMO = false;
EOF

  cat > "${INSTALL_DIR}/branding/custom-config.js" <<EOF
config.defaultLanguage = '${DEFAULT_LANG_VAL}';
if (!config.subject) {
  config.subject = '${safe_app_js}';
}
// Dynamically bind BOSH & XMPP WebSocket to active browser origin & optional subpath proxy
if (typeof window !== 'undefined' && window.location) {
  var _smOrigin = window.location.origin;
  var _smWsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  var _smProxyPath = '${https_path_suffix}';
  var _smBasePath = (_smProxyPath && (window.location.pathname === _smProxyPath || window.location.pathname.indexOf(_smProxyPath + '/') === 0)) ? _smProxyPath : '';
  config.bosh = _smOrigin + _smBasePath + '/http-bind';
  config.websocket = _smWsProto + '//' + window.location.host + _smBasePath + '/xmpp-websocket';
  config.websocketKeepAliveUrl = _smOrigin + _smBasePath + '/_unlock';
}
config.p2p = { enabled: true };
config.disableDeepLinking = true;
config.disableThirdPartyRequests = false;
config.gravatar = { disabled: true };
config.enableWelcomePage = false;
config.enableClosePage = false;
config.prejoinConfig = { enabled: true, hideDisplayName: false };
config.lobby = { autoKnock: ${lobby_bool}, enableChat: ${lobby_bool} };
config.hideConferenceTimer = false;
config.conferenceInfo = { alwaysVisible: ['recording'], autoHide: ['subject', 'conference-timer'] };
config.analytics = { disabled: true };
EOF

  cat > "${INSTALL_DIR}/branding/custom.css" <<EOF
@import url('https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&display=swap');
:root {
  --starmeet-primary: ${PRIMARY_COLOR};
}
EOF
  cat >> "${INSTALL_DIR}/branding/custom.css" <<'STARMEET_CUSTOM_CSS'
html, body, button, input, textarea, select, option {
  font-family: 'Vazirmatn', system-ui, -apple-system, sans-serif !important;
}
:root {
  --starmeet-yellow: #FFE600;
  --starmeet-mint: #A7F3D0;
  --starmeet-lilac: #DDD6FE;
  --starmeet-coral: #EF4444;
  --starmeet-ink: #111111;
  --starmeet-muted: #3F3F46;
  --starmeet-canvas: #FAF7F0;
  --starmeet-card: #FFFFFF;
}

/* ============================================================================
 * 1. Welcome, Pre-Join & Lobby Neo-Brutalism Surfaces (Single-Layer, Legible Ink)
 * ============================================================================ */
body.welcome-page,
.welcome,
.welcome .header,
.premeeting-screen,
[class*="lobbyScreen"],
[class*="lobby-screen"] {
  background-color: var(--starmeet-canvas) !important;
  background-image: radial-gradient(#11111118 1px, transparent 1px) !important;
  background-size: 20px 20px !important;
  color: var(--starmeet-ink) !important;
}

.welcome .header .header-text-title,
.welcome .header .header-text-subtitle,
.premeeting-screen .title,
.premeeting-screen h1,
.premeeting-screen h2,
.premeeting-screen h3,
.premeeting-screen p,
.premeeting-screen span,
.premeeting-screen label,
.welcome h1,
.welcome h2,
.welcome h3,
.welcome p,
.welcome span,
.welcome label,
[class*="lobby"] h1,
[class*="lobby"] h2,
[class*="lobby"] p,
[class*="lobby"] span,
[class*="lobby"] label {
  color: var(--starmeet-ink) !important;
}

.welcome .header .header-text-title,
.premeeting-screen .title {
  font-weight: 900 !important;
}

.welcome .header #enter_room,
.premeeting-screen .content,
.welcome .welcome-card,
[class*="lobby"] [class*="content"] {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 3px solid var(--starmeet-ink) !important;
  box-shadow: 6px 6px 0 0 var(--starmeet-ink) !important;
  border-radius: 14px !important;
}

.welcome input[type="text"],
.premeeting-screen input[type="text"],
.premeeting-screen input[type="password"],
.premeeting-screen input:not([type]),
.premeeting-screen select,
.premeeting-screen textarea,
[class*="lobby"] input[type="text"],
[class*="lobby"] input:not([type]) {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 8px !important;
  font-weight: 700 !important;
}

.welcome input::placeholder,
.premeeting-screen input::placeholder,
[role="dialog"] input::placeholder,
[role="dialog"] textarea::placeholder,
#sideToolbarContainer input::placeholder,
#sideToolbarContainer textarea::placeholder,
.participants_pane input::placeholder {
  color: #52525B !important;
  opacity: 1 !important;
}

/* ============================================================================
 * 2. Semantic Action Buttons (Primary & Secondary only — never breaks icon btns)
 * ============================================================================ */
.welcome .welcome-page-button,
.primary-button,
[data-testid="prejoin.joinMeeting"],
button[class*="primary"],
[class*="primaryButton"] {
  background-color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-ink) !important;
  color: var(--starmeet-ink) !important;
  font-weight: 900 !important;
  border-radius: 10px !important;
  box-shadow: 3px 3px 0 0 var(--starmeet-ink) !important;
  transition: transform 140ms ease, box-shadow 140ms ease, background-color 140ms ease !important;
}

.welcome .welcome-page-button *,
.primary-button *,
[data-testid="prejoin.joinMeeting"] *,
button[class*="primary"] * {
  color: var(--starmeet-ink) !important;
}

.welcome .welcome-page-button svg,
.primary-button svg,
[data-testid="prejoin.joinMeeting"] svg,
button[class*="primary"] svg {
  fill: var(--starmeet-ink) !important;
}

.welcome .welcome-page-button:hover,
.primary-button:hover,
[data-testid="prejoin.joinMeeting"]:hover,
button[class*="primary"]:hover {
  transform: translate(-1px, -1px) !important;
  box-shadow: 4px 4px 0 0 var(--starmeet-ink) !important;
}

button[class*="secondary"],
[class*="secondaryButton"] {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  font-weight: 800 !important;
}

button[class*="secondary"]:hover,
[class*="secondaryButton"]:hover {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
}

/* ============================================================================
 * 3. In-Meeting Floating Neo-Brutalism Toolbar (Strict Single-Layer Buttons!)
 * ============================================================================ */
.toolbox-content-items {
  background-color: var(--starmeet-canvas) !important;
  border: 3px solid var(--starmeet-ink) !important;
  box-shadow: 5px 5px 0 0 var(--starmeet-ink) !important;
  border-radius: 14px !important;
  padding: 8px 12px !important;
  gap: 6px !important;
}

/* CRITICAL: Jitsi wraps Raise-Hand, More-Actions & Hangup in
 * .toolbox-button-wth-dialog.context-menu — keep wrapper completely invisible! */
.toolbox-button-wth-dialog,
.toolbox-button-wth-dialog.context-menu,
.toolbox-content-items .context-menu,
.toolbox-content-items > div,
.toolbox-button {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

.toolbox-button .toolbox-icon {
  background-color: var(--starmeet-card) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
  color: var(--starmeet-ink) !important;
  box-shadow: none !important;
  transition: transform 120ms ease, background-color 120ms ease, box-shadow 120ms ease !important;
}

.toolbox-button .toolbox-icon:hover {
  background-color: var(--starmeet-yellow) !important;
  transform: translate(-1px, -1px) !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
}

.toolbox-button .toolbox-icon svg,
.toolbox-button .toolbox-icon svg path {
  fill: var(--starmeet-ink) !important;
  color: var(--starmeet-ink) !important;
}

.toolbox-button[aria-pressed="true"] .toolbox-icon,
.toolbox-icon.toggled,
[class*="toggled"] .toolbox-icon {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
}

.settings-button-small-icon,
[class*="smallIcon"] {
  background-color: var(--starmeet-card) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 6px !important;
  color: var(--starmeet-ink) !important;
  box-shadow: none !important;
}

.settings-button-small-icon:hover,
[class*="smallIcon"]:hover {
  background-color: var(--starmeet-yellow) !important;
}

.settings-button-small-icon svg,
[class*="smallIcon"] svg {
  fill: var(--starmeet-ink) !important;
}

/* ============================================================================
 * 4. Popup Menus: More Actions, Device Selectors, Hangup Menu & Reactions
 *    (Strict Single-Layer — NEVER matches .toolbox-button-wth-dialog!)
 * ============================================================================ */
[role="menu"],
[role="listbox"],
[id*="overflow-context-menu"],
[id*="context-menu"],
[class*="contextMenu"]:not(.toolbox-button-wth-dialog):not([class*="Item"]):not([class*="Icon"]):not([class*="Group"]):not([class*="Hidden"]),
.reactions-menu-container,
[class*="reactionsMenu"]:not(.toolbox-button-wth-dialog):not([class*="Button"]):not([class*="button"]),
.atlaskit-portal [role="menu"],
.atlaskit-portal [role="listbox"] {
  background-color: var(--starmeet-canvas) !important;
  color: var(--starmeet-ink) !important;
  border: 3px solid var(--starmeet-ink) !important;
  border-radius: 14px !important;
  box-shadow: 6px 6px 0 0 var(--starmeet-ink) !important;
  padding: 8px !important;
}

/* Prevent double-bordering when a [role="menu"] sits inside a ContextMenu container */
[role="menu"] [role="menu"],
[role="menu"] [class*="contextMenu"],
[class*="contextMenu"] [role="menu"],
[class*="contextMenu"] [class*="contextMenu"]:not([class*="Item"]),
[class*="reactionsMenu"]:empty,
.reactions-menu-container:empty {
  border: none !important;
  box-shadow: none !important;
  background-color: transparent !important;
  padding: 0 !important;
}

[role="menu"] *,
[role="listbox"] *,
[id*="overflow-context-menu"] *,
[id*="context-menu"] *,
[class*="contextMenu"]:not(.toolbox-button-wth-dialog) *,
.reactions-menu-container * {
  color: var(--starmeet-ink) !important;
}

[role="menu"] svg,
[role="menu"] svg path,
[role="listbox"] svg,
[role="listbox"] svg path,
[id*="overflow-context-menu"] svg,
[id*="overflow-context-menu"] svg path,
[class*="contextMenu"]:not(.toolbox-button-wth-dialog) svg,
[class*="contextMenu"]:not(.toolbox-button-wth-dialog) svg path {
  fill: var(--starmeet-ink) !important;
  color: var(--starmeet-ink) !important;
}

[class*="contextMenuItemGroup"],
[class*="itemGroup"] {
  background-color: transparent !important;
  border-color: rgba(17, 17, 17, 0.2) !important;
  border-bottom-width: 2px !important;
  padding: 4px 0 !important;
  margin: 2px 0 !important;
}

[class*="contextMenuItemGroup"]:last-child,
[class*="itemGroup"]:last-child {
  border-bottom: none !important;
}

[role="menuitem"],
[role="option"],
[class*="contextMenuItem"],
[class*="context-menu-item"] {
  background-color: transparent !important;
  color: var(--starmeet-ink) !important;
  font-weight: 700 !important;
  border-radius: 9px !important;
  padding: 8px 12px !important;
  margin: 2px 0 !important;
  border: 2px solid transparent !important;
  box-shadow: none !important;
  transition: background-color 120ms ease, border-color 120ms ease !important;
}

[role="menuitem"]:hover,
[role="menuitem"]:focus-visible,
[role="option"]:hover,
[role="option"][aria-selected="true"],
[class*="contextMenuItem"]:hover,
[class*="context-menu-item"]:hover {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
  border-color: var(--starmeet-ink) !important;
}

/* ============================================================================
 * 5. Dialogs & Modals (Settings, Performance, Security, Shortcuts, Embed, Invite)
 *    In Jitsi BaseDialog, [role="dialog"] IS the centered modal card itself!
 *    Style it solid #FAF7F0 and flatten all dark #141414 inner wrappers cleanly.
 * ============================================================================ */
[role="dialog"],
[aria-modal="true"] {
  background-color: var(--starmeet-canvas) !important;
  color: var(--starmeet-ink) !important;
  border: 3px solid var(--starmeet-ink) !important;
  border-radius: 16px !important;
  box-shadow: 8px 8px 0 0 var(--starmeet-ink) !important;
  overflow: hidden !important;
}

/* Wipe out Jitsi's dark #141414 / #292929 / #040404 inner surfaces inside dialogs
 * using :where() (0 specificity) so our header/sidebar/input/button rules always win! */
:where(
  [role="dialog"] div:not([class*="avatar"]):not([class*="Avatar"]):not([class*="toggle"]):not([class*="Toggle"]):not([class*="switch"]):not([class*="Switch"]):not([class*="checkbox"]):not([class*="Checkbox"]):not([class*="meter"]):not([class*="Meter"]):not([class*="preview"]):not([class*="Preview"]):not([class*="track"]):not([class*="Track"]):not([class*="dot"]):not([class*="Dot"]):not([class*="tick"]):not([class*="Tick"]),
  [role="dialog"] section,
  [role="dialog"] form,
  [role="dialog"] aside,
  [role="dialog"] main
) {
  background-color: transparent !important;
  box-shadow: none !important;
}

/* Settings Dialog Sidebar (DialogWithTabs) */
[role="dialog"] [class$="-sidebar"],
[role="dialog"] [class*="-sidebar "],
[role="dialog"] [class*="sideBar"] {
  background-color: #F3EFE6 !important;
  color: var(--starmeet-ink) !important;
  border-inline-end: 2px solid var(--starmeet-ink) !important;
  padding-bottom: 12px !important;
}

/* Modal Header: yellow accent ONLY on single-column dialogs (with header title);
 * keep tabbed Settings right-column header transparent so no empty yellow box appears! */
[role="dialog"]:not(:has([class*="-sidebar"])):not(:has([class*="sideBar"])) [class$="-header"],
[role="dialog"]:not(:has([class*="-sidebar"])):not(:has([class*="sideBar"])) [class*="-header "],
[role="dialog"]:not(:has([class*="-sidebar"])):not(:has([class*="sideBar"])) [class*="modalHeader"],
[role="dialog"]:not(:has([class*="-sidebar"])):not(:has([class*="sideBar"])) [class*="dialogHeader"] {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
  border-bottom: 2px solid var(--starmeet-ink) !important;
}

[role="dialog"]:has([class*="-sidebar"]) [class$="-header"],
[role="dialog"]:has([class*="-sidebar"]) [class*="-header "],
[role="dialog"]:has([class*="sideBar"]) [class$="-header"],
[role="dialog"]:has([class*="sideBar"]) [class*="-header "] {
  background-color: transparent !important;
  border-bottom: none !important;
}

/* Modal Footer */
[role="dialog"] [class$="-footer"],
[role="dialog"] [class*="-footer "],
[role="dialog"] [class*="modalFooter"] {
  background-color: var(--starmeet-canvas) !important;
  color: var(--starmeet-ink) !important;
  border-top: 2px solid var(--starmeet-ink) !important;
}

[role="dialog"] h1,
[role="dialog"] h2,
[role="dialog"] h3,
[role="dialog"] h4,
[role="dialog"] p,
[role="dialog"] span,
[role="dialog"] label,
[role="dialog"] a,
[role="dialog"] li,
[role="dialog"] div {
  color: var(--starmeet-ink) !important;
}

[role="dialog"] svg,
[role="dialog"] svg path {
  fill: var(--starmeet-ink) !important;
  color: var(--starmeet-ink) !important;
}

/* Text inputs, native selects, Jitsi custom selects & textareas inside Dialogs */
[role="dialog"] input[type="text"],
[role="dialog"] input[type="password"],
[role="dialog"] input[type="email"],
[role="dialog"] input[type="search"],
[role="dialog"] input[type="url"],
[role="dialog"] input[type="number"],
[role="dialog"] input:not([type]),
[role="dialog"] textarea,
[role="dialog"] select,
[role="dialog"] [class$="-select"],
[role="dialog"] [class*="-select "] {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 8px !important;
  font-weight: 700 !important;
}

select option {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
}

/* Performance Settings (VideoQualityDialog) — single aligned slider on clean cream surface */
.video-quality-dialog-slider-container,
[role="dialog"] [class*="sliderContainer"] {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

[role="dialog"] input[type="range"],
.custom-slider {
  -webkit-appearance: none !important;
  appearance: none !important;
  background: transparent !important;
  border: none !important;
  outline: none !important;
  cursor: pointer !important;
}

[role="dialog"] input[type="range"]::-webkit-slider-runnable-track,
.custom-slider::-webkit-slider-runnable-track {
  background: transparent !important;
  border: none !important;
}

[role="dialog"] input[type="range"]::-webkit-slider-thumb,
.custom-slider::-webkit-slider-thumb {
  -webkit-appearance: none !important;
  appearance: none !important;
  width: 22px !important;
  height: 22px !important;
  background: var(--starmeet-yellow) !important;
  border: 3px solid var(--starmeet-ink) !important;
  border-radius: 50% !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  cursor: pointer !important;
}

[role="dialog"] input[type="range"]::-moz-range-thumb,
.custom-slider::-moz-range-thumb {
  width: 22px !important;
  height: 22px !important;
  background: var(--starmeet-yellow) !important;
  border: 3px solid var(--starmeet-ink) !important;
  border-radius: 50% !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  cursor: pointer !important;
}

/* Switches & Checkboxes inside Settings */
[role="dialog"] input[type="checkbox"],
[role="dialog"] input[type="radio"] {
  accent-color: var(--starmeet-ink) !important;
}

[role="dialog"] [class*="checkbox"] {
  border-color: var(--starmeet-ink) !important;
}

[role="dialog"] [class*="toggleContainer"] {
  background-color: #D4D4D8 !important;
  border: 2px solid var(--starmeet-ink) !important;
}

[role="dialog"] [class*="toggleContainerOn"],
[role="dialog"] [role="switch"][aria-checked="true"] {
  background-color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-ink) !important;
}

[role="dialog"] [class*="toggleContainer"] [class$="-toggle"],
[role="dialog"] [class*="toggleContainer"] [class*="-toggle "] {
  background-color: var(--starmeet-ink) !important;
}

/* Dialog Footer Action Buttons (OK / Cancel) */
#modal-dialog-ok-button,
[id*="modal-dialog-ok"] {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
  box-shadow: 3px 3px 0 0 var(--starmeet-ink) !important;
  font-weight: 900 !important;
}

#modal-dialog-cancel-button,
[id*="modal-dialog-cancel"],
[role="dialog"] button[class*="tertiary"] {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  font-weight: 800 !important;
}

#modal-dialog-cancel-button:hover,
[id*="modal-dialog-cancel"]:hover,
[role="dialog"] button[class*="tertiary"]:hover {
  background-color: var(--starmeet-yellow) !important;
}

/* Clean close icon buttons inside dialogs & sidebars */
[role="dialog"] [aria-label*="Close"],
[role="dialog"] [aria-label*="بستن"],
[role="dialog"] [class*="closeIcon"],
#sideToolbarContainer [aria-label*="Close"],
#sideToolbarContainer [aria-label*="بستن"],
.participants_pane [aria-label*="Close"],
.participants_pane [aria-label*="بستن"] {
  background-color: var(--starmeet-card) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 8px !important;
  box-shadow: none !important;
}

[role="dialog"] [aria-label*="Close"]:hover,
[role="dialog"] [aria-label*="بستن"]:hover,
#sideToolbarContainer [aria-label*="Close"]:hover,
#sideToolbarContainer [aria-label*="بستن"]:hover,
.participants_pane [aria-label*="Close"]:hover,
.participants_pane [aria-label*="بستن"]:hover {
  background-color: var(--starmeet-yellow) !important;
}

/* Audio level meter bars inside Settings -> Audio */
[role="dialog"] [class*="meter"] > div,
[role="dialog"] [class*="audioMeter"] > div {
  border: 1.5px solid var(--starmeet-ink) !important;
  border-radius: 3px !important;
}

/* Tabs across Settings, Chat & Polls (clean side inset spacing so borders never touch edges) */
[role="tab"],
[class*="tabButton"],
[role="dialog"] [class$="-sidebar"] button,
[role="dialog"] [class*="-sidebar "] button {
  background-color: transparent !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid transparent !important;
  border-radius: 10px !important;
  font-weight: 800 !important;
  box-shadow: none !important;
  box-sizing: border-box !important;
}

[role="dialog"] [class$="-sidebar"] button,
[role="dialog"] [class*="-sidebar "] button,
[role="dialog"] [class$="-sidebar"] [role="tab"],
[role="dialog"] [class*="-sidebar "] [role="tab"] {
  width: calc(100% - 24px) !important;
  margin-inline: 12px !important;
  margin-block: 3px !important;
}

[role="tab"]:hover,
[class*="tabButton"]:hover,
[role="dialog"] [class$="-sidebar"] button:hover,
[role="dialog"] [class*="-sidebar "] button:hover {
  background-color: var(--starmeet-card) !important;
  border-color: var(--starmeet-ink) !important;
}

[role="tab"][aria-selected="true"],
[class*="tabButton"][aria-selected="true"],
[role="tab"][class*="selected"],
[role="dialog"] [class$="-sidebar"] button[aria-selected="true"],
[role="dialog"] [class*="-sidebar "] button[aria-selected="true"],
[role="dialog"] [class$="-sidebar"] button[class*="selected"],
[role="dialog"] [class*="-sidebar "] button[class*="selected"] {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
  border-color: var(--starmeet-ink) !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  font-weight: 900 !important;
}

/* ============================================================================
 * 6. Chat, Polls & Participants Sidebars (Strict Single-Layer Outer Shell!)
 * ============================================================================ */
#sideToolbarContainer,
.participants_pane {
  background-color: var(--starmeet-canvas) !important;
  color: var(--starmeet-ink) !important;
  border-inline-start: 3px solid var(--starmeet-ink) !important;
  border-inline-end: 3px solid var(--starmeet-ink) !important;
  border-top: none !important;
  border-bottom: none !important;
  box-shadow: none !important;
}

/* Keep ALL inner sidebar wrappers flat & borderless */
#chat_container,
#chatconversation,
.polls-pane-content,
[class*="chatContainer"],
[class*="chat-panel"],
[class*="pollsPane"],
[class*="participantsPane"],
[class*="paneContainer"] {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

#sideToolbarContainer *,
.participants_pane * {
  color: var(--starmeet-ink) !important;
}

#sideToolbarContainer svg,
#sideToolbarContainer svg path,
.participants_pane svg,
.participants_pane svg path {
  fill: var(--starmeet-ink) !important;
  color: var(--starmeet-ink) !important;
}

#sideToolbarContainer input[type="text"],
#sideToolbarContainer input[type="search"],
#sideToolbarContainer input:not([type]),
#sideToolbarContainer textarea,
.participants_pane input[type="text"],
.participants_pane input[type="search"],
.participants_pane input:not([type]),
#chat-input-messagebox {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
  font-weight: 600 !important;
}

.remoteuser,
[class*="remoteMessage"],
[class*="chatmessage"]:not(.localuser) {
  background-color: var(--starmeet-card) !important;
  border: 2px solid var(--starmeet-ink) !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  border-radius: 10px !important;
  color: var(--starmeet-ink) !important;
}

.localuser,
[class*="localMessage"] {
  background-color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-ink) !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
  border-radius: 10px !important;
  color: var(--starmeet-ink) !important;
}

.participants_pane [class*="listItem"],
[class*="participantsPane"] [class*="listItem"],
[class*="participantItem"] {
  background-color: var(--starmeet-card) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
  margin-bottom: 6px !important;
  color: var(--starmeet-ink) !important;
  box-shadow: none !important;
}

.participants_pane [class*="listItem"]:hover,
[class*="participantsPane"] [class*="listItem"]:hover {
  background-color: var(--starmeet-yellow) !important;
}

/* ============================================================================
 * 7. Top Subject Header (Single-Layer Pill) & Hide Extra Badges Next to Timer
 * ============================================================================ */
.subject {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

.subject-info-container {
  background-color: var(--starmeet-yellow) !important;
  color: var(--starmeet-ink) !important;
  border: 2px solid var(--starmeet-ink) !important;
  box-shadow: 3px 3px 0 0 var(--starmeet-ink) !important;
  border-radius: 10px !important;
  font-weight: 900 !important;
  padding: 4px 12px !important;
  gap: 8px !important;
}

.subject *,
.subject-info-container * {
  color: var(--starmeet-ink) !important;
}

.subject svg,
.subject-info-container svg {
  fill: var(--starmeet-ink) !important;
}

.subject-info-container:empty,
[data-starmeet-hidden="1"] {
  display: none !important;
}

.subject-info-container > div:not(.starmeet-live-timer),
.subject-text--container,
[class*="subjectText"] {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

/* Remove extra badges next to the meeting timer (speedometer quality icon, participants count, insecure warning, E2EE) */
#videoResolutionLabel,
[id*="videoResolution"],
.subject .participants-count,
.subject [class*="participantsCount"],
.subject [class*="insecureRoomName"],
.subject [class*="videoQuality"],
.subject [class*="VideoQuality"],
.subject [class*="e2ee"],
.subject-info-container .participants-count,
.subject-info-container [class*="participantsCount"],
.subject-info-container [class*="insecureRoomName"],
.subject-info-container [class*="videoQuality"],
.subject-info-container [class*="VideoQuality"],
.subject-info-container [class*="e2ee"],
.subject-info-container [role="button"],
[class*="conferenceInfo"] [class*="participantsCount"],
[class*="conferenceInfo"] [class*="insecureRoomName"],
[class*="conferenceInfo"] [class*="videoQuality"],
[class*="conferenceInfo"] [id*="videoResolution"] {
  display: none !important;
}

[data-starmeet-raw-timer="1"] {
  display: none !important;
}

.subject .starmeet-live-timer,
.subject-info-container .starmeet-live-timer,
.starmeet-live-timer {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  background-color: var(--starmeet-ink) !important;
  color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 7px !important;
  padding: 1px 8px !important;
  margin-inline-start: 6px !important;
  font-weight: 900 !important;
  font-size: 13px !important;
  line-height: 1.4 !important;
  font-variant-numeric: tabular-nums !important;
  direction: ltr !important;
  letter-spacing: 0.03em !important;
}

[class*="lonelyMeeting"],
.lonely-meeting-container {
  background-color: var(--starmeet-canvas) !important;
  color: var(--starmeet-ink) !important;
  border: 3px solid var(--starmeet-ink) !important;
  box-shadow: 6px 6px 0 0 var(--starmeet-ink) !important;
  border-radius: 14px !important;
}

[class*="lonelyMeeting"] *,
.lonely-meeting-container * {
  color: var(--starmeet-ink) !important;
}

/* ============================================================================
 * 8. Notifications / Toasts (Single-Layer) & Video Stage Tiles
 * ============================================================================ */
[class*="notification"]:not([class*="notificationsContainer"]):not([class*="notificationContainer"]):not([class*="Content"]):not([class*="Header"]):not([class*="Title"]):not([class*="Description"]):not([class*="Icon"]):not([class*="Action"]):not([class*="Close"]) {
  background-color: var(--starmeet-card) !important;
  color: var(--starmeet-ink) !important;
  border: 3px solid var(--starmeet-ink) !important;
  border-radius: 12px !important;
  box-shadow: 5px 5px 0 0 var(--starmeet-ink) !important;
}

[class*="notification"] [class*="notification"],
[class*="notification"] [role="alert"],
[class*="notification"] [role="status"] {
  border: none !important;
  box-shadow: none !important;
  background-color: transparent !important;
}

[class*="notification"] * {
  color: var(--starmeet-ink) !important;
}

.videocontainer {
  border: 2px solid var(--starmeet-ink) !important;
  border-radius: 10px !important;
}

.videocontainer.active-speaker {
  border: 3px solid var(--starmeet-yellow) !important;
  box-shadow: 0 0 0 2px var(--starmeet-ink) !important;
}

#toggleFilmstripButton,
[class*="toggleFilmstripButton"] {
  background-color: var(--starmeet-canvas) !important;
  border: 2px solid var(--starmeet-ink) !important;
  color: var(--starmeet-ink) !important;
}

#toggleFilmstripButton svg,
[class*="toggleFilmstripButton"] svg {
  fill: var(--starmeet-ink) !important;
}

.watermark.leftwatermark {
  background-image: url('../images/watermark.png') !important;
  background-size: contain !important;
  background-repeat: no-repeat !important;
  background-position: left center !important;
  width: 140px !important;
  height: 46px !important;
  top: 20px !important;
  left: 24px !important;
}

/* ============================================================================
 * 9. High-Contrast Exceptions (Placed LAST so they always win specificity)
 *    - Tooltips, Single-Layer Red Hangup Button, Avatars, Badges & Nameplates
 * ============================================================================ */
[role="tooltip"],
[class$="-tooltip"],
[class*="-tooltip "],
[class*="tooltipContent"],
.jitsi-tooltip {
  background-color: var(--starmeet-ink) !important;
  color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-yellow) !important;
  border-radius: 8px !important;
  box-shadow: 3px 3px 0 0 var(--starmeet-ink) !important;
  font-weight: 800 !important;
  padding: 5px 10px !important;
  opacity: 1 !important;
}

[role="tooltip"] *,
[class$="-tooltip"] *,
[class*="-tooltip "] *,
[class*="tooltipContent"] *,
.jitsi-tooltip * {
  color: var(--starmeet-yellow) !important;
}

/* Hangup Button: style ONLY the .toolbox-icon itself (single layer, crisp red + white SVG!) */
.toolbox-button .toolbox-icon.hangup-button,
.toolbox-button .toolbox-icon[class*="hangup"],
.toolbox-button .toolbox-icon[class*="Hangup"],
.hangup-button .toolbox-icon,
.hangup-menu-button .toolbox-icon,
[class*="hangupButton"] .toolbox-icon,
[class*="hangup-button"] .toolbox-icon,
[class*="hangupMenu"] .toolbox-icon,
[aria-label*="Leave"] .toolbox-icon,
[aria-label*="Hangup"] .toolbox-icon,
[aria-label*="ترک"] .toolbox-icon,
[aria-label*="خروج"] .toolbox-icon,
[aria-label*="پایان"] .toolbox-icon,
.toolbox-content-items > .toolbox-button-wth-dialog:last-child .toolbox-icon,
.toolbox-content-items > .toolbox-button:last-child .toolbox-icon,
button[class*="destructive"],
button[class*="danger"] {
  background-color: var(--starmeet-coral) !important;
  border: 2px solid var(--starmeet-ink) !important;
  color: #FFFFFF !important;
}

.toolbox-button .toolbox-icon.hangup-button:hover,
.toolbox-button .toolbox-icon[class*="hangup"]:hover,
.hangup-button .toolbox-icon:hover,
.hangup-menu-button .toolbox-icon:hover,
[class*="hangupButton"] .toolbox-icon:hover,
.toolbox-content-items > .toolbox-button-wth-dialog:last-child .toolbox-icon:hover,
.toolbox-content-items > .toolbox-button:last-child .toolbox-icon:hover,
button[class*="destructive"]:hover,
button[class*="danger"]:hover {
  background-color: #DC2626 !important;
  transform: translate(-1px, -1px) !important;
  box-shadow: 2px 2px 0 0 var(--starmeet-ink) !important;
}

.toolbox-button .toolbox-icon.hangup-button *,
.toolbox-button .toolbox-icon[class*="hangup"] *,
.hangup-button .toolbox-icon *,
.hangup-menu-button .toolbox-icon *,
[class*="hangupButton"] .toolbox-icon *,
.toolbox-content-items > .toolbox-button-wth-dialog:last-child .toolbox-icon *,
.toolbox-content-items > .toolbox-button:last-child .toolbox-icon *,
button[class*="destructive"] *,
button[class*="danger"] * {
  color: #FFFFFF !important;
}

.toolbox-button .toolbox-icon.hangup-button svg,
.toolbox-button .toolbox-icon.hangup-button svg path,
.toolbox-button .toolbox-icon[class*="hangup"] svg,
.toolbox-button .toolbox-icon[class*="hangup"] svg path,
.hangup-button .toolbox-icon svg,
.hangup-button .toolbox-icon svg path,
.hangup-menu-button .toolbox-icon svg,
.hangup-menu-button .toolbox-icon svg path,
[class*="hangupButton"] .toolbox-icon svg,
[class*="hangupButton"] .toolbox-icon svg path,
.toolbox-content-items > .toolbox-button-wth-dialog:last-child .toolbox-icon svg,
.toolbox-content-items > .toolbox-button-wth-dialog:last-child .toolbox-icon svg path,
.toolbox-content-items > .toolbox-button:last-child .toolbox-icon svg,
.toolbox-content-items > .toolbox-button:last-child .toolbox-icon svg path,
button[class*="destructive"] svg,
button[class*="destructive"] svg path,
button[class*="danger"] svg,
button[class*="danger"] svg path {
  fill: #FFFFFF !important;
  color: #FFFFFF !important;
}

.avatar,
[class*="avatar"]:not([class*="container"]):not([class*="Container"]):not([class*="wrapper"]):not([class*="Wrapper"]),
[class*="Avatar"]:not([class*="container"]):not([class*="Container"]):not([class*="wrapper"]):not([class*="Wrapper"]) {
  border: 2px solid var(--starmeet-ink) !important;
  overflow: hidden !important;
}

[class*="avatar"] img,
[class*="Avatar"] img,
img[class*="avatar"],
img[class*="Avatar"] {
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  display: block !important;
  opacity: 1 !important;
  visibility: visible !important;
  background: transparent !important;
  border: none !important;
}

[class*="avatar"] text,
[class*="avatar"] span,
[class*="Avatar"] text,
[class*="Avatar"] span,
[class*="avatar"] svg,
[class*="avatar"] svg path,
[class*="Avatar"] svg,
[class*="Avatar"] svg path {
  color: #FFFFFF !important;
  fill: #FFFFFF !important;
}

.badge-round,
.toolbox-button [class*="badge"],
[class*="badgeRound"],
[class*="participantsCountBadge"] {
  background-color: var(--starmeet-ink) !important;
  color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-yellow) !important;
  font-weight: 900 !important;
}

.badge-round *,
.toolbox-button [class*="badge"] *,
[class*="badgeRound"] *,
[class*="participantsCountBadge"] * {
  color: var(--starmeet-yellow) !important;
}

.videocontainer .displayname,
.videocontainer [class*="displayName"],
[class*="displayNameBadge"] {
  background-color: var(--starmeet-ink) !important;
  color: var(--starmeet-yellow) !important;
  border: 2px solid var(--starmeet-yellow) !important;
  border-radius: 8px !important;
  font-weight: 800 !important;
  padding: 2px 8px !important;
}

.videocontainer .displayname *,
.videocontainer [class*="displayName"] *,
[class*="displayNameBadge"] * {
  color: var(--starmeet-yellow) !important;
}

input:focus-visible,
button:focus-visible,
select:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--starmeet-primary) !important;
  outline-offset: 2px !important;
}
STARMEET_CUSTOM_CSS

  cat > "${INSTALL_DIR}/branding/title.html" <<EOF
<title>${APP_NAME}</title>
<meta property="og:title" content="${APP_NAME}" />
<meta property="og:description" content="${WELCOME_SUBTITLE}" />
<meta property="og:image" content="images/og-preview.png" />
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
EOF

  cat > "${INSTALL_DIR}/branding/head.html" <<EOF
<title>${APP_NAME}</title>
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
<link rel="stylesheet" href="css/custom.css?v=nb10" />
<script>window.__STARMEET_BRAND__ = { name: '${safe_app_js}', sub: '${safe_sub_js}', portalPath: '${PORTAL_PROXY_PATH:-/}', meetPath: '${https_path_suffix}', portalPort: ${PORTAL_PORT:-3080} };</script>
EOF
  cat >> "${INSTALL_DIR}/branding/head.html" <<'STARMEET_HEAD_JS'
<script>
  (function () {
    var brand = window.__STARMEET_BRAND__ || { name: 'StarMeet', sub: '', portalPath: '/', meetPath: '', portalPort: 3080 };
    var brandName = brand.name || 'StarMeet';
    var brandSub = brand.sub || '';
    var brandPortalPath = (brand.portalPath && brand.portalPath !== '/')
      ? '/' + String(brand.portalPath).replace(/^\/+|\/+$/g, '')
      : '';
    var brandMeetPath = (brand.meetPath && brand.meetPath !== '/')
      ? '/' + String(brand.meetPath).replace(/^\/+|\/+$/g, '')
      : '';
    var brandPortalPort = Number(brand.portalPort) || 3080;

    // ------------------------------------------------------------------------
    // StarMeet Direct Meet Access & Room Creation Gate
    // Blocks direct visits to Meet root (/q, /) and uncreated room URLs.
    // Rooms can only be created from the Portal homepage or User Panel.
    // ------------------------------------------------------------------------
    function getPortalBaseUrl() {
      if (!window.location.port) {
        return window.location.origin + brandPortalPath;
      }
      return 'http://' + window.location.hostname + ':' + brandPortalPort + brandPortalPath;
    }

    function getPortalHomeUrl(blockedDirect) {
      var base = getPortalBaseUrl().replace(/\/+$/, '');
      if (!blockedDirect) return base + '/';
      return base + '/?blocked=direct';
    }

    function extractRoomInfo() {
      var rawPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
      if (rawPath === '/' || (brandMeetPath && rawPath === brandMeetPath)) {
        return { isRoot: true, slug: '' };
      }
      var rel = rawPath;
      if (brandMeetPath && rawPath.indexOf(brandMeetPath + '/') === 0) {
        rel = rawPath.slice(brandMeetPath.length);
      }
      if (/^\/(admin|static|about|libs|css|images|fonts|lang|sounds)(\/|$)/i.test(rel) || rel.indexOf('.') !== -1) {
        return { isRoot: false, slug: '' };
      }
      var seg = rel.replace(/^\/+/, '').split('/')[0] || '';
      return { isRoot: false, slug: seg };
    }

    var directGateRedirecting = false;
    function redirectToPortal(blockedDirect) {
      if (directGateRedirecting) return;
      directGateRedirecting = true;
      try {
        window.location.replace(getPortalHomeUrl(blockedDirect));
      } catch (_e) {
        window.location.href = getPortalHomeUrl(blockedDirect);
      }
    }

    function enforceDirectAccessGate() {
      var info = extractRoomInfo();
      if (info.isRoot) {
        redirectToPortal(true);
        return;
      }
      if (info.slug && !window.location.port && typeof window.fetch === 'function') {
        var revealTimer = null;
        try {
          document.documentElement.style.visibility = 'hidden';
          revealTimer = setTimeout(function () {
            document.documentElement.style.visibility = '';
          }, 1500);
        } catch (_e) {}
        var checkUrl = getPortalBaseUrl() + '/api/rooms/check?slug=' + encodeURIComponent(info.slug);
        window.fetch(checkUrl, { credentials: 'same-origin', cache: 'no-store' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            if (revealTimer) clearTimeout(revealTimer);
            if (data && data.exists === false) {
              redirectToPortal(true);
              return;
            }
            document.documentElement.style.visibility = '';
          })
          .catch(function () {
            if (revealTimer) clearTimeout(revealTimer);
            document.documentElement.style.visibility = '';
          });
      }
    }

    function guardWelcomeRedirect() {
      if (directGateRedirecting) return;
      var info = extractRoomInfo();
      if (info.isRoot || document.querySelector('body.welcome-page, .welcome .header, .welcome-page')) {
        redirectToPortal(false);
      }
    }

    enforceDirectAccessGate();

    function applyBrand() {
      if (document.title !== brandName) document.title = brandName;
      var h1 = document.querySelector('.welcome .header-text-title, .welcome-page .header-text-title');
      if (h1 && h1.textContent !== brandName) h1.textContent = brandName;
      var sub = document.querySelector('.welcome .header-text-subtitle, .welcome-page .header-text-subtitle');
      if (sub && brandSub && sub.textContent !== brandSub) sub.textContent = brandSub;
    }

    // ------------------------------------------------------------------------
    // StarMeet Conference Timer Fix (Starts cleanly from 00:00, clock-skew safe)
    // ------------------------------------------------------------------------
    var serverSkewSec = 0;
    var skewMeasured = false;
    var activeRawEl = null;
    var activeLiveEl = null;
    var activeRoomPath = null;
    var timerStartMs = 0;
    var baseOffsetSec = 0;
    var syncedRemote = false;
    var TIMER_RE = /^-?[0-9\u06F0-\u06F9\u0660-\u0669]{1,2}:[0-9\u06F0-\u06F9\u0660-\u0669]{2}(?::[0-9\u06F0-\u06F9\u0660-\u0669]{2})?$/;

    function toAsciiDigits(str) {
      return String(str || '')
        .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
        .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    }

    function parseTimerSeconds(text) {
      var clean = toAsciiDigits(text).trim();
      if (!clean) return NaN;
      var neg = false;
      if (clean.charAt(0) === '-') {
        neg = true;
        clean = clean.slice(1);
      }
      var parts = clean.split(':');
      if (parts.length !== 2 && parts.length !== 3) return NaN;
      var nums = [];
      for (var i = 0; i < parts.length; i++) {
        var n = parseInt(parts[i], 10);
        if (isNaN(n)) return NaN;
        nums.push(n);
      }
      var total = parts.length === 3
        ? (nums[0] * 3600 + nums[1] * 60 + nums[2])
        : (nums[0] * 60 + nums[1]);
      return neg ? -total : total;
    }

    function pad2(n) {
      return n < 10 ? '0' + n : String(n);
    }

    function formatDuration(sec) {
      var s = Math.max(0, Math.floor(sec));
      var h = Math.floor(s / 3600);
      var m = Math.floor((s % 3600) / 60);
      var r = s % 60;
      if (h > 0) return pad2(h) + ':' + pad2(m) + ':' + pad2(r);
      return pad2(m) + ':' + pad2(r);
    }

    function getRemoteParticipantCount() {
      try {
        if (window.APP && window.APP.store && typeof window.APP.store.getState === 'function') {
          var st = window.APP.store.getState();
          var p = st && st['features/base/participants'];
          if (p && p.remote && typeof p.remote.size === 'number') {
            return p.remote.size;
          }
        }
        if (window.APP && window.APP.conference && typeof window.APP.conference.listMembers === 'function') {
          return window.APP.conference.listMembers().length;
        }
      } catch (_e) {}
      var badge = document.querySelector('.participants-count, [class*="participantsCount"]');
      if (badge && badge.textContent) {
        var cnt = parseInt(toAsciiDigits(badge.textContent).replace(/[^0-9]/g, ''), 10);
        if (!isNaN(cnt)) return Math.max(0, cnt - 1);
      }
      return 0;
    }

    function measureServerSkew() {
      if (skewMeasured || typeof window.fetch !== 'function') return;
      skewMeasured = true;
      try {
        var t0 = Date.now();
        window.fetch(window.location.href, { method: 'HEAD', cache: 'no-store' })
          .then(function (res) {
            var dateHeader = res.headers && res.headers.get('date');
            if (!dateHeader) return;
            var serverMs = Date.parse(dateHeader);
            if (!isNaN(serverMs)) {
              var t1 = Date.now();
              var clientMidMs = Math.round((t0 + t1) / 2);
              serverSkewSec = Math.round((serverMs - clientMidMs) / 1000);
            }
          })
          .catch(function () {});
      } catch (_e) {}
    }

    function findRawTimerEl() {
      var direct = document.querySelectorAll(
        '.subject [class*="timer"], .subject-info-container [class*="timer"], [class*="subject"] [class*="timer"], .conference-timer, [class*="conferenceTimer"]'
      );
      for (var i = 0; i < direct.length; i++) {
        var el = direct[i];
        if (el.classList && el.classList.contains('starmeet-live-timer')) continue;
        if (el.children.length === 0 && TIMER_RE.test((el.textContent || '').trim())) {
          return el;
        }
      }
      var subjectNodes = document.querySelectorAll('.subject span, .subject-info-container span, [class*="subject"] span');
      for (var j = 0; j < subjectNodes.length; j++) {
        var node = subjectNodes[j];
        if (node.classList && node.classList.contains('starmeet-live-timer')) continue;
        if (node.children.length === 0 && TIMER_RE.test((node.textContent || '').trim())) {
          return node;
        }
      }
      return null;
    }

    var roomSessions = {};

    function isOutsideMeeting() {
      return Boolean(
        document.querySelector('body.welcome-page, .welcome .header, .premeeting-screen, [class*="prejoin"]')
      );
    }

    function detachTimerDom() {
      if (activeLiveEl && activeLiveEl.parentNode) {
        activeLiveEl.parentNode.removeChild(activeLiveEl);
      }
      activeRawEl = null;
      activeLiveEl = null;
    }

    function syncConferenceTimer() {
      var currentPath = window.location.pathname || '/';
      if (isOutsideMeeting()) {
        delete roomSessions[currentPath];
        if (activeRoomPath) delete roomSessions[activeRoomPath];
        detachTimerDom();
        activeRoomPath = null;
        return;
      }
      if (activeRoomPath && activeRoomPath !== currentPath) {
        delete roomSessions[activeRoomPath];
        detachTimerDom();
        activeRoomPath = null;
      }
      if (activeRawEl && !document.contains(activeRawEl)) {
        // Subject header temporarily unmounted (e.g. idle toolbar hide) — preserve session!
        detachTimerDom();
      }
      if (!activeRawEl) {
        var found = findRawTimerEl();
        if (!found) return;
        activeRawEl = found;
        activeRoomPath = currentPath;
        activeRawEl.setAttribute('data-starmeet-raw-timer', '1');

        var sess = roomSessions[currentPath];
        if (!sess) {
          sess = { startMs: Date.now(), baseOffsetSec: 0, syncedRemote: false };
          var remoteCount = getRemoteParticipantCount();
          var rawSec = parseTimerSeconds(activeRawEl.textContent);
          if (remoteCount > 0 && !isNaN(rawSec)) {
            var corrected = rawSec + serverSkewSec;
            if (corrected > 20 && corrected < 21600) {
              sess.baseOffsetSec = corrected;
              sess.syncedRemote = true;
            }
          }
          roomSessions[currentPath] = sess;
        }
        timerStartMs = sess.startMs;
        baseOffsetSec = sess.baseOffsetSec;
        syncedRemote = sess.syncedRemote;

        var existingLive = activeRawEl.parentNode && activeRawEl.parentNode.querySelector('.starmeet-live-timer');
        if (existingLive) {
          activeLiveEl = existingLive;
        } else {
          activeLiveEl = document.createElement('span');
          activeLiveEl.className = 'starmeet-live-timer';
          activeLiveEl.setAttribute('dir', 'ltr');
          if (activeRawEl.parentNode) {
            activeRawEl.parentNode.insertBefore(activeLiveEl, activeRawEl.nextSibling);
          }
        }
      }

      if (activeRawEl && activeLiveEl) {
        var activeSess = roomSessions[currentPath] || { startMs: timerStartMs, baseOffsetSec: baseOffsetSec, syncedRemote: syncedRemote };
        var elapsedLocal = Math.floor((Date.now() - activeSess.startMs) / 1000);
        if (!activeSess.syncedRemote && elapsedLocal <= 6) {
          var rc = getRemoteParticipantCount();
          if (rc > 0) {
            var rSec = parseTimerSeconds(activeRawEl.textContent);
            if (!isNaN(rSec)) {
              var corr = rSec + serverSkewSec;
              if (corr > 20 && corr < 21600) {
                activeSess.baseOffsetSec = corr;
                activeSess.startMs = Date.now();
                activeSess.syncedRemote = true;
                elapsedLocal = 0;
              }
            }
          }
        }
        var nextText = formatDuration(activeSess.baseOffsetSec + elapsedLocal);
        if (activeLiveEl.textContent !== nextText) {
          activeLiveEl.textContent = nextText;
        }
      }
    }

    function cleanTopSubjectBar() {
      var boxes = document.querySelectorAll('.subject-info-container');
      for (var i = 0; i < boxes.length; i++) {
        var box = boxes[i];
        // Hide empty sibling container (e.g. empty alwaysVisible pill stub on the left)
        var text = (box.textContent || '').trim();
        if (!text && !box.querySelector('.starmeet-live-timer')) {
          box.setAttribute('data-starmeet-hidden', '1');
          continue;
        }
        box.removeAttribute('data-starmeet-hidden');
        // Hide icon-only badges sitting next to the meeting timer (e.g. speedometer quality icon)
        var kids = box.children;
        for (var k = 0; k < kids.length; k++) {
          var kid = kids[k];
          if (kid.classList && kid.classList.contains('starmeet-live-timer')) continue;
          if (kid.querySelector && kid.querySelector('.starmeet-live-timer')) continue;
          if (kid.getAttribute && kid.getAttribute('data-starmeet-raw-timer') === '1') continue;
          var kidText = (kid.textContent || '').trim();
          if (!kidText && kid.querySelector && kid.querySelector('svg')) {
            kid.setAttribute('data-starmeet-hidden', '1');
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // StarMeet Profile Avatar Sync (Portal -> Jitsi Prejoin, Stage & Remote XMPP)
    // ------------------------------------------------------------------------
    var targetAvatarUrl = null;
    var lastBroadcastAvatar = null;
    var lastBroadcastConf = null;
    var avatarFallbackChecked = false;
    var portalMeChecked = false;

    function sanitizeAvatarUrl(raw) {
      if (raw === null || raw === undefined) return null;
      var s = String(raw).trim();
      if (!s) return '';
      try {
        var parsed = new URL(s, window.location.origin);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.href;
        }
      } catch (_e) {}
      return null;
    }

    function readHashUserInfo(key) {
      try {
        var hash = String(window.location.hash || '').replace(/^#/, '');
        if (!hash) return undefined;
        var pairs = hash.split('&');
        for (var i = 0; i < pairs.length; i++) {
          var eq = pairs[i].indexOf('=');
          if (eq <= 0) continue;
          var k = decodeURIComponent(pairs[i].slice(0, eq));
          if (k === key) {
            var rawVal = decodeURIComponent(pairs[i].slice(eq + 1));
            try { return JSON.parse(rawVal); } catch (_e) { return rawVal.replace(/^"|"$/g, ''); }
          }
        }
      } catch (_e) {}
      return undefined;
    }

    function persistJitsiAvatarSetting(urlVal, optionalDisplayName) {
      try {
        var raw = window.localStorage.getItem('features/base/settings');
        var obj = raw ? JSON.parse(raw) : {};
        if (!obj || typeof obj !== 'object') obj = {};
        if (urlVal === '') {
          delete obj.avatarURL;
        } else if (typeof urlVal === 'string') {
          obj.avatarURL = urlVal;
        }
        if (optionalDisplayName && !obj.displayName) {
          obj.displayName = optionalDisplayName;
        }
        window.localStorage.setItem('features/base/settings', JSON.stringify(obj));
      } catch (_e) {}
    }

    function probeAvatarFallback(urlVal) {
      if (avatarFallbackChecked || !urlVal) return;
      var filePart = '';
      var isApiUrl = urlVal.indexOf('/api/avatars/') !== -1;
      var isImgUrl = urlVal.indexOf('/images/avatars/') !== -1;
      if (!isApiUrl && !isImgUrl) return;
      avatarFallbackChecked = true;
      filePart = isApiUrl ? urlVal.split('/api/avatars/')[1] : urlVal.split('/images/avatars/')[1];
      if (!filePart) return;

      var candidates = [];
      if (isApiUrl) {
        if (brandMeetPath) candidates.push(window.location.origin + brandMeetPath + '/images/avatars/' + filePart);
        candidates.push(window.location.origin + '/images/avatars/' + filePart);
      } else {
        if (!window.location.port) candidates.push(getPortalBaseUrl() + '/api/avatars/' + filePart);
        candidates.push(window.location.origin + '/images/avatars/' + filePart);
      }

      function tryCandidate(idx) {
        if (idx >= candidates.length) return;
        var nextCandidate = sanitizeAvatarUrl(candidates[idx]);
        if (!nextCandidate || nextCandidate === targetAvatarUrl) {
          tryCandidate(idx + 1);
          return;
        }
        var img = new Image();
        img.onload = function () {
          targetAvatarUrl = nextCandidate;
          lastBroadcastAvatar = null;
          persistJitsiAvatarSetting(targetAvatarUrl);
          syncUserAvatar();
        };
        img.onerror = function () {
          tryCandidate(idx + 1);
        };
        img.src = nextCandidate;
      }

      try {
        var primaryProbe = new Image();
        primaryProbe.onerror = function () {
          tryCandidate(0);
        };
        primaryProbe.src = urlVal;
      } catch (_e) {}
    }

    function bootstrapAvatarFromHashOrPortal() {
      var hashAvatar = readHashUserInfo('userInfo.avatarURL');
      if (hashAvatar !== undefined) {
        var cleaned = sanitizeAvatarUrl(hashAvatar);
        if (cleaned !== null) {
          targetAvatarUrl = cleaned;
          persistJitsiAvatarSetting(targetAvatarUrl);
          if (targetAvatarUrl) probeAvatarFallback(targetAvatarUrl);
          return;
        }
      }
      if (portalMeChecked || window.location.port || typeof window.fetch !== 'function') return;
      portalMeChecked = true;
      try {
        window.fetch(getPortalBaseUrl() + '/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            if (!data || !data.user) return;
            var file = data.user.avatarFile ? String(data.user.avatarFile) : '';
            var nextUrl = file
              ? sanitizeAvatarUrl(getPortalBaseUrl() + '/api/avatars/' + encodeURIComponent(file))
              : '';
            if (nextUrl !== null) {
              targetAvatarUrl = nextUrl;
              persistJitsiAvatarSetting(targetAvatarUrl, data.user.fullName || '');
              if (targetAvatarUrl) probeAvatarFallback(targetAvatarUrl);
              syncUserAvatar();
            }
          })
          .catch(function () {});
      } catch (_e) {}
    }

    function syncUserAvatar() {
      if (targetAvatarUrl === null) return;
      try {
        if (window.APP && window.APP.store && typeof window.APP.store.getState === 'function') {
          var st = window.APP.store.getState();
          var settings = st && st['features/base/settings'];
          var curSettingsUrl = (settings && settings.avatarURL) || '';
          if (curSettingsUrl !== targetAvatarUrl) {
            window.APP.store.dispatch({
              type: 'SETTINGS_UPDATED',
              settings: { avatarURL: targetAvatarUrl }
            });
          }
          var pState = st && st['features/base/participants'];
          var localP = pState && pState.local;
          if (
            localP &&
            localP.id &&
            ((localP.avatarURL || '') !== targetAvatarUrl || (targetAvatarUrl && localP.loadableAvatarUrl !== targetAvatarUrl))
          ) {
            window.APP.store.dispatch({
              type: 'PARTICIPANT_UPDATED',
              participant: targetAvatarUrl
                ? {
                    id: localP.id,
                    local: true,
                    avatarURL: targetAvatarUrl,
                    loadableAvatarUrl: targetAvatarUrl,
                    loadableAvatarUrlUseCORS: false
                  }
                : {
                    id: localP.id,
                    local: true,
                    avatarURL: '',
                    loadableAvatarUrl: undefined
                  }
            });
          }
          var confState = st && st['features/base/conference'];
          var activeConf = (confState && confState.conference) || (window.APP.conference && window.APP.conference._room) || null;
          if (activeConf && (lastBroadcastAvatar !== targetAvatarUrl || lastBroadcastConf !== activeConf)) {
            if (window.APP.conference && typeof window.APP.conference.changeLocalAvatarUrl === 'function') {
              window.APP.conference.changeLocalAvatarUrl(targetAvatarUrl);
            }
            if (typeof activeConf.sendCommand === 'function') {
              activeConf.sendCommand('avatar-url', { value: targetAvatarUrl });
            }
            lastBroadcastAvatar = targetAvatarUrl;
            lastBroadcastConf = activeConf;
          }
        }
      } catch (_e) {}
    }

    function runAll() {
      guardWelcomeRedirect();
      applyBrand();
      syncConferenceTimer();
      cleanTopSubjectBar();
      syncUserAvatar();
    }

    bootstrapAvatarFromHashOrPortal();
    measureServerSkew();
    window.addEventListener('DOMContentLoaded', runAll);
    setInterval(function () {
      guardWelcomeRedirect();
      syncConferenceTimer();
      syncUserAvatar();
    }, 500);
    new MutationObserver(runAll).observe(document.documentElement, { childList: true, subtree: true });
  })();
</script>
STARMEET_HEAD_JS

  cat > "${INSTALL_DIR}/branding/admin.html" <<EOF
<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${APP_NAME} — پنل مدیریت</title>
  <link rel="icon" type="image/x-icon" href="../favicon.ico" />
  <style>
    :root { --primary: ${PRIMARY_COLOR}; }
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#0B1120; color:#F8FAFC; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
    .card { width:100%; max-width:640px; background:#111827; border:1px solid #1F2937; border-radius:16px; padding:28px; }
    .head { display:flex; align-items:center; gap:14px; margin-bottom:20px; }
    .head img { width:48px; height:48px; border-radius:12px; object-fit:contain; background:rgba(255,255,255,0.06); padding:4px; }
    h1 { margin:0; font-size:20px; }
    p { margin:4px 0 0; color:#94A3B8; font-size:13px; }
    .row { display:flex; gap:8px; margin:18px 0; }
    input { flex:1; padding:10px 14px; border-radius:10px; border:1px solid #334155; background:#0F172A; color:#F8FAFC; font-size:14px; }
    button, a.btn { padding:10px 16px; border-radius:10px; border:0; background:var(--primary); color:#fff; font-weight:600; font-size:13px; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; justify-content:center; }
    .meta { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-top:16px; padding-top:16px; border-top:1px solid #1F2937; font-size:12px; color:#CBD5E1; }
    code { font-family: monospace; background:#0F172A; padding:2px 6px; border-radius:6px; color:#93C5FD; direction:ltr; display:inline-block; }
  </style>
</head>
<body>
  <main class="card">
    <div class="head">
      <img src="../images/logo-192.png" alt="${APP_NAME}" />
      <div>
        <h1>پنل مدیریت ${APP_NAME}</h1>
        <p>${WELCOME_SUBTITLE}</p>
      </div>
    </div>
    <div class="row">
      <input id="room" type="text" placeholder="نام اتاق جدید (مثلاً team-sync)..." value="admin-room" />
      <button onclick="openRoom()">ساخت و ورود به جلسه</button>
    </div>
    <div class="row">
      <a class="btn" href="../">صفحه اصلی ${APP_NAME}</a>
      <button style="background:#1E293B" onclick="copyInvite()">کپی لینک دعوت</button>
    </div>
    <div class="meta">
      <div>آدرس اصلی: <code>${public_url}</code></div>
      <div>پورت‌ها: <code>${HTTP_PORT} / ${HTTPS_PORT}</code></div>
      <div>پورت مدیا: <code>${JVB_PORT}/udp</code></div>
      <div>مدیریت سرور: <code>starmeet</code></div>
    </div>
  </main>
  <script>
    function getRoomUrl() {
      var name = (document.getElementById('room').value || 'meeting').trim().replace(/\s+/g, '-');
      return window.location.origin + '/' + encodeURIComponent(name);
    }
    function openRoom() { window.location.href = getRoomUrl(); }
    function copyInvite() {
      navigator.clipboard.writeText(getRoomUrl()).then(function () { alert('لینک دعوت کپی شد: ' + getRoomUrl()); });
    }
  </script>
</body>
</html>
EOF

  ok "Branding, favicon, title, and admin panel applied."
}

configure_firewall_and_backup() {
  if [[ "${ENABLE_UFW_YN,,}" == "y" ]] && command -v ufw >/dev/null 2>&1; then
    info "Configuring UFW firewall rules for ports ${HTTP_PORT}/tcp, ${HTTPS_PORT}/tcp, ${JVB_PORT}/udp..."
    ufw allow "${HTTP_PORT}/tcp" comment "StarMeet HTTP" >/dev/null || true
    ufw allow "${HTTPS_PORT}/tcp" comment "StarMeet HTTPS" >/dev/null || true
    ufw allow "${JVB_PORT}/udp" comment "StarMeet JVB Media" >/dev/null || true
    ufw allow "${PORTAL_PORT:-${DEFAULT_PORTAL_PORT}}/tcp" comment "StarMeet Local Portal" >/dev/null || true
    ok "Firewall ports opened."
  fi

  if [[ "${ENABLE_BACKUP_YN,,}" == "y" ]]; then
    info "Scheduling daily 03:30 backup cron job..."
    (crontab -l 2>/dev/null | grep -v "starmeet/scripts/backup.sh"; echo "30 3 * * * /opt/starmeet/scripts/backup.sh >/var/log/starmeet-backup.log 2>&1") | crontab -
    ok "Daily backup scheduled."
  fi
}

install_cli_and_start() {
  info "Installing global CLI command at ${BIN_PATH}..."
  ln -sf "${INSTALL_DIR}/bin/starmeet" "${BIN_PATH}"
  chmod +x "${BIN_PATH}"

  info "Initializing local SQLite database storage..."
  if [[ -f "${INSTALL_DIR}/scripts/init-db.sh" ]]; then
    chmod +x "${INSTALL_DIR}/scripts/init-db.sh"
    STARMEET_DIR="${INSTALL_DIR}" bash "${INSTALL_DIR}/scripts/init-db.sh" init
  else
    mkdir -p "${INSTALL_DIR}/data/avatars"
    chmod 755 "${INSTALL_DIR}/data/avatars" 2>/dev/null || true
  fi

  info "Building Neo-Brutalism local portal & starting Jitsi Meet containers..."
  cd "${INSTALL_DIR}"
  docker compose pull --quiet || true
  docker compose up -d --build

  if [[ "${ENABLE_AUTH_YN,,}" == "y" ]]; then
    printf "\n"
    info "Host Authentication is enabled. Create your first moderator account:"
    prompt_value "Moderator Username" "admin" MOD_USER
    printf "Moderator Password: "
    if [[ -r /dev/tty ]]; then
      read -rs MOD_PASS </dev/tty || true
    else
      read -rs MOD_PASS || true
    fi
    printf "\n"
    if [[ -n "${MOD_PASS}" ]]; then
      sleep 3
      "${BIN_PATH}" user add "${MOD_USER}" "${MOD_PASS}" || warn "Run 'starmeet user add ${MOD_USER}' once Prosody finishes starting."
    fi
  fi

  # Generate ready-to-use per-port Nginx reverse proxy config & display Complete Connection Guide
  STARMEET_DIR="${INSTALL_DIR}" bash "${INSTALL_DIR}/bin/starmeet" rebuild-branding >/dev/null 2>&1 || true

  printf "\n${C_GREEN}${C_BOLD}============================================================${C_RESET}\n"
  printf "${C_GREEN}${C_BOLD}  ${APP_NAME} is now live! Full Connection Guide below:${C_RESET}\n"
  printf "${C_GREEN}${C_BOLD}============================================================${C_RESET}\n"
  STARMEET_DIR="${INSTALL_DIR}" bash "${INSTALL_DIR}/bin/starmeet" links || true
  printf "  CLI Menu:       Run 'starmeet' anytime (or 'starmeet guide' for Nginx/Caddy/NPM configs)\n\n"
}

main() {
  require_root
  install_dependencies
  sync_repository
  collect_configuration
  generate_secrets_and_env
  apply_branding_and_logo
  configure_firewall_and_backup
  install_cli_and_start
}

main "$@"
