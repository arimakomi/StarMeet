import { deriveBrandPalette, normalizeHex } from './colorUtils';
import { generatePortalRepoFiles } from './portalGenerator';
import type { RepoFile, StarMeetConfig, ValidationErrors } from './types';

export function sanitizeShellSingleQuote(value: string): string {
  return value.replace(/'/g, "'\\''");
}

export function sanitizeEnvValue(value: string): string {
  return value.replace(/[\r\n`$\\"]/g, '').trim();
}

export function sanitizeJsString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, ' ')
    .trim();
}

export function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function normalizeProxyPath(raw: string | undefined, fallback: string): string {
  const s = (raw ?? '').trim();
  if (!s) return fallback;
  if (s.toLowerCase() === 'none' || s === '-') return '';
  if (s === '/') return '/';
  const cleaned = '/' + s.replace(/^\/+|\/+$/g, '');
  return cleaned === '/' ? '/' : cleaned;
}

export function resolveProxyPaths(config: StarMeetConfig) {
  return {
    portal: normalizeProxyPath(config.proxyPaths?.portal, '/'),
    https: normalizeProxyPath(config.proxyPaths?.https, '/meet'),
    http: normalizeProxyPath(config.proxyPaths?.http, '/http'),
    jvb: normalizeProxyPath(config.proxyPaths?.jvb, '/colibri-ws'),
  };
}

export function isValidDomainOrIp(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 253) return false;
  if (trimmed === 'localhost') return true;
  // IPv4 check
  const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (ipv4.test(trimmed)) {
    return trimmed.split('.').every((octet) => Number(octet) >= 0 && Number(octet) <= 255);
  }
  // Hostname check
  const hostname = /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;
  return hostname.test(trimmed);
}

export function validateConfig(config: StarMeetConfig): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!config.appName.trim()) {
    errors.appName = 'نام سرویس جلسه نمی‌تواند خالی باشد.';
  } else if (config.appName.trim().length > 48) {
    errors.appName = 'نام سرویس نباید بیشتر از ۴۸ کاراکتر باشد.';
  }

  if (!normalizeHex(config.primaryColor)) {
    errors.primaryColor = 'کد رنگ هگز معتبر نیست (مثال: #2563EB).';
  }

  if (!isValidDomainOrIp(config.domain)) {
    errors.domain = 'دامنه یا آدرس IP معتبر وارد کنید (مثال: meet.example.com یا 185.10.20.30).';
  }

  if (!isValidPort(config.httpPort)) {
    errors.httpPort = 'پورت HTTP باید عددی بین 1 تا 65535 باشد.';
  }

  if (!isValidPort(config.httpsPort)) {
    errors.httpsPort = 'پورت HTTPS باید عددی بین 1 تا 65535 باشد.';
  }

  if (!isValidPort(config.jvbPort)) {
    errors.jvbPort = 'پورت مدیای JVB (UDP) باید بین 1024 تا 65535 باشد.';
  } else if (config.jvbPort < 1024) {
    errors.jvbPort = 'برای پورت UDP مدیای JVB عددی بزرگ‌تر از 1024 پیشنهاد می‌شود (پیش‌فرض 10000).';
  }

  if (
    isValidPort(config.httpPort) &&
    isValidPort(config.httpsPort) &&
    config.httpPort === config.httpsPort
  ) {
    errors.httpsPort = 'پورت HTTPS نمی‌تواند با پورت HTTP یکسان باشد.';
  }

  if (
    config.logoUrl.trim() &&
    !/^(https?:\/\/|\/|\.\/|data:image\/)/i.test(config.logoUrl.trim())
  ) {
    errors.logoUrl = 'آدرس لوگو باید با https://، http:// یا مسیر محلی / شروع شود.';
  }

  if (
    config.sslMode === 'letsencrypt' &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.adminEmail.trim())
  ) {
    errors.adminEmail = 'برای صدور گواهی Let’s Encrypt یک ایمیل معتبر لازم است.';
  }

  return errors;
}

export function hasValidationErrors(errors: ValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function getPublicMeetUrl(config: StarMeetConfig): string {
  const domain = config.domain.trim() || 'meet.example.com';
  if (config.sslMode === 'reverse-proxy' || config.httpsPort === 443) {
    return `https://${domain}`;
  }
  return `https://${domain}:${config.httpsPort}`;
}

export function buildDefaultLogoSvg(appName: string, primaryHex: string): string {
  const palette = deriveBrandPalette(primaryHex);
  const safeTitle = sanitizeJsString(appName || 'StarMeet');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="${safeTitle}">
  <defs>
    <linearGradient id="sm-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.base}" />
      <stop offset="100%" stop-color="${palette.active}" />
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="28" fill="url(#sm-bg)" />
  <path d="M64 26L73.5 52.5L100 62L73.5 71.5L64 98L54.5 71.5L28 62L54.5 52.5Z" fill="${palette.textOnPrimary}" />
  <circle cx="92" cy="36" r="6" fill="${palette.textOnPrimary}" fill-opacity="0.72" />
</svg>
`;
}

export function buildJitsiNeoBrutalismCssBody(includeRtlFont = true): string {
  const fontBlock = includeRtlFont
    ? `html, body, button, input, textarea, select, option {
  font-family: 'Vazirmatn', system-ui, -apple-system, sans-serif !important;
}
`
    : '';

  return `${fontBlock}:root {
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
`;
}

export function buildJitsiHeadScript(): string {
  return `<script>
  (function () {
    var brand = window.__STARMEET_BRAND__ || { name: 'StarMeet', sub: '', portalPath: '/', meetPath: '', portalPort: 3080 };
    var brandName = brand.name || 'StarMeet';
    var brandSub = brand.sub || '';
    var brandPortalPath = (brand.portalPath && brand.portalPath !== '/')
      ? '/' + String(brand.portalPath).replace(/^\\/+|\\/+$/g, '')
      : '';
    var brandMeetPath = (brand.meetPath && brand.meetPath !== '/')
      ? '/' + String(brand.meetPath).replace(/^\\/+|\\/+$/g, '')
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
      var base = getPortalBaseUrl().replace(/\\/+$/, '');
      if (!blockedDirect) return base + '/';
      return base + '/?blocked=direct';
    }

    function extractRoomInfo() {
      var rawPath = (window.location.pathname || '/').replace(/\\/+$/, '') || '/';
      if (rawPath === '/' || (brandMeetPath && rawPath === brandMeetPath)) {
        return { isRoot: true, slug: '' };
      }
      var rel = rawPath;
      if (brandMeetPath && rawPath.indexOf(brandMeetPath + '/') === 0) {
        rel = rawPath.slice(brandMeetPath.length);
      }
      if (/^\\/(admin|static|about|libs|css|images|fonts|lang|sounds)(\\/|$)/i.test(rel) || rel.indexOf('.') !== -1) {
        return { isRoot: false, slug: '' };
      }
      var seg = rel.replace(/^\\/+/, '').split('/')[0] || '';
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
    var TIMER_RE = /^-?[0-9\\u06F0-\\u06F9\\u0660-\\u0669]{1,2}:[0-9\\u06F0-\\u06F9\\u0660-\\u0669]{2}(?::[0-9\\u06F0-\\u06F9\\u0660-\\u0669]{2})?$/;

    function toAsciiDigits(str) {
      return String(str || '')
        .replace(/[\\u06F0-\\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
        .replace(/[\\u0660-\\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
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
</script>`;
}

function generateInstallSh(config: StarMeetConfig): string {
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  const palette = deriveBrandPalette(config.primaryColor);
  const defaultApp = sanitizeShellSingleQuote(config.appName.trim() || 'StarMeet');
  const defaultSub = sanitizeShellSingleQuote(config.welcomeSubtitle.trim());
  const defaultLogo = sanitizeShellSingleQuote(config.logoUrl.trim());
  const defaultDomain = sanitizeShellSingleQuote(config.domain.trim() || 'meet.example.com');
  const defaultEmail = sanitizeShellSingleQuote(config.adminEmail.trim() || 'admin@example.com');

  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet — Custom Jitsi Meet Automated Installer
# Repository: https://github.com/${repoFull}
# ==============================================================================
set -euo pipefail

REPO_URL="https://github.com/${repoFull}.git"
INSTALL_DIR="/opt/starmeet"
BIN_PATH="/usr/local/bin/starmeet"

# Default presets from repository configuration
DEFAULT_APP_NAME='${defaultApp}'
DEFAULT_SUBTITLE='${defaultSub}'
DEFAULT_LOGO_URL='${defaultLogo}'
DEFAULT_PRIMARY_COLOR='${palette.base}'
DEFAULT_THEME_MODE='${config.themeMode}'
DEFAULT_LANG='${config.defaultLanguage}'
DEFAULT_DOMAIN='${defaultDomain}'
DEFAULT_HTTP_PORT='${config.httpPort}'
DEFAULT_HTTPS_PORT='${config.httpsPort}'
DEFAULT_JVB_PORT='${config.jvbPort}'
DEFAULT_PORTAL_PORT='${config.portalPort || 3080}'
DEFAULT_SSL_MODE='${config.sslMode}'
DEFAULT_ADMIN_EMAIL='${defaultEmail}'
DEFAULT_TZ='${sanitizeShellSingleQuote(config.timezone)}'
DEFAULT_AUTH='${config.features.enableAuth ? 'y' : 'n'}'
DEFAULT_LOBBY='${config.features.enableLobby ? 'y' : 'n'}'
DEFAULT_RECORDING='${config.features.enableRecording ? 'y' : 'n'}'
DEFAULT_UFW='${config.features.enableFirewallUfw ? 'y' : 'n'}'
DEFAULT_BACKUP='${config.features.enableAutoBackup ? 'y' : 'n'}'

# Colors
C_RESET='\\033[0m'
C_BOLD='\\033[1m'
C_BLUE='\\033[0;34m'
C_GREEN='\\033[0;32m'
C_AMBER='\\033[0;33m'
C_RED='\\033[0;31m'

info()  { printf "\${C_BLUE}[StarMeet]\${C_RESET} %s\\n" "$1"; }
ok()    { printf "\${C_GREEN}[OK]\${C_RESET} %s\\n" "$1"; }
warn()  { printf "\${C_AMBER}[WARN]\${C_RESET} %s\\n" "$1"; }
fail()  { printf "\${C_RED}[ERROR]\${C_RESET} %s\\n" "$1" >&2; exit 1; }

require_root() {
  if [[ "\${EUID}" -ne 0 ]]; then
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
    info "Installing from local repository directory into \${INSTALL_DIR}..."
    mkdir -p "\${INSTALL_DIR}"
    cp -a . "\${INSTALL_DIR}/"
  else
    if [[ -d "\${INSTALL_DIR}/.git" ]]; then
      info "Updating existing StarMeet repository in \${INSTALL_DIR}..."
      git -C "\${INSTALL_DIR}" pull --ff-only
    else
      info "Cloning https://github.com/${repoFull} into \${INSTALL_DIR}..."
      git clone --depth 1 "\${REPO_URL}" "\${INSTALL_DIR}"
    fi
  fi
  chmod +x "\${INSTALL_DIR}/install.sh" "\${INSTALL_DIR}/uninstall.sh" "\${INSTALL_DIR}/bin/starmeet" "\${INSTALL_DIR}/scripts/"*.sh
}

prompt_value() {
  local label="$1"
  local default_val="$2"
  local var_name="$3"
  local input=""
  printf "\${C_BOLD}%s\${C_RESET} [%s]: " "\${label}" "\${default_val}"
  if [[ -r /dev/tty ]]; then
    read -r input </dev/tty || true
  else
    read -r input || true
  fi
  if [[ -z "\${input}" ]]; then
    printf -v "\${var_name}" '%s' "\${default_val}"
  else
    printf -v "\${var_name}" '%s' "\${input}"
  fi
}

validate_hex() {
  [[ "$1" =~ ^#?[0-9a-fA-F]{6}$ ]]
}

validate_port() {
  [[ "$1" =~ ^[0-9]+$ ]] && (( "$1" >= 1 && "$1" <= 65535 ))
}

collect_configuration() {
  printf "\\n\${C_BOLD}====================================================\${C_RESET}\\n"
  printf "\${C_BOLD}  StarMeet — Interactive Jitsi Meet Custom Setup\${C_RESET}\\n"
  printf "  Repo: https://github.com/${repoFull}\\n"
  printf "\${C_BOLD}====================================================\${C_RESET}\\n\\n"

  prompt_value "1) Meet / Brand Name (اسم میت)" "\${DEFAULT_APP_NAME}" APP_NAME
  prompt_value "2) Welcome Subtitle (توضیح صفحه ورود)" "\${DEFAULT_SUBTITLE}" WELCOME_SUBTITLE
  prompt_value "3) Logo URL or local file path (آدرس یا مسیر لوگو)" "\${DEFAULT_LOGO_URL}" LOGO_SOURCE

  printf "\\nPrimary Color Presets:\\n"
  printf "  1) #2563EB (Cobalt Blue)   2) #059669 (Emerald)   3) #0284C7 (Sky)\\n"
  printf "  4) #E11D48 (Rose)          5) #D97706 (Amber)     6) #4F46E5 (Indigo)\\n"
  while true; do
    prompt_value "4) Primary Color Hex or preset 1-6 (رنگ اصلی)" "\${DEFAULT_PRIMARY_COLOR}" COLOR_CHOICE
    case "\${COLOR_CHOICE}" in
      1) PRIMARY_COLOR="#2563EB"; break ;;
      2) PRIMARY_COLOR="#059669"; break ;;
      3) PRIMARY_COLOR="#0284C7"; break ;;
      4) PRIMARY_COLOR="#E11D48"; break ;;
      5) PRIMARY_COLOR="#D97706"; break ;;
      6) PRIMARY_COLOR="#4F46E5"; break ;;
      *)
        if validate_hex "\${COLOR_CHOICE}"; then
          PRIMARY_COLOR="#\${COLOR_CHOICE#\\#}"
          break
        fi
        warn "Invalid hex color. Please enter #RRGGBB or choose 1-6."
        ;;
    esac
  done

  detect_server_ip() {
    local ip=""
    ip="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || curl -fsS --max-time 4 https://ifconfig.me/ip 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
    ip="$(printf '%s' "\${ip}" | tr -d '[:space:]')"
    if [[ ! "\${ip}" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+$ ]]; then
      ip="127.0.0.1"
    fi
    printf '%s' "\${ip}"
  }

  normalize_proxy_path() {
    local raw="\${1:-}"
    local fallback="\${2:-/}"
    raw="$(printf '%s' "\${raw}" | tr -d '[:space:]')"
    if [[ -z "\${raw}" ]]; then
      printf '%s' "\${fallback}"
      return
    fi
    if [[ "\${raw,,}" == "none" || "\${raw}" == "-" ]]; then
      printf ''
      return
    fi
    if [[ "\${raw}" == "/" ]]; then
      printf '/'
      return
    fi
    raw="/\${raw#/}"
    raw="\${raw%/}"
    printf '%s' "\${raw:-/}"
  }

  DETECTED_IP="$(detect_server_ip)"
  info "Auto-detected Server Public IP: \${DETECTED_IP}"

  prompt_value "5) Theme Mode [dark/light]" "\${DEFAULT_THEME_MODE}" THEME_MODE
  prompt_value "6) Default UI Language [fa/en]" "\${DEFAULT_LANG}" DEFAULT_LANG_VAL
  prompt_value "7) Server Public IP (آی‌پی سرور — تشخیص خودکار؛ برای تایید Enter بزنید)" "\${DETECTED_IP}" SERVER_IP

  prompt_value "8) Do you want to reverse-proxy StarMeet behind a domain? [y/n] (می‌خواهید روی دامنه پروکسی کنید؟ y=بله / n=خیر، فقط آی‌پی)" "n" USE_PROXY_YN
  REDIRECT_DOMAIN=""
  PORTAL_PROXY_PATH="/"
  HTTPS_PROXY_PATH="/meet"
  HTTP_PROXY_PATH="/http"
  JVB_PROXY_PATH="/colibri-ws"

  if [[ "\${USE_PROXY_YN,,}" == "y" || "\${USE_PROXY_YN,,}" == "yes" ]]; then
    while true; do
      prompt_value "9) Proxied Domain (دامنه‌ای که به این سرور پروکسی شده، مثلاً meet.starly.me)" "" REDIRECT_DOMAIN
      REDIRECT_DOMAIN="\${REDIRECT_DOMAIN#https://}"
      REDIRECT_DOMAIN="\${REDIRECT_DOMAIN#http://}"
      REDIRECT_DOMAIN="\${REDIRECT_DOMAIN%%/}"
      [[ -n "\${REDIRECT_DOMAIN}" ]] && break
      warn "Proxied domain cannot be empty when proxy mode is enabled."
    done
    SSL_MODE="reverse-proxy"

    printf "\\n\${C_BOLD}  [ Per-Port Proxy Paths on https://\${REDIRECT_DOMAIN} ]\${C_RESET}\\n"
    printf "  Assign a distinct URL path for each port on your single domain (or type 'none' to skip HTTP):\\n"
    prompt_value "  9a) Portal Panel Proxy Path (مسیر پنل و صفحه اصلی، مثلاً / یا /portal)" "/" PORTAL_PROXY_PATH
    PORTAL_PROXY_PATH="$(normalize_proxy_path "\${PORTAL_PROXY_PATH}" "/")"

    local default_https_path="/meet"
    [[ "\${PORTAL_PROXY_PATH}" != "/" ]] && default_https_path="/"
    while true; do
      prompt_value "  9b) Meet HTTPS Proxy Path (مسیر اتاق‌های جلسه، مثلاً /meet)" "\${default_https_path}" HTTPS_PROXY_PATH
      HTTPS_PROXY_PATH="$(normalize_proxy_path "\${HTTPS_PROXY_PATH}" "\${default_https_path}")"
      if [[ -n "\${HTTPS_PROXY_PATH}" && "\${HTTPS_PROXY_PATH}" != "\${PORTAL_PROXY_PATH}" ]]; then
        break
      fi
      warn "Meet HTTPS path cannot be empty or identical to Portal path ('\${PORTAL_PROXY_PATH}') on the same domain."
    done

    prompt_value "  9c) HTTP Port Proxy Path (مسیر پورت HTTP یا none برای غیرفعال)" "/http" HTTP_PROXY_PATH
    HTTP_PROXY_PATH="$(normalize_proxy_path "\${HTTP_PROXY_PATH}" "/http")"

    prompt_value "  9d) JVB Media WebSocket Proxy Path (مسیر وب‌سوکت مدیا؛ UDP مستقیم روی IP است)" "/colibri-ws" JVB_PROXY_PATH
    JVB_PROXY_PATH="$(normalize_proxy_path "\${JVB_PROXY_PATH}" "/colibri-ws")"
  else
    SSL_MODE="self-signed"
  fi

  while true; do
    prompt_value "10) Custom HTTP Port (پورت HTTP)" "\${DEFAULT_HTTP_PORT}" HTTP_PORT
    validate_port "\${HTTP_PORT}" && break
    warn "Invalid port number (1-65535)."
  done

  while true; do
    prompt_value "11) Custom HTTPS Port (پورت HTTPS)" "\${DEFAULT_HTTPS_PORT}" HTTPS_PORT
    if validate_port "\${HTTPS_PORT}" && [[ "\${HTTPS_PORT}" != "\${HTTP_PORT}" ]]; then
      break
    fi
    warn "Invalid HTTPS port or same as HTTP port."
  done

  while true; do
    prompt_value "12) JVB Media UDP Port (پورت مدیا UDP)" "\${DEFAULT_JVB_PORT}" JVB_PORT
    validate_port "\${JVB_PORT}" && break
    warn "Invalid UDP port."
  done

  while true; do
    prompt_value "13) Portal Panel Port (پورت پنل و صفحه اصلی)" "\${DEFAULT_PORTAL_PORT}" PORTAL_PORT
    if validate_port "\${PORTAL_PORT}" && [[ "\${PORTAL_PORT}" != "\${HTTP_PORT}" && "\${PORTAL_PORT}" != "\${HTTPS_PORT}" ]]; then
      break
    fi
    warn "Invalid Portal port or duplicates HTTP/HTTPS port."
  done

  prompt_value "14) Require separate Prosody host login inside Jitsi? [y/n] (recommended: n when using StarMeet Portal)" "n" ENABLE_AUTH_YN
  prompt_value "15) Enable Waiting Room Lobby? [y/n]" "\${DEFAULT_LOBBY}" ENABLE_LOBBY_YN
  if [[ -n "\${REDIRECT_DOMAIN}" ]]; then
    prompt_value "16) SSL Mode for Proxied Domain [reverse-proxy/letsencrypt/self-signed]" "reverse-proxy" SSL_MODE
  fi
  if [[ "\${SSL_MODE}" == "letsencrypt" && -n "\${REDIRECT_DOMAIN}" ]]; then
    prompt_value "17) Admin Email for Let's Encrypt" "\${DEFAULT_ADMIN_EMAIL}" ADMIN_EMAIL
  else
    ADMIN_EMAIL="\${DEFAULT_ADMIN_EMAIL}"
  fi
  prompt_value "18) Configure UFW Firewall automatically for ALL ports? [y/n]" "\${DEFAULT_UFW}" ENABLE_UFW_YN
  prompt_value "19) Enable daily scheduled backup? [y/n]" "\${DEFAULT_BACKUP}" ENABLE_BACKUP_YN
}

generate_secrets_and_env() {
  info "Generating cryptographic secrets and writing \${INSTALL_DIR}/.env..."
  local jicofo_auth_pass jvb_auth_pass jigasi_pass jibri_pass
  jicofo_auth_pass="$(openssl rand -hex 16)"
  jvb_auth_pass="$(openssl rand -hex 16)"
  jigasi_pass="$(openssl rand -hex 16)"
  jibri_pass="$(openssl rand -hex 16)"

  local enable_auth="0"
  local enable_guests="1"
  if [[ "\${ENABLE_AUTH_YN,,}" == "y" ]]; then
    enable_auth="1"
    enable_guests="1"
  fi

  local enable_lobby="0"
  [[ "\${ENABLE_LOBBY_YN,,}" == "y" ]] && enable_lobby="1"

  local enable_le="0"
  [[ "\${SSL_MODE}" == "letsencrypt" && -n "\${REDIRECT_DOMAIN}" ]] && enable_le="1"

  # Run all services on SERVER_IP; if proxied behind REDIRECT_DOMAIN, expose clean HTTPS domain + path URL
  local https_path_suffix=""
  if [[ -n "\${HTTPS_PROXY_PATH:-}" && "\${HTTPS_PROXY_PATH}" != "/" ]]; then
    https_path_suffix="\${HTTPS_PROXY_PATH}"
  fi
  local public_url="https://\${SERVER_IP}:\${HTTPS_PORT}"
  if [[ -n "\${REDIRECT_DOMAIN}" ]]; then
    if [[ "\${SSL_MODE}" == "reverse-proxy" || "\${HTTPS_PORT}" == "443" ]]; then
      public_url="https://\${REDIRECT_DOMAIN}\${https_path_suffix}"
    else
      public_url="https://\${REDIRECT_DOMAIN}:\${HTTPS_PORT}\${https_path_suffix}"
    fi
  elif [[ "\${HTTPS_PORT}" == "443" ]]; then
    public_url="https://\${SERVER_IP}"
  fi

  mkdir -p "\${INSTALL_DIR}/config"/{web,transcripts,prosody/config,prosody/prosody-plugins-custom,jicofo,jvb,jibri}
  mkdir -p "\${INSTALL_DIR}/branding/assets" "\${INSTALL_DIR}/backups" "\${INSTALL_DIR}/nginx"

  cat > "\${INSTALL_DIR}/.env" <<EOF
# Generated by StarMeet Installer (https://github.com/${repoFull})
CONFIG=\${INSTALL_DIR}/config
STARMEET_APP_NAME="\${APP_NAME}"
STARMEET_SUBTITLE="\${WELCOME_SUBTITLE}"
STARMEET_PRIMARY_COLOR="\${PRIMARY_COLOR}"
STARMEET_THEME_MODE="\${THEME_MODE}"
STARMEET_DEFAULT_LANG="\${DEFAULT_LANG_VAL}"
STARMEET_LOGO_SOURCE="\${LOGO_SOURCE}"
STARMEET_SSL_MODE="\${SSL_MODE}"
STARMEET_REDIRECT_DOMAIN="\${REDIRECT_DOMAIN}"

# Per-port reverse proxy paths on a single domain
PORTAL_PROXY_PATH="\${PORTAL_PROXY_PATH:-/}"
HTTPS_PROXY_PATH="\${HTTPS_PROXY_PATH:-/meet}"
HTTP_PROXY_PATH="\${HTTP_PROXY_PATH:-/http}"
JVB_PROXY_PATH="\${JVB_PROXY_PATH:-/colibri-ws}"

SERVER_IP=\${SERVER_IP}
HTTP_PORT=\${HTTP_PORT}
HTTPS_PORT=\${HTTPS_PORT}
JVB_PORT=\${JVB_PORT}
PORTAL_PORT=\${PORTAL_PORT:-\${DEFAULT_PORTAL_PORT}}
STARMEET_DB_PATH=/data/starmeet.db
TZ=\${DEFAULT_TZ}
PUBLIC_URL=\${public_url}
DOCKER_HOST_ADDRESS=\${SERVER_IP}

ENABLE_AUTH=\${enable_auth}
ENABLE_GUESTS=\${enable_guests}
ENABLE_XMPP_WEBSOCKET=1
ENABLE_COLIBRI_WEBSOCKET=1
AUTH_TYPE=internal
ENABLE_LOBBY=\${enable_lobby}
ENABLE_LETSENCRYPT=\${enable_le}
LETSENCRYPT_DOMAIN=\${REDIRECT_DOMAIN:-\${SERVER_IP}}
LETSENCRYPT_EMAIL=\${ADMIN_EMAIL}
ENABLE_HTTP_REDIRECT=1

JICOFO_AUTH_PASSWORD=\${jicofo_auth_pass}
JVB_AUTH_PASSWORD=\${jvb_auth_pass}
JIGASI_XMPP_PASSWORD=\${jigasi_pass}
JIBRI_RECORDER_PASSWORD=\${jibri_pass}
JIBRI_XMPP_PASSWORD=\${jibri_pass}
EOF

  chmod 600 "\${INSTALL_DIR}/.env"
  ok "Environment configuration saved to \${INSTALL_DIR}/.env"
}

apply_branding_and_logo() {
  info "Processing logo and auto-resizing all Jitsi Meet asset dimensions..."
  bash "\${INSTALL_DIR}/scripts/resize-logo.sh" \\
    "\${LOGO_SOURCE}" \\
    "\${INSTALL_DIR}/branding/assets" \\
    "\${PRIMARY_COLOR}" \\
    "\${APP_NAME}"

  local https_path_suffix=""
  if [[ -n "\${HTTPS_PROXY_PATH:-}" && "\${HTTPS_PROXY_PATH}" != "/" ]]; then
    https_path_suffix="\${HTTPS_PROXY_PATH}"
  fi
  local public_url="https://\${SERVER_IP}:\${HTTPS_PORT}"
  if [[ -n "\${REDIRECT_DOMAIN}" ]]; then
    if [[ "\${SSL_MODE}" == "reverse-proxy" || "\${HTTPS_PORT}" == "443" ]]; then
      public_url="https://\${REDIRECT_DOMAIN}\${https_path_suffix}"
    else
      public_url="https://\${REDIRECT_DOMAIN}:\${HTTPS_PORT}\${https_path_suffix}"
    fi
  elif [[ "\${HTTPS_PORT}" == "443" ]]; then
    public_url="https://\${SERVER_IP}"
  fi

  local bg_color="#0F172A"
  local card_color="#111827"
  local text_color="#F8FAFC"
  if [[ "\${THEME_MODE}" == "light" ]]; then
    bg_color="#F8FAFC"
    card_color="#FFFFFF"
    text_color="#0F172A"
  fi

  local safe_app_js="\${APP_NAME//\\'/\\\\\\'}"
  local safe_sub_js="\${WELCOME_SUBTITLE//\\'/\\\\\\'}"
  local lobby_bool="false"
  [[ "\${ENABLE_LOBBY_YN,,}" == "y" ]] && lobby_bool="true"

  info "Writing custom Jitsi Meet branding files for '\${APP_NAME}' (\${PRIMARY_COLOR})..."
  cat > "\${INSTALL_DIR}/branding/custom-interface_config.js" <<EOF
interfaceConfig.APP_NAME = '\${safe_app_js}';
interfaceConfig.NATIVE_APP_NAME = '\${safe_app_js}';
interfaceConfig.PROVIDER_NAME = '\${safe_app_js}';
interfaceConfig.DEFAULT_BACKGROUND = '\${bg_color}';
interfaceConfig.DEFAULT_WELCOME_PAGE_LOGO_URL = 'images/watermark.png';
interfaceConfig.DEFAULT_LOGO_URL = 'images/watermark.png';
interfaceConfig.JITSI_WATERMARK_LINK = '\${public_url}';
interfaceConfig.BRAND_WATERMARK_LINK = '\${public_url}';
interfaceConfig.SHOW_JITSI_WATERMARK = false;
interfaceConfig.SHOW_WATERMARK_FOR_GUESTS = true;
interfaceConfig.SHOW_BRAND_WATERMARK = true;
interfaceConfig.SHOW_POWERED_BY = false;
interfaceConfig.SHOW_PROMOTIONAL_CLOSE_PAGE = false;
interfaceConfig.MOBILE_APP_PROMO = false;
EOF

  cat > "\${INSTALL_DIR}/branding/custom-config.js" <<EOF
config.defaultLanguage = '\${DEFAULT_LANG_VAL}';
if (!config.subject) {
  config.subject = '\${safe_app_js}';
}
// Dynamically bind BOSH & XMPP WebSocket to active browser origin & optional subpath proxy
if (typeof window !== 'undefined' && window.location) {
  var _smOrigin = window.location.origin;
  var _smWsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  var _smProxyPath = '\${https_path_suffix}';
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
config.lobby = { autoKnock: \${lobby_bool}, enableChat: \${lobby_bool} };
config.hideConferenceTimer = false;
config.conferenceInfo = { alwaysVisible: ['recording'], autoHide: ['subject', 'conference-timer'] };
config.analytics = { disabled: true };
EOF

  cat > "\${INSTALL_DIR}/branding/custom.css" <<EOF
@import url('https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&display=swap');
:root {
  --starmeet-primary: \${PRIMARY_COLOR};
}
EOF
  cat >> "\${INSTALL_DIR}/branding/custom.css" <<'STARMEET_CUSTOM_CSS'
${buildJitsiNeoBrutalismCssBody(true)}STARMEET_CUSTOM_CSS

  cat > "\${INSTALL_DIR}/branding/title.html" <<EOF
<title>\${APP_NAME}</title>
<meta property="og:title" content="\${APP_NAME}" />
<meta property="og:description" content="\${WELCOME_SUBTITLE}" />
<meta property="og:image" content="images/og-preview.png" />
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
EOF

  cat > "\${INSTALL_DIR}/branding/head.html" <<EOF
<title>\${APP_NAME}</title>
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
<link rel="stylesheet" href="css/custom.css?v=nb10" />
<script>window.__STARMEET_BRAND__ = { name: '\${safe_app_js}', sub: '\${safe_sub_js}', portalPath: '\${PORTAL_PROXY_PATH:-/}', meetPath: '\${https_path_suffix}', portalPort: \${PORTAL_PORT:-3080} };</script>
EOF
  cat >> "\${INSTALL_DIR}/branding/head.html" <<'STARMEET_HEAD_JS'
${buildJitsiHeadScript()}
STARMEET_HEAD_JS

  cat > "\${INSTALL_DIR}/branding/admin.html" <<EOF
<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>\${APP_NAME} — پنل مدیریت</title>
  <link rel="icon" type="image/x-icon" href="../favicon.ico" />
  <style>
    :root { --primary: \${PRIMARY_COLOR}; }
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
      <img src="../images/logo-192.png" alt="\${APP_NAME}" />
      <div>
        <h1>پنل مدیریت \${APP_NAME}</h1>
        <p>\${WELCOME_SUBTITLE}</p>
      </div>
    </div>
    <div class="row">
      <input id="room" type="text" placeholder="نام اتاق جدید (مثلاً team-sync)..." value="admin-room" />
      <button onclick="openRoom()">ساخت و ورود به جلسه</button>
    </div>
    <div class="row">
      <a class="btn" href="../">صفحه اصلی \${APP_NAME}</a>
      <button style="background:#1E293B" onclick="copyInvite()">کپی لینک دعوت</button>
    </div>
    <div class="meta">
      <div>آدرس اصلی: <code>\${public_url}</code></div>
      <div>پورت‌ها: <code>\${HTTP_PORT} / \${HTTPS_PORT}</code></div>
      <div>پورت مدیا: <code>\${JVB_PORT}/udp</code></div>
      <div>مدیریت سرور: <code>starmeet</code></div>
    </div>
  </main>
  <script>
    function getRoomUrl() {
      var name = (document.getElementById('room').value || 'meeting').trim().replace(/\\s+/g, '-');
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
  if [[ "\${ENABLE_UFW_YN,,}" == "y" ]] && command -v ufw >/dev/null 2>&1; then
    info "Configuring UFW firewall rules for ports \${HTTP_PORT}/tcp, \${HTTPS_PORT}/tcp, \${JVB_PORT}/udp..."
    ufw allow "\${HTTP_PORT}/tcp" comment "StarMeet HTTP" >/dev/null || true
    ufw allow "\${HTTPS_PORT}/tcp" comment "StarMeet HTTPS" >/dev/null || true
    ufw allow "\${JVB_PORT}/udp" comment "StarMeet JVB Media" >/dev/null || true
    ufw allow "\${PORTAL_PORT:-\${DEFAULT_PORTAL_PORT}}/tcp" comment "StarMeet Local Portal" >/dev/null || true
    ok "Firewall ports opened."
  fi

  if [[ "\${ENABLE_BACKUP_YN,,}" == "y" ]]; then
    info "Scheduling daily 03:30 backup cron job..."
    (crontab -l 2>/dev/null | grep -v "starmeet/scripts/backup.sh"; echo "30 3 * * * /opt/starmeet/scripts/backup.sh >/var/log/starmeet-backup.log 2>&1") | crontab -
    ok "Daily backup scheduled."
  fi
}

install_cli_and_start() {
  info "Installing global CLI command at \${BIN_PATH}..."
  ln -sf "\${INSTALL_DIR}/bin/starmeet" "\${BIN_PATH}"
  chmod +x "\${BIN_PATH}"

  info "Initializing local SQLite database storage..."
  if [[ -f "\${INSTALL_DIR}/scripts/init-db.sh" ]]; then
    chmod +x "\${INSTALL_DIR}/scripts/init-db.sh"
    STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/scripts/init-db.sh" init
  else
    mkdir -p "\${INSTALL_DIR}/data/avatars"
    chmod 755 "\${INSTALL_DIR}/data/avatars" 2>/dev/null || true
  fi

  info "Building Neo-Brutalism local portal & starting Jitsi Meet containers..."
  cd "\${INSTALL_DIR}"
  docker compose pull --quiet || true
  docker compose up -d --build

  if [[ "\${ENABLE_AUTH_YN,,}" == "y" ]]; then
    printf "\\n"
    info "Host Authentication is enabled. Create your first moderator account:"
    prompt_value "Moderator Username" "admin" MOD_USER
    printf "Moderator Password: "
    if [[ -r /dev/tty ]]; then
      read -rs MOD_PASS </dev/tty || true
    else
      read -rs MOD_PASS || true
    fi
    printf "\\n"
    if [[ -n "\${MOD_PASS}" ]]; then
      sleep 3
      "\${BIN_PATH}" user add "\${MOD_USER}" "\${MOD_PASS}" || warn "Run 'starmeet user add \${MOD_USER}' once Prosody finishes starting."
    fi
  fi

  # Generate ready-to-use per-port Nginx reverse proxy config & display Complete Connection Guide
  STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/bin/starmeet" rebuild-branding >/dev/null 2>&1 || true

  printf "\\n\${C_GREEN}\${C_BOLD}============================================================\${C_RESET}\\n"
  printf "\${C_GREEN}\${C_BOLD}  \${APP_NAME} is now live! Full Connection Guide below:\${C_RESET}\\n"
  printf "\${C_GREEN}\${C_BOLD}============================================================\${C_RESET}\\n"
  STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/bin/starmeet" links || true
  printf "  CLI Menu:       Run 'starmeet' anytime (or 'starmeet guide' for Nginx/Caddy/NPM configs)\\n\\n"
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
`;
}

function generateCliBin(config: StarMeetConfig): string {
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  return `#!/usr/bin/env bash
# ==============================================================================
# starmeet — Interactive Management Menu & CLI for Custom Jitsi Meet
# Repository: https://github.com/${repoFull}
# ==============================================================================
set -euo pipefail

INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"
ENV_FILE="\${INSTALL_DIR}/.env"
REPO_SLUG="${repoFull}"
REPO_BRANCH="\${STARMEET_BRANCH:-main}"

C_RESET='\\033[0m'
C_BOLD='\\033[1m'
C_DIM='\\033[2m'
C_CYAN='\\033[0;36m'
C_BLUE='\\033[0;34m'
C_GREEN='\\033[0;32m'
C_AMBER='\\033[0;33m'
C_RED='\\033[0;31m'

info() { printf "\${C_BLUE}[starmeet]\${C_RESET} %s\\n" "$1"; }
ok()   { printf "\${C_GREEN}[OK]\${C_RESET} %s\\n" "$1"; }
warn() { printf "\${C_AMBER}[WARN]\${C_RESET} %s\\n" "$1"; }
err()  { printf "\${C_RED}[ERR]\${C_RESET} %s\\n" "$1" >&2; return 1; }

load_env() {
  if [[ ! -f "\${ENV_FILE}" ]]; then
    printf "\${C_RED}[ERR]\${C_RESET} Configuration not found at \${ENV_FILE}. Run install.sh first.\\n" >&2
    exit 1
  fi
  # shellcheck disable=SC1090
  source "\${ENV_FILE}"
}

compose() {
  docker compose --project-directory "\${INSTALL_DIR}" -f "\${INSTALL_DIR}/docker-compose.yml" "$@"
}

read_tty() {
  local prompt="$1"
  local var_name="$2"
  local input=""
  printf "%s" "\${prompt}"
  if [[ -r /dev/tty ]]; then
    read -r input </dev/tty || true
  else
    read -r input || true
  fi
  printf -v "\${var_name}" '%s' "\${input}"
}

get_service_state() {
  local running
  running="$(compose ps --status running --services 2>/dev/null | wc -l | tr -d ' ')"
  if [[ "\${running:-0}" -ge 1 ]]; then
    echo "RUNNING (\${running} containers)"
  else
    echo "STOPPED"
  fi
}

get_moderator_list() {
  compose exec -T prosody sh -c 'ls -1 /config/data/meet%2ejitsi/accounts/ 2>/dev/null | sed "s/\\.dat$//" | paste -sd ", " -' 2>/dev/null || echo "-"
}

detect_server_ip() {
  local ip=""
  ip="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || curl -fsS --max-time 4 https://ifconfig.me/ip 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
  ip="$(printf '%s' "\${ip}" | tr -d '[:space:]')"
  if [[ ! "\${ip}" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+$ ]]; then
    ip="127.0.0.1"
  fi
  printf '%s' "\${ip}"
}

normalize_proxy_path() {
  local raw="\${1:-}"
  local fallback="\${2:-/}"
  raw="$(printf '%s' "\${raw}" | tr -d '[:space:]')"
  if [[ -z "\${raw}" ]]; then
    printf '%s' "\${fallback}"
    return
  fi
  if [[ "\${raw,,}" == "none" || "\${raw}" == "-" ]]; then
    printf ''
    return
  fi
  if [[ "\${raw}" == "/" ]]; then
    printf '/'
    return
  fi
  raw="/\${raw#/}"
  raw="\${raw%/}"
  printf '%s' "\${raw:-/}"
}

generate_nginx_proxy_file() {
  load_env
  mkdir -p "\${INSTALL_DIR}/nginx"
  local dom="\${STARMEET_REDIRECT_DOMAIN:-\${SERVER_IP:-meet.example.com}}"
  local p_portal="\${PORTAL_PROXY_PATH:-/}"
  local p_https="\${HTTPS_PROXY_PATH:-/meet}"
  local p_http="\${HTTP_PROXY_PATH:-/http}"
  local p_jvb="\${JVB_PROXY_PATH:-/colibri-ws}"
  local port_portal="\${PORTAL_PORT:-3080}"
  local port_https="\${HTTPS_PORT:-8443}"
  local port_http="\${HTTP_PORT:-8080}"
  local port_jvb="\${JVB_PORT:-10000}"

  local portal_loc="\${p_portal}"
  [[ "\${portal_loc}" != "/" ]] && portal_loc="\${portal_loc}/"
  local https_loc="\${p_https}"
  [[ "\${https_loc}" != "/" ]] && https_loc="\${https_loc}/"

  {
    printf "# ==============================================================================\\n"
    printf "# StarMeet Per-Port Path Reverse Proxy Configuration (Auto-Generated)\\n"
    printf "# Domain: %s | Portal:%s (%s) | Meet:%s (%s) | HTTP:%s (%s) | JVB WS:%s (%s/udp)\\n" \\
      "\${dom}" "\${port_portal}" "\${p_portal}" "\${port_https}" "\${p_https}" "\${port_http}" "\${p_http:-disabled}" "\${p_jvb}" "\${port_jvb}"
    printf "# ==============================================================================\\n"
    printf "server {\\n"
    printf "    listen 80;\\n"
    printf "    server_name %s;\\n" "\${dom}"
    printf '    return 301 https://$host$request_uri;\\n'
    printf "}\\n\\n"
    printf "server {\\n"
    printf "    listen 443 ssl http2;\\n"
    printf "    server_name %s;\\n\\n" "\${dom}"
    printf "    ssl_certificate     /etc/letsencrypt/live/%s/fullchain.pem;\\n" "\${dom}"
    printf "    ssl_certificate_key /etc/letsencrypt/live/%s/privkey.pem;\\n" "\${dom}"
    printf "    ssl_protocols       TLSv1.2 TLSv1.3;\\n"
    printf "    client_max_body_size 50M;\\n\\n"

    # 1. JVB Colibri WebSocket path
    if [[ -n "\${p_jvb}" ]]; then
      printf "    # JVB Colibri WebSocket (Note: UDP media %s/udp connects directly to Server IP)\\n" "\${port_jvb}"
      printf "    location ^~ %s {\\n" "\${p_jvb}"
      printf "        proxy_pass https://127.0.0.1:%s/colibri-ws;\\n" "\${port_https}"
      printf "        proxy_ssl_verify off;\\n"
      printf "        proxy_http_version 1.1;\\n"
      printf '        proxy_set_header Upgrade $http_upgrade;\\n'
      printf '        proxy_set_header Connection "upgrade";\\n'
      printf '        proxy_set_header Host $host;\\n'
      printf "        tcp_nodelay on;\\n"
      printf "    }\\n\\n"
    fi

    # 2. Jitsi root-relative static assets & signaling (prevents Missing /libs/lib-jitsi-meet.min.js on subpath proxies)
    if [[ "\${p_https}" != "/" ]]; then
      printf "    # Jitsi root-relative assets & signaling (required when Meet is on subpath %s)\\n" "\${p_https}"
      printf '    location ~ ^/(libs|css|images|static|fonts|lang|sounds|about|admin)/ {\\n'
      printf "        proxy_pass https://127.0.0.1:%s;\\n" "\${port_https}"
      printf "        proxy_ssl_verify off;\\n"
      printf "        proxy_http_version 1.1;\\n"
      printf '        proxy_set_header Host $host;\\n'
      printf '        proxy_set_header X-Real-IP $remote_addr;\\n'
      printf '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\\n'
      printf '        proxy_set_header X-Forwarded-Proto $scheme;\\n'
      printf "    }\\n\\n"
      printf '    location ~ ^/(config\\.js|interface_config\\.js|external_api\\.js|logging_config\\.js|manifest\\.json|pwa-worker\\.js|http-bind|xmpp-websocket|_unlock)$ {\\n'
      printf "        proxy_pass https://127.0.0.1:%s;\\n" "\${port_https}"
      printf "        proxy_ssl_verify off;\\n"
      printf "        proxy_http_version 1.1;\\n"
      printf '        proxy_set_header Upgrade $http_upgrade;\\n'
      printf '        proxy_set_header Connection "upgrade";\\n'
      printf '        proxy_set_header Host $host;\\n'
      printf '        proxy_set_header X-Real-IP $remote_addr;\\n'
      printf '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\\n'
      printf '        proxy_set_header X-Forwarded-Proto $scheme;\\n'
      printf "        tcp_nodelay on;\\n"
      printf "    }\\n\\n"
    fi

    # 3. Meet HTTPS Port path (Jitsi rooms, BOSH & XMPP WebSocket; direct root redirects to Portal)
    if [[ "\${p_https}" != "/" ]]; then
      local portal_blocked_target="/?blocked=direct"
      [[ "\${p_portal}" != "/" ]] && portal_blocked_target="\${p_portal}/?blocked=direct"
      printf "    # Jitsi Meet HTTPS Port (%s) on path %s (direct root blocked -> Portal)\\n" "\${port_https}" "\${p_https}"
      printf "    location = %s { return 302 %s; }\\n" "\${p_https}" "\${portal_blocked_target}"
      printf "    location = %s/ { return 302 %s; }\\n" "\${p_https}" "\${portal_blocked_target}"
      printf "    location ^~ %s {\\n" "\${https_loc}"
      printf "        proxy_pass https://127.0.0.1:%s/;\\n" "\${port_https}"
    else
      printf "    # Jitsi Meet HTTPS Port (%s) on root /\\n" "\${port_https}"
      printf "    location / {\\n"
      printf "        proxy_pass https://127.0.0.1:%s;\\n" "\${port_https}"
    fi
    printf "        proxy_ssl_verify off;\\n"
    printf "        proxy_http_version 1.1;\\n"
    printf '        proxy_set_header Upgrade $http_upgrade;\\n'
    printf '        proxy_set_header Connection "upgrade";\\n'
    printf '        proxy_set_header Host $host;\\n'
    printf '        proxy_set_header X-Real-IP $remote_addr;\\n'
    printf '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\\n'
    printf '        proxy_set_header X-Forwarded-Proto $scheme;\\n'
    printf "        proxy_read_timeout 900s;\\n"
    printf "        tcp_nodelay on;\\n"
    printf "    }\\n\\n"

    # 4. Optional HTTP Port path
    if [[ -n "\${p_http}" && "\${p_http}" != "/" && "\${p_http}" != "\${p_https}" && "\${p_http}" != "\${p_portal}" ]]; then
      printf "    # Jitsi HTTP Port (%s) on path %s\\n" "\${port_http}" "\${p_http}"
      printf "    location = %s { return 301 %s/; }\\n" "\${p_http}" "\${p_http}"
      printf "    location ^~ %s/ {\\n" "\${p_http}"
      printf "        proxy_pass http://127.0.0.1:%s/;\\n" "\${port_http}"
      printf '        proxy_set_header Host $host;\\n'
      printf '        proxy_set_header X-Real-IP $remote_addr;\\n'
      printf '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\\n'
      printf '        proxy_set_header X-Forwarded-Proto $scheme;\\n'
      printf "    }\\n\\n"
    fi

    # 5. Portal Panel Port path
    if [[ "\${p_portal}" != "/" ]]; then
      printf "    # StarMeet Local Portal Panel (%s) on path %s\\n" "\${port_portal}" "\${p_portal}"
      printf "    location = %s { return 301 %s/; }\\n" "\${p_portal}" "\${p_portal}"
      printf "    location ^~ %s {\\n" "\${portal_loc}"
      printf "        proxy_pass http://127.0.0.1:%s/;\\n" "\${port_portal}"
    else
      printf "    # StarMeet Local Portal Panel (%s) on root /\\n" "\${port_portal}"
      printf "    location / {\\n"
      printf "        proxy_pass http://127.0.0.1:%s;\\n" "\${port_portal}"
    fi
    printf "        proxy_http_version 1.1;\\n"
    printf '        proxy_set_header Upgrade $http_upgrade;\\n'
    printf '        proxy_set_header Connection "upgrade";\\n'
    printf '        proxy_set_header Host $host;\\n'
    printf '        proxy_set_header X-Real-IP $remote_addr;\\n'
    printf '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\\n'
    printf '        proxy_set_header X-Forwarded-Proto $scheme;\\n'
    printf "    }\\n"
    printf "}\\n"
  } > "\${INSTALL_DIR}/nginx/starmeet-proxy.conf"
}

print_links_banner() {
  load_env
  local state mods auth_label lobby_label admin_url http_url host_ip direct_https_url
  local p_portal p_https p_http p_jvb dom port_portal
  state="$(get_service_state)"
  mods="$(get_moderator_list)"
  [[ -z "\${mods}" ]] && mods="(none)"
  auth_label="OFF"; [[ "\${ENABLE_AUTH:-0}" == "1" ]] && auth_label="ON"
  lobby_label="OFF"; [[ "\${ENABLE_LOBBY:-0}" == "1" ]] && lobby_label="ON"
  host_ip="\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-127.0.0.1}}"
  port_portal="\${PORTAL_PORT:-3080}"
  direct_https_url="https://\${host_ip}:\${HTTPS_PORT}"
  [[ "\${HTTPS_PORT}" == "443" ]] && direct_https_url="https://\${host_ip}"
  admin_url="\${PUBLIC_URL%/}/admin/"
  http_url="http://\${host_ip}:\${HTTP_PORT}"
  dom="\${STARMEET_REDIRECT_DOMAIN:-}"
  p_portal="\${PORTAL_PROXY_PATH:-/}"
  p_https="\${HTTPS_PROXY_PATH:-/meet}"
  p_http="\${HTTP_PROXY_PATH:-}"
  p_jvb="\${JVB_PROXY_PATH:-/colibri-ws}"

  printf "\\n\${C_CYAN}\${C_BOLD}======================================================================\${C_RESET}\\n"
  printf "\${C_BOLD}  %s — Connection & Proxy Setup Guide\${C_RESET}   [\${C_GREEN}%s\${C_RESET}]\\n" "\${STARMEET_APP_NAME:-StarMeet}" "\${state}"
  printf "  IP: \${C_BOLD}%s\${C_RESET} | Color: %s | Auth=%s | Lobby=%s | Mods: %s\\n" "\${host_ip}" "\${STARMEET_PRIMARY_COLOR:-#2563EB}" "\${auth_label}" "\${lobby_label}" "\${mods}"
  printf "\${C_CYAN}======================================================================\${C_RESET}\\n"

  if [[ -n "\${dom}" ]]; then
    local ps_portal="" ps_https=""
    [[ "\${p_portal}" != "/" ]] && ps_portal="\${p_portal}"
    [[ "\${p_https}" != "/" ]] && ps_https="\${p_https}"

    printf "\\n\${C_AMBER}\${C_BOLD}  [1] DNS Record (تنظیم DNS دامنه)\${C_RESET}\\n"
    printf "      Type: \${C_BOLD}A\${C_RESET}   |   Host: \${C_BOLD}%s\${C_RESET}   |   Target: \${C_BOLD}%s\${C_RESET}\\n" "\${dom}" "\${host_ip}"

    printf "\\n\${C_AMBER}\${C_BOLD}  [2] Reverse Proxy Path Rules for https://%s\${C_RESET}\\n" "\${dom}"
    printf "      (برای Nginx / Nginx Proxy Manager / Caddy / Cloudflare / پنل پروکسی)\\n"
    printf "      ┌──────────────────────────────────────────────────────────────────┐\\n"
    printf "      │ 1) Portal Panel  -> Path: \${C_BOLD}%-13s\${C_RESET} => \${C_GREEN}http://127.0.0.1:%s\${C_RESET}\\n" "\${p_portal}" "\${port_portal}"
    printf "      │    URL: https://%s%s   | WebSockets: ON (Auto-bridges Jitsi /libs)\\n" "\${dom}" "\${ps_portal:-/}"
    printf "      │\\n"
    printf "      │ 2) Meet Rooms    -> Path: \${C_BOLD}%-13s\${C_RESET} => \${C_GREEN}https://127.0.0.1:%s/\${C_RESET}\\n" "\${p_https}" "\${HTTPS_PORT}"
    printf "      │    URL: https://%s%s   | WebSockets: ON | SSL Verify: OFF\\n" "\${dom}" "\${ps_https:-/}"
    if [[ -n "\${p_http}" ]]; then
      printf "      │\\n"
      printf "      │ 3) HTTP Port     -> Path: \${C_BOLD}%-13s\${C_RESET} => \${C_GREEN}http://127.0.0.1:%s/\${C_RESET}\\n" "\${p_http}" "\${HTTP_PORT}"
      printf "      │    URL: https://%s%s   | WebSockets: OFF\\n" "\${dom}" "\${p_http}"
    fi
    printf "      │\\n"
    printf "      │ 4) JVB Media WS  -> Path: \${C_BOLD}%-13s\${C_RESET} => \${C_GREEN}https://127.0.0.1:%s/colibri-ws\${C_RESET}\\n" "\${p_jvb}" "\${HTTPS_PORT}"
    printf "      │    URL: wss://%s%s   | WebSockets: ON | SSL Verify: OFF\\n" "\${dom}" "\${p_jvb}"
    if [[ "\${p_https}" != "/" ]]; then
      printf "      │\\n"
      printf "      │ *  Jitsi Assets (/libs, /css, /images, /static, /http-bind, /xmpp-websocket):\\n"
      printf "      │    Auto-bridged by Portal on '/' AND included in Nginx config!\\n"
    fi
    printf "      └──────────────────────────────────────────────────────────────────┘\\n"

    printf "\\n\${C_AMBER}\${C_BOLD}  [3] Required UDP Media Port (فایروال — ضروری برای تصویر و صدا)\${C_RESET}\\n"
    printf "      Open \${C_BOLD}%s/udp\${C_RESET} directly on \${C_BOLD}%s\${C_RESET} (UDP cannot be HTTP-proxied)\\n" "\${JVB_PORT}" "\${host_ip}"

    printf "\\n\${C_AMBER}\${C_BOLD}  [4] Activate Ready Nginx Config (نصب سریع روی Nginx)\${C_RESET}\\n"
    printf "      sudo ln -sf %s/nginx/starmeet-proxy.conf /etc/nginx/sites-enabled/starmeet.conf\\n" "\${INSTALL_DIR}"
    printf "      sudo nginx -t && sudo systemctl reload nginx\\n"
    printf "      \${C_DIM}Full Nginx / Caddy / NPM copy-paste guide: run 'starmeet guide'\${C_RESET}\\n"

    printf "\\n\${C_AMBER}\${C_BOLD}  [5] Direct IP Fallback URLs & Local DB\${C_RESET}\\n"
    printf "      Portal: http://%s:%s | Meet: %s | HTTP: %s\\n" "\${host_ip}" "\${port_portal}" "\${direct_https_url}" "\${http_url}"
    printf "      Admin:  %s | DB: %s/data/starmeet.db\\n" "\${admin_url}" "\${INSTALL_DIR}"
  else
    printf "\\n\${C_AMBER}\${C_BOLD}  [1] Direct IP Connection URLs (اتصال مستقیم با آی‌پی)\${C_RESET}\\n"
    printf "      • Portal Panel (صفحه اصلی و پنل):  \${C_BOLD}http://%s:%s\${C_RESET}\\n" "\${host_ip}" "\${port_portal}"
    printf "      • Meet Rooms   (اتاق‌های جلسه):    \${C_BOLD}%s\${C_RESET}\\n" "\${direct_https_url}"
    printf "      • Admin Panel  (پنل سریع جیتسی):   \${C_BOLD}%s\${C_RESET}\\n" "\${admin_url}"
    printf "      • HTTP Port:                        %s\\n" "\${http_url}"
    printf "      • Media UDP:                        %s:%s/udp\\n" "\${host_ip}" "\${JVB_PORT}"

    printf "\\n\${C_AMBER}\${C_BOLD}  [2] Required Firewall Ports (پورت‌های ضروری فایروال)\${C_RESET}\\n"
    printf "      TCP: \${C_BOLD}%s, %s, %s\${C_RESET}   |   UDP: \${C_BOLD}%s\${C_RESET}\\n" "\${port_portal}" "\${HTTPS_PORT}" "\${HTTP_PORT}" "\${JVB_PORT}"
    printf "      DB:  %s/data/starmeet.db\\n" "\${INSTALL_DIR}"
    printf "      \${C_DIM}Want to connect a domain with per-port proxy paths? Run 'starmeet edit proxy'\${C_RESET}\\n"
  fi
  printf "\${C_CYAN}======================================================================\${C_RESET}\\n"
}

cmd_proxy_guide() {
  load_env
  generate_nginx_proxy_file
  local dom="\${STARMEET_REDIRECT_DOMAIN:-\${SERVER_IP:-meet.example.com}}"
  local host_ip="\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-127.0.0.1}}"
  local port_portal="\${PORTAL_PORT:-3080}"
  local p_portal="\${PORTAL_PROXY_PATH:-/}"
  local p_https="\${HTTPS_PROXY_PATH:-/meet}"
  local p_http="\${HTTP_PROXY_PATH:-}"
  local p_jvb="\${JVB_PROXY_PATH:-/colibri-ws}"

  print_links_banner

  printf "\\n\${C_GREEN}\${C_BOLD}>>> [A] Nginx Proxy Manager (NPM) — Exact Setup for %s\${C_RESET}\\n" "\${dom}"
  printf "  1) Proxy Host -> Domain: \${C_BOLD}%s\${C_RESET}\\n" "\${dom}"
  printf "     Scheme: http | Forward Hostname/IP: \${C_BOLD}%s\${C_RESET} | Forward Port: \${C_BOLD}%s\${C_RESET}\\n" "\${host_ip}" "\${port_portal}"
  printf "     Enable: \${C_BOLD}Websockets Support = ON\${C_RESET} | SSL: Force SSL + HTTP/2\\n"
  printf "  2) Custom Locations Tab:\\n"
  if [[ "\${p_https}" != "/" ]]; then
    printf "     • Location: \${C_BOLD}%s/\${C_RESET}  -> Scheme: https | Forward: %s:%s/  (WebSockets ON)\\n" "\${p_https}" "\${host_ip}" "\${HTTPS_PORT}"
  fi
  if [[ -n "\${p_http}" && "\${p_http}" != "/" ]]; then
    printf "     • Location: \${C_BOLD}%s/\${C_RESET}  -> Scheme: http  | Forward: %s:%s/\\n" "\${p_http}" "\${host_ip}" "\${HTTP_PORT}"
  fi
  printf "     • Location: \${C_BOLD}%s\${C_RESET} -> Scheme: https | Forward: %s:%s/colibri-ws (WebSockets ON)\\n" "\${p_jvb}" "\${host_ip}" "\${HTTPS_PORT}"
  printf "  Note: Because Portal runs on '/' and bridges /libs, /css, /http-bind & /xmpp-websocket\\n"
  printf "        internally to Jitsi web, you don't need extra regex locations in NPM!\\n"

  printf "\\n\${C_GREEN}\${C_BOLD}>>> [B] Caddyfile Snippet for %s\${C_RESET}\\n" "\${dom}"
  printf "%s {\\n" "\${dom}"
  printf "    handle %s* {\\n" "\${p_jvb}"
  printf "        reverse_proxy https://127.0.0.1:%s { transport http { tls_insecure_skip_verify } }\\n" "\${HTTPS_PORT}"
  printf "    }\\n"
  if [[ "\${p_https}" != "/" ]]; then
    printf "    handle_path %s* {\\n" "\${p_https}"
    printf "        reverse_proxy https://127.0.0.1:%s { transport http { tls_insecure_skip_verify } }\\n" "\${HTTPS_PORT}"
    printf "    }\\n"
  fi
  if [[ -n "\${p_http}" && "\${p_http}" != "/" ]]; then
    printf "    handle_path %s* {\\n" "\${p_http}"
    printf "        reverse_proxy http://127.0.0.1:%s\\n" "\${HTTP_PORT}"
    printf "    }\\n"
  fi
  printf "    handle {\\n"
  printf "        reverse_proxy http://127.0.0.1:%s\\n" "\${port_portal}"
  printf "    }\\n"
  printf "}\\n"

  printf "\\n\${C_GREEN}\${C_BOLD}>>> [C] Full Nginx Config (%s/nginx/starmeet-proxy.conf)\${C_RESET}\\n" "\${INSTALL_DIR}"
  cat "\${INSTALL_DIR}/nginx/starmeet-proxy.conf"
}

update_env_key() {
  local key="$1"
  local val="$2"
  if grep -q "^\${key}=" "\${ENV_FILE}"; then
    sed -i "s|^\${key}=.*|\${key}=\${val}|" "\${ENV_FILE}"
  else
    printf "%s=%s\\n" "\${key}" "\${val}" >> "\${ENV_FILE}"
  fi
}

rebuild_branding_files() {
  load_env
  local bg_color="#0F172A"
  local card_color="#111827"
  local text_color="#F8FAFC"
  if [[ "\${STARMEET_THEME_MODE:-dark}" == "light" ]]; then
    bg_color="#F8FAFC"
    card_color="#FFFFFF"
    text_color="#0F172A"
  fi
  local app_name="\${STARMEET_APP_NAME:-StarMeet}"
  local subtitle="\${STARMEET_SUBTITLE:-}"
  local primary="\${STARMEET_PRIMARY_COLOR:-#2563EB}"
  local lang="\${STARMEET_DEFAULT_LANG:-fa}"
  local lobby_bool="false"
  [[ "\${ENABLE_LOBBY:-0}" == "1" ]] && lobby_bool="true"
  local safe_app_js="\${app_name//\\'/\\\\\\'}"
  local safe_sub_js="\${subtitle//\\'/\\\\\\'}"

  cat > "\${INSTALL_DIR}/branding/custom-interface_config.js" <<EOF
interfaceConfig.APP_NAME = '\${safe_app_js}';
interfaceConfig.NATIVE_APP_NAME = '\${safe_app_js}';
interfaceConfig.PROVIDER_NAME = '\${safe_app_js}';
interfaceConfig.DEFAULT_BACKGROUND = '\${bg_color}';
interfaceConfig.DEFAULT_WELCOME_PAGE_LOGO_URL = 'images/watermark.png';
interfaceConfig.DEFAULT_LOGO_URL = 'images/watermark.png';
interfaceConfig.JITSI_WATERMARK_LINK = '\${PUBLIC_URL}';
interfaceConfig.BRAND_WATERMARK_LINK = '\${PUBLIC_URL}';
interfaceConfig.SHOW_JITSI_WATERMARK = false;
interfaceConfig.SHOW_WATERMARK_FOR_GUESTS = true;
interfaceConfig.SHOW_BRAND_WATERMARK = true;
interfaceConfig.SHOW_POWERED_BY = false;
interfaceConfig.SHOW_PROMOTIONAL_CLOSE_PAGE = false;
interfaceConfig.MOBILE_APP_PROMO = false;
EOF

  local https_proxy_suffix=""
  if [[ -n "\${HTTPS_PROXY_PATH:-}" && "\${HTTPS_PROXY_PATH}" != "/" ]]; then
    https_proxy_suffix="\${HTTPS_PROXY_PATH}"
  fi

  cat > "\${INSTALL_DIR}/branding/custom-config.js" <<EOF
config.defaultLanguage = '\${lang}';
if (!config.subject) {
  config.subject = '\${safe_app_js}';
}
if (typeof window !== 'undefined' && window.location) {
  var _smOrigin = window.location.origin;
  var _smWsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  var _smProxyPath = '\${https_proxy_suffix}';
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
config.lobby = { autoKnock: \${lobby_bool}, enableChat: \${lobby_bool} };
config.hideConferenceTimer = false;
config.conferenceInfo = { alwaysVisible: ['recording'], autoHide: ['subject', 'conference-timer'] };
config.analytics = { disabled: true };
EOF

  cat > "\${INSTALL_DIR}/branding/custom.css" <<EOF
@import url('https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&display=swap');
:root {
  --starmeet-primary: \${primary};
}
EOF
  cat >> "\${INSTALL_DIR}/branding/custom.css" <<'STARMEET_CUSTOM_CSS'
${buildJitsiNeoBrutalismCssBody(true)}STARMEET_CUSTOM_CSS

  cat > "\${INSTALL_DIR}/branding/title.html" <<EOF
<title>\${app_name}</title>
<meta property="og:title" content="\${app_name}" />
<meta property="og:description" content="\${subtitle}" />
<meta property="og:image" content="images/og-preview.png" />
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
EOF

  cat > "\${INSTALL_DIR}/branding/head.html" <<EOF
<title>\${app_name}</title>
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
<link rel="stylesheet" href="css/custom.css?v=nb10" />
<script>window.__STARMEET_BRAND__ = { name: '\${safe_app_js}', sub: '\${safe_sub_js}', portalPath: '\${PORTAL_PROXY_PATH:-/}', meetPath: '\${https_proxy_suffix}', portalPort: \${PORTAL_PORT:-3080} };</script>
EOF
  cat >> "\${INSTALL_DIR}/branding/head.html" <<'STARMEET_HEAD_JS'
${buildJitsiHeadScript()}
STARMEET_HEAD_JS

  cat > "\${INSTALL_DIR}/branding/admin.html" <<EOF
<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>\${app_name} — پنل مدیریت</title>
  <link rel="icon" type="image/x-icon" href="../favicon.ico" />
  <style>
    :root { --primary: \${primary}; }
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
      <img src="../images/logo-192.png" alt="\${app_name}" />
      <div>
        <h1>پنل مدیریت \${app_name}</h1>
        <p>\${subtitle}</p>
      </div>
    </div>
    <div class="row">
      <input id="room" type="text" placeholder="نام اتاق جدید (مثلاً team-sync)..." value="admin-room" />
      <button onclick="openRoom()">ساخت و ورود به جلسه</button>
    </div>
    <div class="row">
      <a class="btn" href="../">صفحه اصلی \${app_name}</a>
      <button style="background:#1E293B" onclick="copyInvite()">کپی لینک دعوت</button>
    </div>
    <div class="meta">
      <div>آدرس اصلی: <code>\${PUBLIC_URL}</code></div>
      <div>پورت‌ها: <code>\${HTTP_PORT} / \${HTTPS_PORT}</code></div>
      <div>پورت مدیا: <code>\${JVB_PORT}/udp</code></div>
      <div>مدیریت سرور: <code>starmeet</code></div>
    </div>
  </main>
  <script>
    function getRoomUrl() {
      var name = (document.getElementById('room').value || 'meeting').trim().replace(/\\s+/g, '-');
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

  generate_nginx_proxy_file
}

cmd_help() {
  cat <<EOF
StarMeet CLI — Custom Jitsi Meet Manager (github.com/${repoFull})

Usage:
  starmeet                         Open full interactive control menu + links
  starmeet <command> [options]

Service & Links:
  menu                             Open full interactive control menu
  links                            Show Meet URL, Admin Panel URL, ports & credentials info
  start | stop | restart           Control Jitsi Meet containers
  status                           Show status, links, and container table
  logs [service]                   Stream live logs (web | prosody | jicofo | jvb)

Separate Edits:
  edit name [new_name]             Edit Meet / Brand Name only
  edit logo [url_or_path]          Edit Logo & auto-resize all 6 sizes
  edit color [#RRGGBB]             Edit Primary Color only
  edit subtitle [text]             Edit Welcome Page Subtitle only
  edit theme [dark|light] [fa|en]  Edit Theme Mode & Default Language
  edit domain|ip [ip] [proxy_dom]  Auto-detect IP, ask Proxy [y/n] & optional domain
  edit security                    Toggle Host Auth & Waiting Room Lobby
  port <http> <https> [udp] [port] Change ALL ports (HTTP, HTTPS, JVB UDP & Portal)
  rebrand                          Edit Name + Logo + Color together

Admin Users & Maintenance:
  user add <user> [pass]           Create a moderator/admin account
  user del <user>                  Remove a moderator/admin account
  user list                        List registered moderator accounts
  ssl | backup | restore <file>    SSL & Backup management
  update [--skip-docker]           Update StarMeet from GitHub + pull latest Jitsi images
  doctor | uninstall               Diagnostics and clean removal
EOF
}

cmd_links() {
  print_links_banner
}

cmd_start() {
  load_env
  info "Starting \${STARMEET_APP_NAME:-StarMeet} on ports \${HTTP_PORT}/\${HTTPS_PORT}..."
  compose up -d
  ok "All services are running."
  print_links_banner
}

cmd_stop() {
  load_env
  info "Stopping \${STARMEET_APP_NAME:-StarMeet} services..."
  compose stop
  ok "All services stopped."
}

cmd_restart() {
  load_env
  info "Restarting \${STARMEET_APP_NAME:-StarMeet}..."
  compose restart
  ok "Restart completed."
}

cmd_status() {
  print_links_banner
  printf "\\n"
  compose ps --format "table {{.Name}}\\t{{.Status}}\\t{{.Ports}}"
}

cmd_logs() {
  load_env
  local svc="\${1:-}"
  if [[ -n "\${svc}" ]]; then
    compose logs -f --tail=120 "\${svc}"
  else
    compose logs -f --tail=80
  fi
}

cmd_edit_name() {
  load_env
  local new_name="\${1:-}"
  if [[ -z "\${new_name}" ]]; then
    read_tty "New Meet / Brand Name [\${STARMEET_APP_NAME}]: " new_name
  fi
  new_name="\${new_name:-\${STARMEET_APP_NAME}}"
  update_env_key "STARMEET_APP_NAME" "\\"\${new_name}\\""
  rebuild_branding_files
  compose restart web
  ok "Meet Name updated to '\${new_name}'."
}

cmd_edit_subtitle() {
  load_env
  local new_sub="\${1:-}"
  if [[ -z "\${new_sub}" ]]; then
    read_tty "New Welcome Subtitle [\${STARMEET_SUBTITLE}]: " new_sub
  fi
  new_sub="\${new_sub:-\${STARMEET_SUBTITLE}}"
  update_env_key "STARMEET_SUBTITLE" "\\"\${new_sub}\\""
  rebuild_branding_files
  compose restart web
  ok "Welcome Subtitle updated."
}

cmd_edit_logo() {
  load_env
  local new_logo="\${1:-}"
  if [[ -z "\${new_logo}" ]]; then
    read_tty "New Logo URL or local file path [\${STARMEET_LOGO_SOURCE}]: " new_logo
  fi
  new_logo="\${new_logo:-\${STARMEET_LOGO_SOURCE}}"
  bash "\${INSTALL_DIR}/scripts/resize-logo.sh" "\${new_logo}" "\${INSTALL_DIR}/branding/assets" "\${STARMEET_PRIMARY_COLOR}" "\${STARMEET_APP_NAME}"
  update_env_key "STARMEET_LOGO_SOURCE" "\\"\${new_logo}\\""
  compose restart web
  ok "Logo updated and auto-resized to all 6 Jitsi sizes (including site favicon)."
}

cmd_edit_color() {
  load_env
  local new_color="\${1:-}"
  if [[ -z "\${new_color}" ]]; then
    printf "Presets: 1) #2563EB  2) #059669  3) #0284C7  4) #E11D48  5) #D97706  6) #4F46E5\\n"
    read_tty "New Primary Color Hex or 1-6 [\${STARMEET_PRIMARY_COLOR}]: " new_color
  fi
  case "\${new_color}" in
    1) new_color="#2563EB" ;;
    2) new_color="#059669" ;;
    3) new_color="#0284C7" ;;
    4) new_color="#E11D48" ;;
    5) new_color="#D97706" ;;
    6) new_color="#4F46E5" ;;
    "") new_color="\${STARMEET_PRIMARY_COLOR}" ;;
  esac
  [[ "\${new_color}" =~ ^#?[0-9a-fA-F]{6}$ ]] || { err "Invalid Hex color (expected #RRGGBB)."; return 1; }
  new_color="#\${new_color#\\#}"
  update_env_key "STARMEET_PRIMARY_COLOR" "\\"\${new_color}\\""
  bash "\${INSTALL_DIR}/scripts/resize-logo.sh" "\${STARMEET_LOGO_SOURCE}" "\${INSTALL_DIR}/branding/assets" "\${new_color}" "\${STARMEET_APP_NAME}"
  rebuild_branding_files
  compose restart web
  ok "Primary color updated to \${new_color}."
}

cmd_edit_theme() {
  load_env
  local new_theme="\${1:-}"
  local new_lang="\${2:-}"
  if [[ -z "\${new_theme}" ]]; then
    read_tty "Theme Mode [dark/light] (\${STARMEET_THEME_MODE}): " new_theme
  fi
  if [[ -z "\${new_lang}" ]]; then
    read_tty "Default Language [fa/en] (\${STARMEET_DEFAULT_LANG}): " new_lang
  fi
  new_theme="\${new_theme:-\${STARMEET_THEME_MODE}}"
  new_lang="\${new_lang:-\${STARMEET_DEFAULT_LANG}}"
  update_env_key "STARMEET_THEME_MODE" "\\"\${new_theme}\\""
  update_env_key "STARMEET_DEFAULT_LANG" "\\"\${new_lang}\\""
  rebuild_branding_files
  compose up -d --force-recreate web
  ok "Theme (\${new_theme}) & Language (\${new_lang}) updated."
}

cmd_edit_domain() {
  load_env
  local arg_ip="\${1:-}"
  local arg_proxy="\${2:-}"
  local arg_portal_path="\${3:-}"
  local arg_https_path="\${4:-}"
  local arg_http_path="\${5:-}"
  local arg_jvb_path="\${6:-}"
  local detected_ip current_ip new_ip proxy_yn default_proxy_yn current_redirect new_redirect new_ssl_mode new_url
  local cur_portal_path cur_https_path cur_http_path cur_jvb_path
  local new_portal_path new_https_path new_http_path new_jvb_path

  detected_ip="$(detect_server_ip)"
  current_ip="\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-\${detected_ip}}}"
  current_redirect="\${STARMEET_REDIRECT_DOMAIN:-}"
  cur_portal_path="\${PORTAL_PROXY_PATH:-/}"
  cur_https_path="\${HTTPS_PROXY_PATH:-/meet}"
  cur_http_path="\${HTTP_PROXY_PATH:-/http}"
  cur_jvb_path="\${JVB_PROXY_PATH:-/colibri-ws}"
  default_proxy_yn="n"
  [[ -n "\${current_redirect}" ]] && default_proxy_yn="y"

  info "Auto-detected Server Public IP: \${detected_ip} (current: \${current_ip})"

  new_portal_path="\${cur_portal_path}"
  new_https_path="\${cur_https_path}"
  new_http_path="\${cur_http_path}"
  new_jvb_path="\${cur_jvb_path}"

  if [[ -n "\${arg_ip}" ]]; then
    new_ip="\${arg_ip}"
    if [[ -n "\${arg_proxy}" && "\${arg_proxy}" != "none" ]]; then
      proxy_yn="y"
      new_redirect="\${arg_proxy}"
      [[ -n "\${arg_portal_path}" ]] && new_portal_path="$(normalize_proxy_path "\${arg_portal_path}" "/")"
      [[ -n "\${arg_https_path}" ]] && new_https_path="$(normalize_proxy_path "\${arg_https_path}" "/meet")"
      [[ -n "\${arg_http_path}" ]] && new_http_path="$(normalize_proxy_path "\${arg_http_path}" "")"
      [[ -n "\${arg_jvb_path}" ]] && new_jvb_path="$(normalize_proxy_path "\${arg_jvb_path}" "/colibri-ws")"
    else
      proxy_yn="n"
      new_redirect=""
    fi
  else
    read_tty "1) Server Public IP (آی‌پی سرور — Enter برای \${detected_ip}): " new_ip
    new_ip="\${new_ip:-\${detected_ip}}"

    read_tty "2) Do you want to proxy ALL StarMeet ports behind a domain? [y/n] (پروکسی روی دامنه؟ y=بله / n=خیر، فقط آی‌پی) [\${default_proxy_yn}]: " proxy_yn
    proxy_yn="\${proxy_yn:-\${default_proxy_yn}}"

    new_redirect=""
    if [[ "\${proxy_yn,,}" == "y" || "\${proxy_yn,,}" == "yes" ]]; then
      while true; do
        read_tty "3) Proxied Domain (دامنه‌ای که به این سرور پروکسی شده، مثلاً meet.starly.me) [\${current_redirect}]: " new_redirect
        new_redirect="\${new_redirect:-\${current_redirect}}"
        new_redirect="\${new_redirect#https://}"
        new_redirect="\${new_redirect#http://}"
        new_redirect="\${new_redirect%%/}"
        [[ -n "\${new_redirect}" ]] && break
        warn "Proxied domain cannot be empty when proxy mode is enabled."
      done

      printf "\\n\${C_BOLD}  [ Per-Port Proxy Paths on https://\${new_redirect} ]\${C_RESET}\\n"
      read_tty "  4a) Portal Panel Path (پورت \${PORTAL_PORT:-3080}) [\${cur_portal_path}]: " new_portal_path
      new_portal_path="$(normalize_proxy_path "\${new_portal_path:-\${cur_portal_path}}" "/")"

      local suggested_https="\${cur_https_path}"
      [[ "\${suggested_https}" == "\${new_portal_path}" ]] && suggested_https="/meet"
      while true; do
        read_tty "  4b) Meet HTTPS Path (پورت \${HTTPS_PORT}) [\${suggested_https}]: " new_https_path
        new_https_path="$(normalize_proxy_path "\${new_https_path:-\${suggested_https}}" "/meet")"
        if [[ -n "\${new_https_path}" && "\${new_https_path}" != "\${new_portal_path}" ]]; then
          break
        fi
        warn "Meet HTTPS path cannot be empty or identical to Portal path ('\${new_portal_path}')."
      done

      read_tty "  4c) HTTP Port Path (پورت \${HTTP_PORT} — یا none برای غیرفعال) [\${cur_http_path:-none}]: " new_http_path
      if [[ -z "\${new_http_path}" ]]; then
        new_http_path="\${cur_http_path}"
      else
        new_http_path="$(normalize_proxy_path "\${new_http_path}" "")"
      fi

      read_tty "  4d) JVB Media WebSocket Path (پورت \${JVB_PORT}) [\${cur_jvb_path}]: " new_jvb_path
      new_jvb_path="$(normalize_proxy_path "\${new_jvb_path:-\${cur_jvb_path}}" "/colibri-ws")"
    fi
  fi

  local https_suffix=""
  [[ -n "\${new_https_path}" && "\${new_https_path}" != "/" ]] && https_suffix="\${new_https_path}"

  if [[ -n "\${new_redirect}" ]]; then
    new_ssl_mode="reverse-proxy"
    new_url="https://\${new_redirect}\${https_suffix}"
    update_env_key "STARMEET_REDIRECT_DOMAIN" "\\"\${new_redirect}\\""
    update_env_key "STARMEET_SSL_MODE" "\\"\${new_ssl_mode}\\""
    update_env_key "PORTAL_PROXY_PATH" "\\"\${new_portal_path}\\""
    update_env_key "HTTPS_PROXY_PATH" "\\"\${new_https_path}\\""
    update_env_key "HTTP_PROXY_PATH" "\\"\${new_http_path}\\""
    update_env_key "JVB_PROXY_PATH" "\\"\${new_jvb_path}\\""
    update_env_key "LETSENCRYPT_DOMAIN" "\${new_redirect}"
  else
    new_ssl_mode="self-signed"
    new_url="https://\${new_ip}:\${HTTPS_PORT}"
    [[ "\${HTTPS_PORT}" == "443" ]] && new_url="https://\${new_ip}"
    update_env_key "STARMEET_REDIRECT_DOMAIN" "\\"\\""
    update_env_key "STARMEET_SSL_MODE" "\\"\${new_ssl_mode}\\""
    update_env_key "ENABLE_LETSENCRYPT" "0"
    update_env_key "LETSENCRYPT_DOMAIN" "\${new_ip}"
  fi

  update_env_key "SERVER_IP" "\${new_ip}"
  update_env_key "DOCKER_HOST_ADDRESS" "\${new_ip}"
  update_env_key "PUBLIC_URL" "\${new_url}"
  rebuild_branding_files
  info "Applying IP & Per-Port Proxy Paths across ALL ports (Portal:\${PORTAL_PORT:-3080}, HTTPS:\${HTTPS_PORT}, HTTP:\${HTTP_PORT}, JVB:\${JVB_PORT}/udp)..."
  compose up -d --force-recreate web jvb portal
  ok "Server IP (\${new_ip}) & Per-Port Proxy paths applied across all services!"
  print_links_banner
}

cmd_edit_security() {
  load_env
  local auth_yn lobby_yn
  read_tty "Enable Host Authentication? [y/n] (current=\${ENABLE_AUTH:-0}): " auth_yn
  read_tty "Enable Waiting Room Lobby? [y/n] (current=\${ENABLE_LOBBY:-0}): " lobby_yn
  if [[ "\${auth_yn,,}" == "y" ]]; then
    update_env_key "ENABLE_AUTH" "1"
    update_env_key "ENABLE_GUESTS" "1"
  elif [[ "\${auth_yn,,}" == "n" ]]; then
    update_env_key "ENABLE_AUTH" "0"
    update_env_key "ENABLE_GUESTS" "1"
  fi
  if [[ "\${lobby_yn,,}" == "y" ]]; then
    update_env_key "ENABLE_LOBBY" "1"
  elif [[ "\${lobby_yn,,}" == "n" ]]; then
    update_env_key "ENABLE_LOBBY" "0"
  fi
  rebuild_branding_files
  compose up -d --force-recreate web prosody jicofo
  ok "Security settings (Auth / Lobby) applied."
}

cmd_edit() {
  local field="\${1:-}"
  shift || true
  case "\${field}" in
    name)            cmd_edit_name "$@" ;;
    subtitle)        cmd_edit_subtitle "$@" ;;
    logo)            cmd_edit_logo "$@" ;;
    color)           cmd_edit_color "$@" ;;
    theme)           cmd_edit_theme "$@" ;;
    domain|ip|proxy) cmd_edit_domain "$@" ;;
    port)            cmd_port "$@" ;;
    security)        cmd_edit_security "$@" ;;
    *)
      err "Usage: starmeet edit <name|subtitle|logo|color|theme|ip|proxy|domain|port|security>"
      ;;
  esac
}

cmd_port() {
  load_env
  local interactive_mode="0"
  [[ $# -eq 0 ]] && interactive_mode="1"
  local new_http="\${1:-}"
  local new_https="\${2:-}"
  local new_jvb="\${3:-}"
  local new_portal="\${4:-}"
  local current_portal="\${PORTAL_PORT:-3080}"

  if [[ -z "\${new_http}" ]]; then
    read_tty "1) New HTTP Port [\${HTTP_PORT}]: " new_http
    new_http="\${new_http:-\${HTTP_PORT}}"
  fi
  if [[ -z "\${new_https}" ]]; then
    read_tty "2) New HTTPS Port [\${HTTPS_PORT}]: " new_https
    new_https="\${new_https:-\${HTTPS_PORT}}"
  fi
  if [[ -z "\${new_jvb}" ]]; then
    read_tty "3) New JVB Media UDP Port [\${JVB_PORT}]: " new_jvb
    new_jvb="\${new_jvb:-\${JVB_PORT}}"
  fi
  if [[ -z "\${new_portal}" ]]; then
    read_tty "4) New Portal Panel Port [\${current_portal}]: " new_portal
    new_portal="\${new_portal:-\${current_portal}}"
  fi

  [[ "\${new_http}" =~ ^[0-9]+$ && "\${new_https}" =~ ^[0-9]+$ && "\${new_jvb}" =~ ^[0-9]+$ && "\${new_portal}" =~ ^[0-9]+$ ]] || \\
    { err "Usage: starmeet port <http_port> <https_port> [jvb_udp_port] [portal_port]"; return 1; }
  [[ "\${new_http}" != "\${new_https}" && "\${new_portal}" != "\${new_http}" && "\${new_portal}" != "\${new_https}" ]] || \\
    { err "HTTP, HTTPS, and Portal TCP ports must be distinct."; return 1; }

  update_env_key "HTTP_PORT" "\${new_http}"
  update_env_key "HTTPS_PORT" "\${new_https}"
  update_env_key "JVB_PORT" "\${new_jvb}"
  update_env_key "PORTAL_PORT" "\${new_portal}"

  local cur_portal_path="\${PORTAL_PROXY_PATH:-/}"
  local cur_https_path="\${HTTPS_PROXY_PATH:-/meet}"
  local cur_http_path="\${HTTP_PROXY_PATH:-/http}"
  local cur_jvb_path="\${JVB_PROXY_PATH:-/colibri-ws}"

  if [[ "\${interactive_mode}" == "1" && -n "\${STARMEET_REDIRECT_DOMAIN:-}" ]]; then
    printf "\\n\${C_BOLD}  [ Proxy Paths for https://\${STARMEET_REDIRECT_DOMAIN} (Enter to keep) ]\${C_RESET}\\n"
    local p_portal p_https p_http p_jvb
    read_tty "  Portal (\${new_portal}) Path [\${cur_portal_path}]: " p_portal
    cur_portal_path="$(normalize_proxy_path "\${p_portal:-\${cur_portal_path}}" "/")"
    while true; do
      read_tty "  Meet HTTPS (\${new_https}) Path [\${cur_https_path}]: " p_https
      local candidate_https
      candidate_https="$(normalize_proxy_path "\${p_https:-\${cur_https_path}}" "/meet")"
      if [[ -n "\${candidate_https}" && "\${candidate_https}" != "\${cur_portal_path}" ]]; then
        cur_https_path="\${candidate_https}"
        break
      fi
      warn "Meet HTTPS path cannot match Portal path ('\${cur_portal_path}')."
    done
    read_tty "  HTTP (\${new_http}) Path (or 'none') [\${cur_http_path:-none}]: " p_http
    if [[ -n "\${p_http}" ]]; then
      cur_http_path="$(normalize_proxy_path "\${p_http}" "")"
    fi
    read_tty "  JVB WS (\${new_jvb}) Path [\${cur_jvb_path}]: " p_jvb
    cur_jvb_path="$(normalize_proxy_path "\${p_jvb:-\${cur_jvb_path}}" "/colibri-ws")"

    update_env_key "PORTAL_PROXY_PATH" "\\"\${cur_portal_path}\\""
    update_env_key "HTTPS_PROXY_PATH" "\\"\${cur_https_path}\\""
    update_env_key "HTTP_PROXY_PATH" "\\"\${cur_http_path}\\""
    update_env_key "JVB_PROXY_PATH" "\\"\${cur_jvb_path}\\""
  fi

  local host_ip="\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-127.0.0.1}}"
  local https_suffix=""
  [[ -n "\${cur_https_path}" && "\${cur_https_path}" != "/" ]] && https_suffix="\${cur_https_path}"
  local new_url="https://\${host_ip}:\${new_https}"
  if [[ -n "\${STARMEET_REDIRECT_DOMAIN:-}" ]]; then
    if [[ "\${STARMEET_SSL_MODE:-}" == "reverse-proxy" || "\${new_https}" == "443" ]]; then
      new_url="https://\${STARMEET_REDIRECT_DOMAIN}\${https_suffix}"
    else
      new_url="https://\${STARMEET_REDIRECT_DOMAIN}:\${new_https}\${https_suffix}"
    fi
  elif [[ "\${new_https}" == "443" ]]; then
    new_url="https://\${host_ip}"
  fi
  update_env_key "PUBLIC_URL" "\${new_url}"

  if command -v ufw >/dev/null 2>&1; then
    ufw allow "\${new_http}/tcp" >/dev/null || true
    ufw allow "\${new_https}/tcp" >/dev/null || true
    ufw allow "\${new_jvb}/udp" >/dev/null || true
    ufw allow "\${new_portal}/tcp" >/dev/null || true
  fi

  rebuild_branding_files
  info "Applying ALL port mappings & proxy paths (HTTP:\${new_http}, HTTPS:\${new_https}, JVB:\${new_jvb}/udp, Portal:\${new_portal})..."
  compose up -d --force-recreate web jvb portal
  ok "All ports updated!"
  print_links_banner
}

cmd_rebrand() {
  cmd_edit_name
  cmd_edit_logo
  cmd_edit_color
}

cmd_user() {
  load_env
  local action="\${1:-}"
  shift || true
  if [[ -z "\${action}" ]]; then
    printf "\\n  1) List Admin/Moderator Users\\n  2) Add Admin/Moderator User\\n  3) Remove Admin/Moderator User\\n  0) Back\\n"
    local uchoice
    read_tty "Select [0-3]: " uchoice
    case "\${uchoice}" in
      1) action="list" ;;
      2) action="add" ;;
      3) action="del" ;;
      *) return 0 ;;
    esac
  fi

  case "\${action}" in
    add)
      local username="\${1:-}"
      local password="\${2:-}"
      [[ -n "\${username}" ]] || read_tty "Moderator Username: " username
      [[ -n "\${username}" ]] || { err "Username cannot be empty."; return 1; }
      if [[ -z "\${password}" ]]; then
        printf "Password for \${username}: "
        if [[ -r /dev/tty ]]; then
          read -rs password </dev/tty || true
        else
          read -rs password || true
        fi
        printf "\\n"
      fi
      compose exec -T prosody prosodyctl --config /config/prosody.cfg.lua register "\${username}" meet.jitsi "\${password}"
      ok "Moderator user '\${username}' created."
      ;;
    del|remove)
      local username="\${1:-}"
      [[ -n "\${username}" ]] || read_tty "Username to remove: " username
      [[ -n "\${username}" ]] || { err "Username cannot be empty."; return 1; }
      compose exec -T prosody prosodyctl --config /config/prosody.cfg.lua unregister "\${username}" meet.jitsi
      ok "Moderator user '\${username}' removed."
      ;;
    list)
      info "Registered Prosody host accounts:"
      compose exec -T prosody sh -c 'ls -1 /config/data/meet%2ejitsi/accounts/ 2>/dev/null | sed "s/\\.dat$//"' || true
      ;;
    *)
      err "Usage: starmeet user <add|del|list>"
      ;;
  esac
}

cmd_backup() {
  bash "\${INSTALL_DIR}/scripts/backup.sh"
}

cmd_restore() {
  local archive="\${1:-}"
  if [[ -z "\${archive}" ]]; then
    ls -1 "\${INSTALL_DIR}/backups/"*.tar.gz 2>/dev/null || warn "No backup archives found."
    read_tty "Path to backup .tar.gz file: " archive
  fi
  [[ -f "\${archive}" ]] || { err "Backup archive not found: \${archive}"; return 1; }
  info "Restoring from \${archive}..."
  compose stop
  tar -xzf "\${archive}" -C "\${INSTALL_DIR}"
  compose up -d
  ok "Restore completed and services restarted."
}

cmd_ssl() {
  bash "\${INSTALL_DIR}/scripts/ssl-setup.sh"
}

cmd_doctor() {
  load_env
  info "Running StarMeet diagnostics..."
  printf "  Docker Engine:   %s\\n" "\$(docker --version 2>/dev/null || echo 'MISSING')"
  printf "  Compose Plugin:  %s\\n" "\$(docker compose version --short 2>/dev/null || echo 'MISSING')"
  printf "  ImageMagick:     %s\\n" "\$(command -v convert || command -v magick || echo 'MISSING (using Python fallback)')"
  printf "  Listening Ports: HTTP=\${HTTP_PORT}, HTTPS=\${HTTPS_PORT}, JVB=\${JVB_PORT}/udp\\n"
  printf "  Meet URL:        \${PUBLIC_URL}\\n"
  printf "  Admin Panel:     \${PUBLIC_URL%/}/admin/\\n"
  printf "  Disk Free:       %s\\n" "\$(df -h "\${INSTALL_DIR}" | awk 'NR==2{print \$4}')"
  printf "  Assets Present:  %s files in branding/assets\\n" "\$(find "\${INSTALL_DIR}/branding/assets" -type f 2>/dev/null | wc -l)"
  ok "Diagnostics complete."
}

cmd_rebuild_branding() {
  load_env
  rebuild_branding_files
  ok "Branding files regenerated from \${ENV_FILE}."
}

cmd_db() {
  local action="\${1:-status}"
  if [[ -f "\${INSTALL_DIR}/scripts/init-db.sh" ]]; then
    STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/scripts/init-db.sh" "\${action}"
  else
    err "Database helper script not found at \${INSTALL_DIR}/scripts/init-db.sh. Run 'starmeet update' first."
  fi
}

cmd_update() {
  local cache_bust
  cache_bust="$(date +%s)"
  local raw_updater="https://raw.githubusercontent.com/\${REPO_SLUG}/\${REPO_BRANCH}/update.sh?t=\${cache_bust}"
  local tmp_updater
  tmp_updater="$(mktemp /tmp/starmeet-update.XXXXXX.sh)"
  info "Fetching latest StarMeet updater from GitHub (\${REPO_SLUG}@\${REPO_BRANCH})..."
  if command -v curl >/dev/null 2>&1 && curl -fsSL --connect-timeout 15 --max-time 60 "\${raw_updater}" -o "\${tmp_updater}" && head -n 1 "\${tmp_updater}" | grep -q '^#!'; then
    chmod +x "\${tmp_updater}"
    if [[ -d "\${INSTALL_DIR}" ]]; then
      cp "\${tmp_updater}" "\${INSTALL_DIR}/update.sh"
      chmod 0755 "\${INSTALL_DIR}/update.sh"
    fi
    STARMEET_DIR="\${INSTALL_DIR}" STARMEET_BRANCH="\${REPO_BRANCH}" bash "\${tmp_updater}" --no-self-update "$@"
    rm -f "\${tmp_updater}"
  elif [[ -f "\${INSTALL_DIR}/update.sh" ]]; then
    rm -f "\${tmp_updater}"
    warn "Could not reach raw.githubusercontent.com; running local \${INSTALL_DIR}/update.sh..."
    STARMEET_DIR="\${INSTALL_DIR}" STARMEET_BRANCH="\${REPO_BRANCH}" bash "\${INSTALL_DIR}/update.sh" --no-self-update "$@"
  else
    rm -f "\${tmp_updater}"
    err "Failed to fetch update.sh from GitHub and local updater not found."
  fi
}

cmd_uninstall() {
  bash "\${INSTALL_DIR}/uninstall.sh"
}

cmd_menu() {
  while true; do
    print_links_banner
    printf "\\n\${C_BOLD}  [ Service Controls ]\${C_RESET}\\n"
    printf "   1) Start Service                2) Stop Service\\n"
    printf "   3) Restart Service              4) Status & Container Table\\n"
    printf "   5) View Live Logs              21) Full Proxy Guide (Nginx/Caddy/NPM)\\n"
    printf "\\n\${C_BOLD}  [ Separate Edits ]\${C_RESET}\\n"
    printf "   6) Edit Meet Name               7) Edit Logo (Auto-Resize)\\n"
    printf "   8) Edit Primary Color           9) Edit Welcome Subtitle\\n"
    printf "  10) Edit Theme & Language       11) Edit All Ports & Proxy Paths\\n"
    printf "  12) Edit IP, Proxy & Port Paths 13) Edit Auth & Lobby Security\\n"
    printf "\\n\${C_BOLD}  [ Admin Users & Maintenance ]\${C_RESET}\\n"
    printf "  14) Admin / Moderator Users     15) SSL Certificate Setup\\n"
    printf "  16) Create Backup               17) Restore Backup\\n"
    printf "  18) System Doctor               19) Update (GitHub + Jitsi)\\n"
    printf "  20) Uninstall StarMeet           0) Exit\\n\\n"

    local choice=""
    read_tty "Choose an option [0-21]: " choice
    printf "\\n"
    case "\${choice}" in
      1)  cmd_start || true ;;
      2)  cmd_stop || true ;;
      3)  cmd_restart || true ;;
      4)  cmd_status || true ;;
      5)  cmd_logs || true ;;
      6)  cmd_edit_name || true ;;
      7)  cmd_edit_logo || true ;;
      8)  cmd_edit_color || true ;;
      9)  cmd_edit_subtitle || true ;;
      10) cmd_edit_theme || true ;;
      11) cmd_port || true ;;
      12) cmd_edit_domain || true ;;
      13) cmd_edit_security || true ;;
      14) cmd_user || true ;;
      15) cmd_ssl || true ;;
      16) cmd_backup || true ;;
      17) cmd_restore || true ;;
      18) cmd_doctor || true ;;
      19) cmd_update || true ;;
      20) cmd_uninstall || true; break ;;
      21) cmd_proxy_guide || true ;;
      0|q|Q|exit) info "Goodbye!"; break ;;
      *) warn "Invalid selection '\${choice}'. Please pick a number from 0 to 21." ;;
    esac

    local pause=""
    read_tty "\\nPress Enter to return to menu... " pause
  done
}

main() {
  if [[ $# -eq 0 ]]; then
    cmd_menu
    exit 0
  fi

  local cmd="\$1"
  shift || true
  case "\${cmd}" in
    menu)             cmd_menu ;;
    links)            cmd_links ;;
    guide|proxy)      cmd_proxy_guide ;;
    start)            cmd_start "$@" ;;
    stop)             cmd_stop "$@" ;;
    restart)          cmd_restart "$@" ;;
    status)           cmd_status "$@" ;;
    logs)             cmd_logs "$@" ;;
    edit)             cmd_edit "$@" ;;
    port)             cmd_port "$@" ;;
    rebrand)          cmd_rebrand "$@" ;;
    user)             cmd_user "$@" ;;
    backup)           cmd_backup "$@" ;;
    restore)          cmd_restore "$@" ;;
    ssl)              cmd_ssl "$@" ;;
    doctor)           cmd_doctor "$@" ;;
    update)           cmd_update "$@" ;;
    db)               cmd_db "$@" ;;
    rebuild-branding) cmd_rebuild_branding ;;
    uninstall)        cmd_uninstall "$@" ;;
    help|-h|--help)   cmd_help ;;
    *) err "Unknown command '\${cmd}'. Run 'starmeet' for the menu or 'starmeet help'." ;;
  esac
}

main "$@"
`;
}

function generateResizeLogoSh(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet Auto Logo Resizer
# Downloads a logo from URL (or reads local file), trims excess padding,
# preserves aspect ratio, and generates all exact Jitsi Meet asset sizes.
# ==============================================================================
set -euo pipefail

LOGO_SRC="\${1:-}"
OUT_DIR="\${2:-./branding/assets}"
PRIMARY_COLOR="\${3:-${palette.base}}"
APP_NAME="\${4:-${sanitizeShellSingleQuote(config.appName)}}"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
FALLBACK_SVG="\${SCRIPT_DIR}/../assets/default-logo.svg"

mkdir -p "\${OUT_DIR}"
TMP_DIR="\$(mktemp -d)"
trap 'rm -rf "\${TMP_DIR}"' EXIT

RAW_FILE="\${TMP_DIR}/source_logo"

if [[ -z "\${LOGO_SRC}" ]]; then
  cp "\${FALLBACK_SVG}" "\${RAW_FILE}.svg"
  RAW_FILE="\${RAW_FILE}.svg"
elif [[ "\${LOGO_SRC}" =~ ^https?:// ]]; then
  echo "[resize-logo] Downloading logo from \${LOGO_SRC}..."
  if ! curl -fsSL --max-time 20 "\${LOGO_SRC}" -o "\${RAW_FILE}"; then
    echo "[resize-logo] Download failed; falling back to built-in StarMeet vector logo."
    cp "\${FALLBACK_SVG}" "\${RAW_FILE}.svg"
    RAW_FILE="\${RAW_FILE}.svg"
  fi
elif [[ -f "\${LOGO_SRC}" ]]; then
  cp "\${LOGO_SRC}" "\${RAW_FILE}"
else
  echo "[resize-logo] Logo path not found; using built-in StarMeet vector logo."
  cp "\${FALLBACK_SVG}" "\${RAW_FILE}.svg"
  RAW_FILE="\${RAW_FILE}.svg"
fi

IM_CMD=""
if command -v magick >/dev/null 2>&1; then
  IM_CMD="magick"
elif command -v convert >/dev/null 2>&1; then
  IM_CMD="convert"
fi

if [[ -n "\${IM_CMD}" ]]; then
  echo "[resize-logo] Using ImageMagick (\${IM_CMD}) to normalize logo dimensions..."

  # 1. Normalize to clean trimmed PNG master (512px max)
  \${IM_CMD} -background none "\${RAW_FILE}" -trim +repage -resize "460x460>" "\${TMP_DIR}/master.png"

  # 2. Jitsi Watermark (240x80 max, transparent background, crisp aspect-ratio fit)
  \${IM_CMD} -background none "\${TMP_DIR}/master.png" -resize "220x68>" -gravity center -extent 240x80 "\${OUT_DIR}/watermark.png"

  # 3. Multi-size Favicon (16x16, 32x32, 48x48)
  \${IM_CMD} -background none "\${TMP_DIR}/master.png" -define icon:auto-resize=48,32,16 "\${OUT_DIR}/favicon.ico"

  # 4. Apple Touch Icon (180x180 padded square on brand backdrop)
  \${IM_CMD} -size 180x180 xc:"\${PRIMARY_COLOR}" \\
    \\( "\${TMP_DIR}/master.png" -resize "124x124>" \\) \\
    -gravity center -composite "\${OUT_DIR}/apple-touch-icon.png"

  # 5. PWA Icons (192x192 & 512x512)
  \${IM_CMD} -size 192x192 xc:"\${PRIMARY_COLOR}" \\
    \\( "\${TMP_DIR}/master.png" -resize "132x132>" \\) \\
    -gravity center -composite "\${OUT_DIR}/logo-192.png"

  \${IM_CMD} -size 512x512 xc:"\${PRIMARY_COLOR}" \\
    \\( "\${TMP_DIR}/master.png" -resize "340x340>" \\) \\
    -gravity center -composite "\${OUT_DIR}/logo-512.png"

  # 6. Social / OpenGraph Preview Card (1200x630)
  \${IM_CMD} -size 1200x630 xc:"\${PRIMARY_COLOR}" \\
    \\( "\${TMP_DIR}/master.png" -resize "280x280>" \\) \\
    -gravity center -geometry +0-40 -composite "\${OUT_DIR}/og-preview.png"

  echo "[resize-logo] Generated 6 normalized logo assets in \${OUT_DIR}:"
  ls -lh "\${OUT_DIR}/watermark.png" "\${OUT_DIR}/favicon.ico" "\${OUT_DIR}/apple-touch-icon.png" "\${OUT_DIR}/logo-192.png" "\${OUT_DIR}/logo-512.png" "\${OUT_DIR}/og-preview.png"
elif command -v python3 >/dev/null 2>&1; then
  echo "[resize-logo] ImageMagick not found; using Python Pillow fallback..."
  python3 - "\${RAW_FILE}" "\${OUT_DIR}" "\${PRIMARY_COLOR}" <<'PYEOF'
import sys, os
from PIL import Image, ImageOps

src, out_dir, bg = sys.argv[1], sys.argv[2], sys.argv[3]
img = Image.open(src).convert("RGBA")
bbox = img.getbbox()
if bbox:
    img = img.crop(bbox)

def fit_on_canvas(im, size, bg_color=None, pad_ratio=0.72):
    w, h = size
    canvas = Image.new("RGBA", (w, h), bg_color if bg_color else (0, 0, 0, 0))
    copy = im.copy()
    copy.thumbnail((int(w * pad_ratio), int(h * pad_ratio)), Image.Resampling.LANCZOS)
    x = (w - copy.width) // 2
    y = (h - copy.height) // 2
    canvas.alpha_composite(copy, (x, y))
    return canvas

fit_on_canvas(img, (240, 80), None, 0.88).save(os.path.join(out_dir, "watermark.png"))
fit_on_canvas(img, (48, 48), None, 0.90).save(os.path.join(out_dir, "favicon.ico"), sizes=[(16,16),(32,32),(48,48)])
fit_on_canvas(img, (180, 180), bg, 0.68).save(os.path.join(out_dir, "apple-touch-icon.png"))
fit_on_canvas(img, (192, 192), bg, 0.68).save(os.path.join(out_dir, "logo-192.png"))
fit_on_canvas(img, (512, 512), bg, 0.66).save(os.path.join(out_dir, "logo-512.png"))
fit_on_canvas(img, (1200, 630), bg, 0.45).save(os.path.join(out_dir, "og-preview.png"))
print("[resize-logo] Python Pillow successfully generated all 6 logo sizes.")
PYEOF
else
  echo "[resize-logo] Neither ImageMagick nor Python Pillow found; populating required asset filenames."
  for target in watermark.png favicon.ico apple-touch-icon.png logo-192.png logo-512.png og-preview.png; do
    cp "\${RAW_FILE}" "\${OUT_DIR}/\${target}"
  done
fi
`;
}

function generateDockerCompose(config: StarMeetConfig): string {
  const jibriBlock = config.features.enableRecording
    ? `
  jibri:
    image: jitsi/jibri:stable
    restart: unless-stopped
    profiles: ["recording"]
    volumes:
      - \${CONFIG}/jibri:/config:Z
      - ./recordings:/config/recordings:Z
    cap_add:
      - SYS_ADMIN
      - NET_BIND_SERVICE
    devices:
      - /dev/snd:/dev/snd
    environment:
      - XMPP_AUTH_DOMAIN=auth.meet.jitsi
      - XMPP_DOMAIN=meet.jitsi
      - XMPP_INTERNAL_MUC_DOMAIN=internal-muc.meet.jitsi
      - XMPP_MUC_DOMAIN=muc.meet.jitsi
      - XMPP_RECORDER_DOMAIN=recorder.meet.jitsi
      - JIBRI_XMPP_USER=jibri
      - JIBRI_XMPP_PASSWORD=\${JIBRI_XMPP_PASSWORD}
      - JIBRI_RECORDER_USER=recorder
      - JIBRI_RECORDER_PASSWORD=\${JIBRI_RECORDER_PASSWORD}
      - TZ=\${TZ}
    networks:
      meet.jitsi:
`
    : '';

  return `# ==============================================================================
# StarMeet — Custom Jitsi Meet Docker Compose Stack
# Repository: https://github.com/${config.repoOwner}/${config.repoName}
# Ports: HTTP=\${HTTP_PORT:-${config.httpPort}} | HTTPS=\${HTTPS_PORT:-${config.httpsPort}} | JVB=\${JVB_PORT:-${config.jvbPort}}/udp
# ==============================================================================
name: starmeet

services:
  web:
    image: jitsi/web:stable
    restart: unless-stopped
    ports:
      - "\${HTTP_PORT:-${config.httpPort}}:80"
      - "\${HTTPS_PORT:-${config.httpsPort}}:443"
    volumes:
      - \${CONFIG}/web:/config:Z
      - \${CONFIG}/web/crontabs:/var/spool/cron/crontabs:Z
      - \${CONFIG}/transcripts:/usr/share/jitsi-meet/transcripts:Z
      # Custom StarMeet Branding, Favicon, Admin Panel & Auto-Resized Logo Mounts
      - ./branding/custom-interface_config.js:/config/custom-interface_config.js:ro
      - ./branding/custom-config.js:/config/custom-config.js:ro
      - ./branding/custom.css:/usr/share/jitsi-meet/css/custom.css:ro
      - ./branding/title.html:/usr/share/jitsi-meet/title.html:ro
      - ./branding/head.html:/usr/share/jitsi-meet/head.html:ro
      - ./branding/admin.html:/usr/share/jitsi-meet/admin/index.html:ro
      - ./branding/assets/watermark.png:/usr/share/jitsi-meet/images/watermark.png:ro
      - ./branding/assets/favicon.ico:/usr/share/jitsi-meet/favicon.ico:ro
      - ./branding/assets/favicon.ico:/usr/share/jitsi-meet/images/favicon.ico:ro
      - ./branding/assets/apple-touch-icon.png:/usr/share/jitsi-meet/images/apple-touch-icon.png:ro
      - ./branding/assets/logo-192.png:/usr/share/jitsi-meet/images/logo-192.png:ro
      - ./branding/assets/og-preview.png:/usr/share/jitsi-meet/images/og-preview.png:ro
      - ./data/avatars:/usr/share/jitsi-meet/images/avatars:ro
    environment:
      - ENABLE_LETSENCRYPT=\${ENABLE_LETSENCRYPT:-0}
      - LETSENCRYPT_DOMAIN=\${LETSENCRYPT_DOMAIN:-${config.domain}}
      - LETSENCRYPT_EMAIL=\${LETSENCRYPT_EMAIL:-${config.adminEmail}}
      - ENABLE_HTTP_REDIRECT=\${ENABLE_HTTP_REDIRECT:-1}
      - PUBLIC_URL=\${PUBLIC_URL:-${getPublicMeetUrl(config)}}
      - XMPP_DOMAIN=meet.jitsi
      - XMPP_AUTH_DOMAIN=auth.meet.jitsi
      - XMPP_GUEST_DOMAIN=guest.meet.jitsi
      - XMPP_BOSH_URL_BASE=http://prosody:5280
      - XMPP_MUC_DOMAIN=muc.meet.jitsi
      - ENABLE_XMPP_WEBSOCKET=\${ENABLE_XMPP_WEBSOCKET:-1}
      - ENABLE_COLIBRI_WEBSOCKET=\${ENABLE_COLIBRI_WEBSOCKET:-1}
      - COLIBRI_WEBSOCKET_JVB_LOOKUP_NAME=jvb
      - ENABLE_AUTH=\${ENABLE_AUTH:-0}
      - ENABLE_GUESTS=\${ENABLE_GUESTS:-1}
      - ENABLE_LOBBY=\${ENABLE_LOBBY:-${config.features.enableLobby ? 1 : 0}}
      - DEFAULT_LANGUAGE=\${STARMEET_DEFAULT_LANG:-${config.defaultLanguage}}
      - TZ=\${TZ:-${config.timezone}}
    healthcheck:
      test: ["CMD-SHELL", "curl -kfsS https://localhost:443/ || curl -fsS http://localhost:80/ || exit 1"]
      interval: 30s
      timeout: 10s
      retries: 3
    networks:
      meet.jitsi:

  prosody:
    image: jitsi/prosody:stable
    restart: unless-stopped
    expose:
      - "5222"
      - "5347"
      - "5280"
    volumes:
      - \${CONFIG}/prosody/config:/config:Z
      - \${CONFIG}/prosody/prosody-plugins-custom:/prosody-plugins-custom:Z
    environment:
      - AUTH_TYPE=\${AUTH_TYPE:-internal}
      - ENABLE_AUTH=\${ENABLE_AUTH:-0}
      - ENABLE_GUESTS=\${ENABLE_GUESTS:-1}
      - ENABLE_LOBBY=\${ENABLE_LOBBY:-${config.features.enableLobby ? 1 : 0}}
      - ENABLE_XMPP_WEBSOCKET=\${ENABLE_XMPP_WEBSOCKET:-1}
      - XMPP_DOMAIN=meet.jitsi
      - XMPP_AUTH_DOMAIN=auth.meet.jitsi
      - XMPP_GUEST_DOMAIN=guest.meet.jitsi
      - XMPP_MUC_DOMAIN=muc.meet.jitsi
      - XMPP_INTERNAL_MUC_DOMAIN=internal-muc.meet.jitsi
      - JICOFO_AUTH_USER=focus
      - JICOFO_AUTH_PASSWORD=\${JICOFO_AUTH_PASSWORD}
      - JVB_AUTH_USER=jvb
      - JVB_AUTH_PASSWORD=\${JVB_AUTH_PASSWORD}
      - JVB_BREWERY_MUC=jvbbrewery
      - PUBLIC_URL=\${PUBLIC_URL:-${getPublicMeetUrl(config)}}
      - TZ=\${TZ:-${config.timezone}}
    networks:
      meet.jitsi:
        aliases:
          - xmpp.meet.jitsi

  jicofo:
    image: jitsi/jicofo:stable
    restart: unless-stopped
    volumes:
      - \${CONFIG}/jicofo:/config:Z
    environment:
      - AUTH_TYPE=\${AUTH_TYPE:-internal}
      - ENABLE_AUTH=\${ENABLE_AUTH:-0}
      - XMPP_DOMAIN=meet.jitsi
      - XMPP_AUTH_DOMAIN=auth.meet.jitsi
      - XMPP_GUEST_DOMAIN=guest.meet.jitsi
      - XMPP_INTERNAL_MUC_DOMAIN=internal-muc.meet.jitsi
      - XMPP_MUC_DOMAIN=muc.meet.jitsi
      - XMPP_SERVER=prosody
      - JICOFO_AUTH_USER=focus
      - JICOFO_AUTH_PASSWORD=\${JICOFO_AUTH_PASSWORD}
      - JVB_BREWERY_MUC=jvbbrewery
      - TZ=\${TZ:-${config.timezone}}
    depends_on:
      - prosody
    networks:
      meet.jitsi:

  jvb:
    image: jitsi/jvb:stable
    restart: unless-stopped
    ports:
      - "\${JVB_PORT:-${config.jvbPort}}:10000/udp"
    volumes:
      - \${CONFIG}/jvb:/config:Z
    environment:
      - DOCKER_HOST_ADDRESS=\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-${config.domain}}}
      - JVB_ADVERTISE_IPS=\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-${config.domain}}}
      - XMPP_AUTH_DOMAIN=auth.meet.jitsi
      - XMPP_INTERNAL_MUC_DOMAIN=internal-muc.meet.jitsi
      - XMPP_SERVER=prosody
      - JVB_AUTH_USER=jvb
      - JVB_AUTH_PASSWORD=\${JVB_AUTH_PASSWORD}
      - JVB_MUC_NICKNAME=jvb1
      - JVB_BREWERY_MUC=jvbbrewery
      - JVB_PORT=\${JVB_PORT:-${config.jvbPort}}
      - ENABLE_COLIBRI_WEBSOCKET=\${ENABLE_COLIBRI_WEBSOCKET:-1}
      - PUBLIC_URL=\${PUBLIC_URL:-${getPublicMeetUrl(config)}}
      - TZ=\${TZ:-${config.timezone}}
    depends_on:
      - prosody
    networks:
      meet.jitsi:

  portal:
    build:
      context: ./portal
      dockerfile: Dockerfile
    restart: \${RESTART_POLICY:-unless-stopped}
    ports:
      - "\${PORTAL_PORT:-${config.portalPort || 3080}}:3080"
    volumes:
      - ./data:/data
    environment:
      - PORTAL_PORT=3080
      - JITSI_WEB_HOST=web
      - JITSI_WEB_PORT=443
      - HTTP_PORT=\${HTTP_PORT:-${config.httpPort}}
      - HTTPS_PORT=\${HTTPS_PORT:-${config.httpsPort}}
      - SERVER_IP=\${SERVER_IP:-\${DOCKER_HOST_ADDRESS:-}}
      - STARMEET_REDIRECT_DOMAIN=\${STARMEET_REDIRECT_DOMAIN:-}
      - STARMEET_SSL_MODE=\${STARMEET_SSL_MODE:-self-signed}
      - PORTAL_PROXY_PATH=\${PORTAL_PROXY_PATH:-/}
      - HTTPS_PROXY_PATH=\${HTTPS_PROXY_PATH:-/meet}
      - HTTP_PROXY_PATH=\${HTTP_PROXY_PATH:-/http}
      - JVB_PROXY_PATH=\${JVB_PROXY_PATH:-/colibri-ws}
      - STARMEET_DB_PATH=/data/starmeet.db
      - STARMEET_APP_NAME=\${STARMEET_APP_NAME:-${sanitizeEnvValue(config.appName)}}
      - STARMEET_SUBTITLE=\${STARMEET_SUBTITLE:-${sanitizeEnvValue(config.welcomeSubtitle)}}
      - STARMEET_PRIMARY_COLOR=\${STARMEET_PRIMARY_COLOR:-${deriveBrandPalette(config.primaryColor).base}}
      - PUBLIC_URL=\${PUBLIC_URL}
      - TZ=\${TZ:-${config.timezone}}
    networks:
      meet.jitsi:
${jibriBlock}
networks:
  meet.jitsi:
    driver: bridge
`;
}

function generateEnvExample(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  return `# ==============================================================================
# StarMeet Environment Configuration Template
# Repository: https://github.com/${config.repoOwner}/${config.repoName}
# Copy to .env or run ./install.sh to auto-generate strong secrets.
# ==============================================================================

CONFIG=/opt/starmeet/config

# --- Branding ---
STARMEET_APP_NAME="${sanitizeEnvValue(config.appName)}"
STARMEET_SUBTITLE="${sanitizeEnvValue(config.welcomeSubtitle)}"
STARMEET_PRIMARY_COLOR="${palette.base}"
STARMEET_THEME_MODE="${config.themeMode}"
STARMEET_DEFAULT_LANG="${config.defaultLanguage}"
STARMEET_LOGO_SOURCE="${sanitizeEnvValue(config.logoUrl)}"
STARMEET_SSL_MODE="${config.sslMode}"

# --- Network, Server IP & Per-Port Reverse Proxy Paths ---
SERVER_IP=127.0.0.1
STARMEET_REDIRECT_DOMAIN=
PORTAL_PROXY_PATH=/
HTTPS_PROXY_PATH=/meet
HTTP_PROXY_PATH=/http
JVB_PROXY_PATH=/colibri-ws
HTTP_PORT=${config.httpPort}
HTTPS_PORT=${config.httpsPort}
JVB_PORT=${config.jvbPort}
PORTAL_PORT=${config.portalPort || 3080}
STARMEET_DB_PATH=/data/starmeet.db
PUBLIC_URL=${getPublicMeetUrl(config)}
DOCKER_HOST_ADDRESS=127.0.0.1
TZ=${sanitizeEnvValue(config.timezone)}

# --- Complementary Features ---
ENABLE_AUTH=0
ENABLE_GUESTS=1
ENABLE_XMPP_WEBSOCKET=1
ENABLE_COLIBRI_WEBSOCKET=1
AUTH_TYPE=internal
ENABLE_LOBBY=${config.features.enableLobby ? 1 : 0}
ENABLE_LETSENCRYPT=${config.sslMode === 'letsencrypt' ? 1 : 0}
LETSENCRYPT_DOMAIN=${sanitizeEnvValue(config.domain)}
LETSENCRYPT_EMAIL=${sanitizeEnvValue(config.adminEmail)}
ENABLE_HTTP_REDIRECT=1

# --- Secrets (auto-generated via openssl rand -hex 16 during install.sh) ---
JICOFO_AUTH_PASSWORD=CHANGE_ME_JICOFO_SECRET
JVB_AUTH_PASSWORD=CHANGE_ME_JVB_SECRET
JIGASI_XMPP_PASSWORD=CHANGE_ME_JIGASI_SECRET
JIBRI_RECORDER_PASSWORD=CHANGE_ME_JIBRI_RECORDER_SECRET
JIBRI_XMPP_PASSWORD=CHANGE_ME_JIBRI_XMPP_SECRET
`;
}

function generateInterfaceConfigJs(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  const safeName = sanitizeJsString(config.appName || 'StarMeet');
  const bg = config.themeMode === 'dark' ? palette.darkSurface : '#F8FAFC';

  return `// ==============================================================================
// StarMeet Custom Jitsi Meet Interface Configuration
// Repository: https://github.com/${config.repoOwner}/${config.repoName}
// ==============================================================================
interfaceConfig.APP_NAME = '${safeName}';
interfaceConfig.NATIVE_APP_NAME = '${safeName}';
interfaceConfig.PROVIDER_NAME = '${safeName}';
interfaceConfig.DEFAULT_BACKGROUND = '${bg}';
interfaceConfig.DEFAULT_WELCOME_PAGE_LOGO_URL = 'images/watermark.png';
interfaceConfig.DEFAULT_LOGO_URL = 'images/watermark.png';
interfaceConfig.JITSI_WATERMARK_LINK = '${getPublicMeetUrl(config)}';
interfaceConfig.BRAND_WATERMARK_LINK = '${getPublicMeetUrl(config)}';
interfaceConfig.SHOW_JITSI_WATERMARK = ${config.features.hideJitsiWatermark ? 'false' : 'true'};
interfaceConfig.SHOW_WATERMARK_FOR_GUESTS = true;
interfaceConfig.SHOW_BRAND_WATERMARK = true;
interfaceConfig.SHOW_POWERED_BY = false;
interfaceConfig.SHOW_PROMOTIONAL_CLOSE_PAGE = false;
interfaceConfig.GENERATE_ROOMNAMES_ON_WELCOME_PAGE = true;
interfaceConfig.DISPLAY_WELCOME_FOOTER = false;
interfaceConfig.HIDE_INVITE_MORE_HEADER = false;
interfaceConfig.MOBILE_APP_PROMO = false;
interfaceConfig.DISABLE_JOIN_LEAVE_NOTIFICATIONS = false;
interfaceConfig.TOOLBAR_ALWAYS_VISIBLE = false;
interfaceConfig.SETTINGS_SECTIONS = ['devices', 'language', 'moderator', 'profile', 'sounds'];
`;
}

function generateCustomConfigJs(config: StarMeetConfig): string {
  const safeName = sanitizeJsString(config.appName || 'StarMeet');
  const paths = resolveProxyPaths(config);
  const httpsProxySuffix = paths.https && paths.https !== '/' ? sanitizeJsString(paths.https) : '';
  return `// ==============================================================================
// StarMeet Runtime Config Overrides (Jitsi Meet)
// Dynamically binds BOSH & WebSocket to active browser origin & optional subpath proxy
// Preserves userInfo.displayName & config.subject synced from StarMeet Panel
// ==============================================================================
config.defaultLanguage = '${config.defaultLanguage}';
config.prejoinConfig = {
  enabled: ${config.features.enablePrejoinPage ? 'true' : 'false'},
  hideDisplayName: false,
};
if (!config.subject) {
  config.subject = '${safeName}';
}
if (typeof window !== 'undefined' && window.location) {
  var _smOrigin = window.location.origin;
  var _smWsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  var _smProxyPath = '${httpsProxySuffix}';
  var _smBasePath = (_smProxyPath && (window.location.pathname === _smProxyPath || window.location.pathname.indexOf(_smProxyPath + '/') === 0)) ? _smProxyPath : '';
  config.bosh = _smOrigin + _smBasePath + '/http-bind';
  config.websocket = _smWsProto + '//' + window.location.host + _smBasePath + '/xmpp-websocket';
  config.websocketKeepAliveUrl = _smOrigin + _smBasePath + '/_unlock';
}
config.p2p = {
  enabled: true,
};
config.disableDeepLinking = true;
config.disableThirdPartyRequests = false;
config.gravatar = { disabled: true };
config.enableWelcomePage = false;
config.enableClosePage = false;
config.resolution = 720;
config.constraints = {
  video: {
    height: { ideal: 720, max: 1080, min: 240 },
  },
};
config.lobby = {
  autoKnock: ${config.features.enableLobby ? 'true' : 'false'},
  enableChat: ${config.features.enableLobby ? 'true' : 'false'},
};
config.hideConferenceTimer = false;
config.conferenceInfo = {
  alwaysVisible: ['recording'],
  autoHide: ['subject', 'conference-timer'],
};
config.analytics = {
  disabled: true,
};
`;
}

function generateCustomCss(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  const importLine = config.features.enablePersianRtl
    ? `@import url('https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&display=swap');\n`
    : '';
  return `${importLine}/* ==============================================================================
 * StarMeet Full Neo-Brutalism Theme for Jitsi Meet
 * Primary Color: ${palette.base} | Accent: #FFE600 | Ink: #111111
 * ============================================================================== */
:root {
  --starmeet-primary: ${palette.base};
  --starmeet-primary-hover: ${palette.hover};
  --starmeet-on-primary: ${palette.textOnPrimary};
}
${buildJitsiNeoBrutalismCssBody(config.features.enablePersianRtl)}`;
}

function generateBackupSh(config: StarMeetConfig): string {
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet Automated Backup Script
# Repository: https://github.com/${config.repoOwner}/${config.repoName}
# ==============================================================================
set -euo pipefail

INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"
BACKUP_DIR="\${INSTALL_DIR}/backups"
RETENTION_DAYS=14
STAMP="\$(date +%Y%m%d-%H%M%S)"
ARCHIVE="\${BACKUP_DIR}/starmeet-backup-\${STAMP}.tar.gz"

mkdir -p "\${BACKUP_DIR}"
cd "\${INSTALL_DIR}"

echo "[backup] Archiving .env, branding assets, and Prosody user data..."
tar -czf "\${ARCHIVE}" \\
  .env \\
  branding \\
  docker-compose.yml \\
  config/prosody/config/data 2>/dev/null || tar -czf "\${ARCHIVE}" .env branding docker-compose.yml

# Prune old backups beyond retention window
find "\${BACKUP_DIR}" -type f -name "starmeet-backup-*.tar.gz" -mtime +\${RETENTION_DAYS} -delete 2>/dev/null || true

echo "[OK] Backup saved: \${ARCHIVE} (\$(du -h "\${ARCHIVE}" | cut -f1))"
`;
}

function generateSslSetupSh(config: StarMeetConfig): string {
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet SSL Setup Helper (Self-Signed or Let's Encrypt)
# Repository: https://github.com/${config.repoOwner}/${config.repoName}
# ==============================================================================
set -euo pipefail

INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"
source "\${INSTALL_DIR}/.env"

CERT_DIR="\${INSTALL_DIR}/config/web/keys"
mkdir -p "\${CERT_DIR}"

if [[ "\${STARMEET_SSL_MODE}" == "letsencrypt" ]]; then
  echo "[ssl] Enabling Let's Encrypt in Jitsi Web container for \${LETSENCRYPT_DOMAIN}..."
  sed -i 's/^ENABLE_LETSENCRYPT=.*/ENABLE_LETSENCRYPT=1/' "\${INSTALL_DIR}/.env"
  docker compose --project-directory "\${INSTALL_DIR}" up -d --force-recreate web
  echo "[OK] Let's Encrypt certificate provisioning triggered."
else
  echo "[ssl] Generating 365-day self-signed TLS certificate for \${DOCKER_HOST_ADDRESS}..."
  openssl req -x509 -nodes -days 365 -newkey rsa:2048 \\
    -keyout "\${CERT_DIR}/cert.key" \\
    -out "\${CERT_DIR}/cert.crt" \\
    -subj "/CN=\${DOCKER_HOST_ADDRESS}/O=\${STARMEET_APP_NAME}"
  docker compose --project-directory "\${INSTALL_DIR}" restart web
  echo "[OK] Self-signed TLS certificate installed in \${CERT_DIR}."
fi
`;
}

function generateNginxProxyConf(config: StarMeetConfig): string {
  const domain = sanitizeEnvValue(config.domain) || 'meet.example.com';
  const paths = resolveProxyPaths(config);
  const portalPort = config.portalPort || 3080;
  const portalBlock =
    paths.portal !== '/'
      ? `    # StarMeet Local Portal Panel (${portalPort}) on path ${paths.portal}
    location = ${paths.portal} { return 301 ${paths.portal}/; }
    location ^~ ${paths.portal}/ {
        proxy_pass http://127.0.0.1:${portalPort}/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }`
      : `    # StarMeet Local Portal Panel (${portalPort}) on root /
    location / {
        proxy_pass http://127.0.0.1:${portalPort};
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }`;

  const jitsiRootAssetsBlock =
    paths.https !== '/'
      ? `    # Jitsi root-relative assets & signaling (prevents Missing /libs/lib-jitsi-meet.min.js on subpath ${paths.https})
    location ~ ^/(libs|css|images|static|fonts|lang|sounds|about|admin)/ {
        proxy_pass https://127.0.0.1:${config.httpsPort};
        proxy_ssl_verify off;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ~ ^/(config\\.js|interface_config\\.js|external_api\\.js|logging_config\\.js|manifest\\.json|pwa-worker\\.js|http-bind|xmpp-websocket|_unlock)$ {
        proxy_pass https://127.0.0.1:${config.httpsPort};
        proxy_ssl_verify off;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        tcp_nodelay on;
    }

`
      : '';

  const portalBlockedTarget = paths.portal !== '/' ? `${paths.portal}/?blocked=direct` : '/?blocked=direct';
  const httpsBlock =
    paths.https !== '/'
      ? `    # Jitsi Meet HTTPS Port (${config.httpsPort}) on path ${paths.https} (direct root blocked -> Portal)
    location = ${paths.https} { return 302 ${portalBlockedTarget}; }
    location = ${paths.https}/ { return 302 ${portalBlockedTarget}; }
    location ^~ ${paths.https}/ {
        proxy_pass https://127.0.0.1:${config.httpsPort}/;
        proxy_ssl_verify off;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 900s;
        tcp_nodelay on;
    }`
      : `    # Jitsi Meet HTTPS Port (${config.httpsPort}) on root /
    location / {
        proxy_pass https://127.0.0.1:${config.httpsPort};
        proxy_ssl_verify off;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 900s;
        tcp_nodelay on;
    }`;

  const httpBlock =
    paths.http && paths.http !== '/' && paths.http !== paths.https && paths.http !== paths.portal
      ? `
    # Jitsi HTTP Port (${config.httpPort}) on path ${paths.http}
    location = ${paths.http} { return 301 ${paths.http}/; }
    location ^~ ${paths.http}/ {
        proxy_pass http://127.0.0.1:${config.httpPort}/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
`
      : '';

  return `# ==============================================================================
# StarMeet Per-Port Path Nginx Reverse Proxy Configuration
# Routes all StarMeet ports cleanly on ONE domain using distinct URL paths:
#   Portal (${portalPort})  -> https://${domain}${paths.portal}
#   Meet   (${config.httpsPort})  -> https://${domain}${paths.https}
#   HTTP   (${config.httpPort})  -> ${paths.http ? `https://${domain}${paths.http}` : 'disabled'}
#   JVB WS (${config.jvbPort}) -> wss://${domain}${paths.jvb}  (UDP ${config.jvbPort}/udp connects directly to Server IP)
# Place in /etc/nginx/sites-available/starmeet.conf and symlink to sites-enabled
# ==============================================================================
server {
    listen 80;
    server_name ${domain};
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name ${domain};

    ssl_certificate     /etc/letsencrypt/live/${domain}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${domain}/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    client_max_body_size 50M;

    # JVB Colibri WebSocket Media Signaling
    location ^~ ${paths.jvb} {
        proxy_pass https://127.0.0.1:${config.httpsPort}/colibri-ws;
        proxy_ssl_verify off;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        tcp_nodelay on;
    }

${jitsiRootAssetsBlock}${httpsBlock}
${httpBlock}
${portalBlock}
}
`;
}

function generateUpgradeSh(config: StarMeetConfig): string {
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet Quick-Link Legacy & Live Updater Bootstrapper
# Repository: https://github.com/${repoFull}
# Always fetches the latest update.sh (cache-busted), updates the local updater
# itself, and upgrades any older StarMeet installation cleanly.
# Quick Usage:
#   curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/upgrade.sh | sudo bash
# ==============================================================================
set -euo pipefail

REPO_SLUG="${repoFull}"
BRANCH="\${STARMEET_BRANCH:-main}"
INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"

if [[ "\${EUID}" -ne 0 ]]; then
  printf "[ERR] Please run upgrade.sh as root or with sudo.\\n" >&2
  exit 1
fi

CACHE_BUST="$(date +%s)"
UPDATER_URL="https://raw.githubusercontent.com/\${REPO_SLUG}/\${BRANCH}/update.sh?t=\${CACHE_BUST}"
TMP_UPDATER="$(mktemp /tmp/starmeet-quick-update.XXXXXX.sh)"
trap 'rm -f "\${TMP_UPDATER}"' EXIT

printf "[upgrade] Fetching latest StarMeet updater from GitHub (\${REPO_SLUG}@\${BRANCH})...\\n"
curl -fsSL --retry 2 --connect-timeout 15 --max-time 60 "\${UPDATER_URL}" -o "\${TMP_UPDATER}"

if ! head -n 1 "\${TMP_UPDATER}" | grep -q '^#!'; then
  printf "[ERR] Downloaded updater is invalid. Check your connection to GitHub.\\n" >&2
  exit 1
fi

chmod 0755 "\${TMP_UPDATER}"
if [[ -d "\${INSTALL_DIR}" ]]; then
  cp "\${TMP_UPDATER}" "\${INSTALL_DIR}/update.sh"
  chmod 0755 "\${INSTALL_DIR}/update.sh"
fi

exec env STARMEET_DIR="\${INSTALL_DIR}" STARMEET_BRANCH="\${BRANCH}" bash "\${TMP_UPDATER}" --no-self-update "$@"
`;
}

function generateUpdateSh(config: StarMeetConfig): string {
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  const palette = deriveBrandPalette(config.primaryColor);
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet Self-Updating Standalone Updater (GitHub Release + SQLite + Docker)
# Repository: https://github.com/${repoFull}
# Works on both new and older installations (with or without .git).
# Automatically updates itself first, syncs all newly added files/folders,
# migrates .env & local SQLite DB, and rebuilds containers without data loss.
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/update.sh | sudo bash
#   curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/upgrade.sh | sudo bash
#   sudo bash update.sh [--skip-docker] [--branch main] [--dir /opt/starmeet]
# ==============================================================================
set -euo pipefail

INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"
REPO_SLUG="${repoFull}"
BRANCH="\${STARMEET_BRANCH:-main}"
REPO_GIT_URL="https://github.com/\${REPO_SLUG}.git"
REPO_TAR_URL="https://github.com/\${REPO_SLUG}/archive/refs/heads/\${BRANCH}.tar.gz"
SKIP_DOCKER="0"
NO_SELF_UPDATE="0"
ORIG_ARGS=("$@")

C_RESET='\\033[0m'
C_BOLD='\\033[1m'
C_BLUE='\\033[0;34m'
C_CYAN='\\033[0;36m'
C_GREEN='\\033[0;32m'
C_AMBER='\\033[0;33m'
C_RED='\\033[0;31m'

info() { printf "\${C_BLUE}[update]\${C_RESET} %s\\n" "$1"; }
ok()   { printf "\${C_GREEN}[OK]\${C_RESET} %s\\n" "$1"; }
warn() { printf "\${C_AMBER}[WARN]\${C_RESET} %s\\n" "$1"; }
err()  { printf "\${C_RED}[ERR]\${C_RESET} %s\\n" "$1" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-docker)    SKIP_DOCKER="1"; shift ;;
    --no-self-update) NO_SELF_UPDATE="1"; shift ;;
    --branch)         BRANCH="\${2:-main}"; REPO_TAR_URL="https://github.com/\${REPO_SLUG}/archive/refs/heads/\${BRANCH}.tar.gz"; shift 2 ;;
    --dir)            INSTALL_DIR="\${2:-/opt/starmeet}"; shift 2 ;;
    -h|--help)
      printf "Usage: sudo bash update.sh [--skip-docker] [--branch main] [--dir /opt/starmeet]\\n"
      exit 0
      ;;
    *) warn "Ignoring unknown option: $1"; shift ;;
  esac
done

if [[ "\${EUID}" -ne 0 ]]; then
  err "Please run update.sh as root or with sudo."
fi

if [[ ! -d "\${INSTALL_DIR}" ]]; then
  err "StarMeet installation not found at \${INSTALL_DIR}. Run install.sh first."
fi

# 0. Self-update local updater first so even an older local update.sh always runs the latest upgrade logic
if [[ "\${NO_SELF_UPDATE}" != "1" ]] && command -v curl >/dev/null 2>&1; then
  SELF_TMP="$(mktemp /tmp/starmeet-self-update.XXXXXX.sh)"
  SELF_URL="https://raw.githubusercontent.com/\${REPO_SLUG}/\${BRANCH}/update.sh?t=$(date +%s)"
  if curl -fsSL --connect-timeout 10 --max-time 30 "\${SELF_URL}" -o "\${SELF_TMP}" 2>/dev/null && head -n 1 "\${SELF_TMP}" | grep -q '^#!'; then
    chmod 0755 "\${SELF_TMP}"
    cp "\${SELF_TMP}" "\${INSTALL_DIR}/update.sh"
    chmod 0755 "\${INSTALL_DIR}/update.sh"
    ok "Updater refreshed to latest GitHub release (\${REPO_SLUG}@\${BRANCH})."
    exec env STARMEET_DIR="\${INSTALL_DIR}" STARMEET_BRANCH="\${BRANCH}" bash "\${INSTALL_DIR}/update.sh" --no-self-update "\${ORIG_ARGS[@]}"
  else
    rm -f "\${SELF_TMP}"
  fi
fi

TMP_DIR="$(mktemp -d /tmp/starmeet-upgrade.XXXXXX)"
trap 'rm -rf "\${TMP_DIR}"' EXIT

printf "\\n\${C_CYAN}\${C_BOLD}================================================================\${C_RESET}\\n"
printf "\${C_BOLD}  StarMeet Updater — github.com/\${REPO_SLUG} (\${BRANCH})\${C_RESET}\\n"
printf "\${C_CYAN}================================================================\${C_RESET}\\n"

# 1. Pre-update safety snapshot of user configuration, custom logo assets & local SQLite DB
if [[ -f "\${INSTALL_DIR}/.env" ]]; then
  cp "\${INSTALL_DIR}/.env" "\${TMP_DIR}/env.backup"
  info "Preserved existing .env configuration."
fi
if [[ -d "\${INSTALL_DIR}/branding/assets" ]]; then
  mkdir -p "\${TMP_DIR}/assets_backup"
  cp -a "\${INSTALL_DIR}/branding/assets/." "\${TMP_DIR}/assets_backup/" 2>/dev/null || true
fi
if [[ -f "\${INSTALL_DIR}/data/starmeet.db" ]]; then
  mkdir -p "\${TMP_DIR}/db_backup"
  cp -a "\${INSTALL_DIR}/data/starmeet.db"* "\${TMP_DIR}/db_backup/" 2>/dev/null || true
  info "Preserved existing local SQLite database."
fi
if [[ -d "\${INSTALL_DIR}/data/avatars" ]]; then
  mkdir -p "\${TMP_DIR}/avatars_backup"
  cp -a "\${INSTALL_DIR}/data/avatars/." "\${TMP_DIR}/avatars_backup/" 2>/dev/null || true
  info "Preserved user profile avatars."
fi
if [[ -x "\${INSTALL_DIR}/scripts/backup.sh" ]]; then
  info "Creating pre-update backup archive..."
  STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/scripts/backup.sh" >/dev/null 2>&1 || warn "Pre-update backup skipped."
fi

# 2. Fetch latest StarMeet release from GitHub (git clone or tarball fallback)
SRC_DIR="\${TMP_DIR}/repo"
info "Downloading latest StarMeet files from GitHub (\${REPO_SLUG}@\${BRANCH})..."
if command -v git >/dev/null 2>&1 && git clone --depth 1 --branch "\${BRANCH}" "\${REPO_GIT_URL}" "\${SRC_DIR}" >/dev/null 2>&1; then
  COMMIT_SHA="$(git -C "\${SRC_DIR}" rev-parse --short HEAD 2>/dev/null || echo 'latest')"
  ok "Fetched latest GitHub commit (\${COMMIT_SHA}) via git."
else
  info "Using GitHub tarball download fallback..."
  mkdir -p "\${TMP_DIR}/tar"
  curl -fsSL --retry 2 --connect-timeout 15 "\${REPO_TAR_URL}" | tar -xz -C "\${TMP_DIR}/tar"
  SRC_DIR="$(find "\${TMP_DIR}/tar" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  [[ -n "\${SRC_DIR}" && -d "\${SRC_DIR}" ]] || err "Failed to extract GitHub archive from \${REPO_TAR_URL}."
  COMMIT_SHA="tarball-\${BRANCH}"
  ok "Fetched latest GitHub release via tarball."
fi

# 3. Dynamically sync ALL repo scripts, portal files, compose templates & newly added assets
#    Strictly preserves user .env, data/starmeet.db, data/avatars, backups/, config/, and branding/assets/
info "Syncing all StarMeet CLI, scripts, portal files, and new release additions..."
mkdir -p "\${INSTALL_DIR}/bin" "\${INSTALL_DIR}/scripts" "\${INSTALL_DIR}/branding/assets" "\${INSTALL_DIR}/nginx" "\${INSTALL_DIR}/assets" "\${INSTALL_DIR}/portal/public" "\${INSTALL_DIR}/data/avatars"

copy_if_exists() {
  local rel="$1"
  local mode="\${2:-}"
  if [[ -f "\${SRC_DIR}/\${rel}" ]]; then
    mkdir -p "\$(dirname "\${INSTALL_DIR}/\${rel}")"
    cp "\${SRC_DIR}/\${rel}" "\${INSTALL_DIR}/\${rel}"
    if [[ -n "\${mode}" ]]; then
      chmod "\${mode}" "\${INSTALL_DIR}/\${rel}"
    fi
  fi
}

sync_dir_files() {
  local rel_dir="$1"
  local exec_mode="\${2:-}"
  if [[ -d "\${SRC_DIR}/\${rel_dir}" ]]; then
    mkdir -p "\${INSTALL_DIR}/\${rel_dir}"
    cp -a "\${SRC_DIR}/\${rel_dir}/." "\${INSTALL_DIR}/\${rel_dir}/"
    if [[ -n "\${exec_mode}" ]]; then
      find "\${INSTALL_DIR}/\${rel_dir}" -type f -exec chmod "\${exec_mode}" {} +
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
ln -sf "\${INSTALL_DIR}/bin/starmeet" /usr/local/bin/starmeet
ln -sf "\${INSTALL_DIR}/update.sh" /usr/local/bin/starmeet-update
chmod +x "\${INSTALL_DIR}/bin/starmeet" /usr/local/bin/starmeet "\${INSTALL_DIR}/update.sh" /usr/local/bin/starmeet-update

# Restore preserved .env, local SQLite DB, and custom logo assets explicitly
if [[ -f "\${TMP_DIR}/env.backup" ]]; then
  cp "\${TMP_DIR}/env.backup" "\${INSTALL_DIR}/.env"
fi
if [[ -d "\${TMP_DIR}/assets_backup" ]]; then
  cp -a "\${TMP_DIR}/assets_backup/." "\${INSTALL_DIR}/branding/assets/" 2>/dev/null || true
fi
if [[ -d "\${TMP_DIR}/db_backup" ]]; then
  cp -a "\${TMP_DIR}/db_backup/." "\${INSTALL_DIR}/data/" 2>/dev/null || true
fi
if [[ -d "\${TMP_DIR}/avatars_backup" ]]; then
  mkdir -p "\${INSTALL_DIR}/data/avatars"
  cp -a "\${TMP_DIR}/avatars_backup/." "\${INSTALL_DIR}/data/avatars/" 2>/dev/null || true
fi

# Keep local .git remote tracking fresh if installed via git clone
if [[ -d "\${INSTALL_DIR}/.git" ]] && command -v git >/dev/null 2>&1; then
  git -C "\${INSTALL_DIR}" fetch origin "\${BRANCH}" >/dev/null 2>&1 || true
fi

# 4. Migrate missing .env keys from older versions without overwriting user settings
ENV_FILE="\${INSTALL_DIR}/.env"
if [[ -f "\${ENV_FILE}" ]]; then
  ensure_env_key() {
    local key="$1"
    local val="$2"
    if ! grep -q "^\${key}=" "\${ENV_FILE}"; then
      printf '%s=%s\\n' "\${key}" "\${val}" >> "\${ENV_FILE}"
      info "Added new config key \${key} for upgraded version."
    fi
  }

  # Detect real server IPv4 so JVB media & IP-first Portal never disconnect due to a hostname mismatch
  DETECTED_SERVER_IP="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo '127.0.0.1')"
  [[ -z "\${DETECTED_SERVER_IP}" ]] && DETECTED_SERVER_IP="127.0.0.1"

  ensure_env_key "STARMEET_APP_NAME" "\\"${sanitizeEnvValue(config.appName)}\\""
  ensure_env_key "STARMEET_SUBTITLE" "\\"${sanitizeEnvValue(config.welcomeSubtitle)}\\""
  ensure_env_key "STARMEET_PRIMARY_COLOR" "\\"${palette.base}\\""
  ensure_env_key "STARMEET_THEME_MODE" "\\"${config.themeMode}\\""
  ensure_env_key "STARMEET_DEFAULT_LANG" "\\"${config.defaultLanguage}\\""
  ensure_env_key "STARMEET_LOGO_SOURCE" "\\"${sanitizeEnvValue(config.logoUrl)}\\""
  ensure_env_key "STARMEET_SSL_MODE" "\\"${config.sslMode}\\""
  ensure_env_key "STARMEET_REDIRECT_DOMAIN" ""
  ensure_env_key "PORTAL_PROXY_PATH" "\\"/\\""
  ensure_env_key "HTTPS_PROXY_PATH" "\\"/meet\\""
  ensure_env_key "HTTP_PROXY_PATH" "\\"/http\\""
  ensure_env_key "JVB_PROXY_PATH" "\\"/colibri-ws\\""
  ensure_env_key "SERVER_IP" "\${DETECTED_SERVER_IP}"
  ensure_env_key "ENABLE_LOBBY" "${config.features.enableLobby ? 1 : 0}"
  ensure_env_key "ENABLE_GUESTS" "1"
  ensure_env_key "ENABLE_XMPP_WEBSOCKET" "1"
  ensure_env_key "ENABLE_COLIBRI_WEBSOCKET" "1"
  ensure_env_key "PORTAL_PORT" "${config.portalPort || 3080}"
  ensure_env_key "STARMEET_DB_PATH" "/data/starmeet.db"

  # Auto-fix legacy broken Jitsi guest/websocket flags if ENABLE_GUESTS=0 caused room disconnects
  if grep -q '^ENABLE_GUESTS=0' "\${ENV_FILE}"; then
    sed -i 's/^ENABLE_GUESTS=0/ENABLE_GUESTS=1/' "\${ENV_FILE}"
    info "Fixed ENABLE_GUESTS=1 to prevent guest room disconnections."
  fi

  # Auto-import any future non-secret keys added to starmeet.env.example / .env.example
  ENV_TEMPLATE=""
  if [[ -f "\${INSTALL_DIR}/starmeet.env.example" ]]; then
    ENV_TEMPLATE="\${INSTALL_DIR}/starmeet.env.example"
  elif [[ -f "\${INSTALL_DIR}/.env.example" ]]; then
    ENV_TEMPLATE="\${INSTALL_DIR}/.env.example"
  fi
  if [[ -n "\${ENV_TEMPLATE}" ]]; then
    while IFS='=' read -r k v; do
      [[ -z "\${k}" || "\${k}" =~ ^# ]] && continue
      [[ "\${v}" == *"CHANGE_ME"* ]] && continue
      if [[ "\${k}" =~ ^[A-Z0-9_]+$ ]] && ! grep -q "^\${k}=" "\${ENV_FILE}"; then
        printf '%s=%s\\n' "\${k}" "\${v}" >> "\${ENV_FILE}"
        info "Auto-migrated new release key \${k}."
      fi
    done < "\${ENV_TEMPLATE}"
  fi

  # shellcheck disable=SC1090
  source "\${ENV_FILE}"

  # Ensure SERVER_IP is a valid IPv4 for JVB ICE advertisement
  if [[ ! "\${SERVER_IP:-}" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+$ ]]; then
    sed -i "s/^SERVER_IP=.*/SERVER_IP=\${DETECTED_SERVER_IP}/" "\${ENV_FILE}"
    SERVER_IP="\${DETECTED_SERVER_IP}"
    info "Set SERVER_IP=\${SERVER_IP} for reliable JVB WebRTC connections."
  fi

  # 4b. Open Portal Port in UFW if firewall is active (for upgrades from older versions)
  if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi "Status: active"; then
    ufw allow "\${PORTAL_PORT:-3080}/tcp" >/dev/null 2>&1 || true
  fi

  # 4c. Initialize / preserve local SQLite database storage
  if [[ -x "\${INSTALL_DIR}/scripts/init-db.sh" ]]; then
    info "Initializing / verifying local SQLite database at \${INSTALL_DIR}/data/starmeet.db..."
    STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/scripts/init-db.sh" init
  fi

  # 5. Ensure favicon & watermark exist (for upgrades from older versions)
  if [[ ! -f "\${INSTALL_DIR}/branding/assets/favicon.ico" || ! -f "\${INSTALL_DIR}/branding/assets/watermark.png" ]]; then
    info "Generating missing logo/favicon variants for upgraded branding..."
    bash "\${INSTALL_DIR}/scripts/resize-logo.sh" \\
      "\${STARMEET_LOGO_SOURCE:-\${INSTALL_DIR}/assets/default-logo.svg}" \\
      "\${INSTALL_DIR}/branding/assets" \\
      "\${STARMEET_PRIMARY_COLOR:-${palette.base}}" \\
      "\${STARMEET_APP_NAME:-StarMeet}" || warn "Auto logo generation skipped; keeping existing assets."
  fi

  # 6. Rebuild all branding files (title.html, head.html, admin.html, custom.css, custom-interface_config.js)
  info "Rebuilding branding files (favicon, title, welcome page & /admin/ panel)..."
  STARMEET_DIR="\${INSTALL_DIR}" bash "\${INSTALL_DIR}/bin/starmeet" rebuild-branding
fi

# 7. Pull latest Jitsi Meet Docker images & build/recreate local SQLite Portal + Jitsi containers cleanly
if [[ "\${SKIP_DOCKER}" != "1" ]]; then
  if command -v docker >/dev/null 2>&1; then
    info "Pulling latest Jitsi Meet Docker images..."
    docker compose --project-directory "\${INSTALL_DIR}" -f "\${INSTALL_DIR}/docker-compose.yml" pull --ignore-buildable || docker compose --project-directory "\${INSTALL_DIR}" -f "\${INSTALL_DIR}/docker-compose.yml" pull || true
    info "Building local SQLite Portal & recreating containers..."
    docker compose --project-directory "\${INSTALL_DIR}" -f "\${INSTALL_DIR}/docker-compose.yml" up -d --build --remove-orphans
    docker compose --project-directory "\${INSTALL_DIR}" -f "\${INSTALL_DIR}/docker-compose.yml" up -d --force-recreate --no-deps web portal
    ok "StarMeet Portal (SQLite) & Jitsi Meet containers updated and running."
  else
    warn "Docker not found; skipped container image pull."
  fi
else
  info "Skipped Docker image pull (--skip-docker)."
fi

printf "\\n\${C_GREEN}\${C_BOLD}================================================================\${C_RESET}\\n"
printf "\${C_GREEN}\${C_BOLD}  StarMeet Updated Successfully! (\${COMMIT_SHA})\${C_RESET}\\n"
printf "\${C_GREEN}================================================================\${C_RESET}\\n"
if [[ -n "\${PUBLIC_URL:-}" ]]; then
  printf "  Meet URL:      \${C_BOLD}%s\${C_RESET}\\n" "\${PUBLIC_URL}"
  printf "  Portal Panel:  \${C_BOLD}http://%s:%s\${C_RESET}  (Neo-Brutalism Auth & Panel)\\n" "\${DOCKER_HOST_ADDRESS:-localhost}" "\${PORTAL_PORT:-3080}"
  printf "  Admin Panel:   \${C_BOLD}%s\${C_RESET}\\n" "\${PUBLIC_URL%/}/admin/"
  printf "  Local DB:      \${INSTALL_DIR}/data/starmeet.db (SQLite)\\n"
fi
printf "  Quick Update:  run \${C_BOLD}starmeet update\${C_RESET} or \${C_BOLD}starmeet-update\${C_RESET}\\n"
printf "  Control Menu:  run \${C_BOLD}starmeet\${C_RESET} in terminal\\n"
printf "\${C_GREEN}================================================================\${C_RESET}\\n\\n"
`;
}

function generateUninstallSh(config: StarMeetConfig): string {
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet Clean Uninstaller
# Repository: https://github.com/${config.repoOwner}/${config.repoName}
# ==============================================================================
set -euo pipefail

INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"
BIN_PATH="/usr/local/bin/starmeet"

read -rp "Are you sure you want to completely remove StarMeet? [y/N]: " confirm
if [[ "\${confirm,,}" != "y" ]]; then
  echo "Aborted."
  exit 0
fi

if [[ -d "\${INSTALL_DIR}" ]]; then
  read -rp "Create a final backup before deleting? [Y/n]: " do_bak
  if [[ "\${do_bak,,}" != "n" && -x "\${INSTALL_DIR}/scripts/backup.sh" ]]; then
    bash "\${INSTALL_DIR}/scripts/backup.sh" || true
    cp -a "\${INSTALL_DIR}/backups" "/root/starmeet-final-backups" 2>/dev/null || true
    echo "Final backup copied to /root/starmeet-final-backups"
  fi
  docker compose --project-directory "\${INSTALL_DIR}" down --volumes --remove-orphans || true
  rm -rf "\${INSTALL_DIR}"
fi

rm -f "\${BIN_PATH}"
(crontab -l 2>/dev/null | grep -v "starmeet/scripts/backup.sh") | crontab - 2>/dev/null || true

echo "[OK] StarMeet and its CLI have been removed cleanly."
`;
}

function generateReadme(config: StarMeetConfig): string {
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  const palette = deriveBrandPalette(config.primaryColor);
  const appName = config.appName.trim() || 'StarMeet';
  return `<div align="center">

<img src="assets/default-logo.svg" alt="${appName} Logo" width="88" height="88" />

# ${appName}

**نصب‌کننده خودکار، اختصاصی و قابل سفارشی‌سازی Jitsi Meet روی سرور شخصی**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose%20v2-2496ED.svg)](docker-compose.yml)
[![Linux](https://img.shields.io/badge/Linux-Ubuntu%20%7C%20Debian%20%7C%20CentOS-16A34A.svg)](#requirements)
[![CLI](https://img.shields.io/badge/CLI-starmeet-0F172A.svg)](#cli-commands)

[نصب سریع](#quick-install) •
[به‌روزرسانی](#update) •
[امکانات](#features) •
[پیش‌نیازها](#requirements) •
[مراحل نصب](#setup-steps) •
[دستورات CLI](#cli-commands) •
[اتصال به Nginx](#nginx-proxy) •
[سوالات متداول](#faq)

</div>

---

<div dir="rtl">

با **${appName}** می‌توانید در کمتر از چند دقیقه سرویس جلسات ویدیویی **Jitsi Meet** را با **نام برند، لوگوی اختصاصی (تنظیم سایز خودکار)، رنگ اصلی دلخواه و پورت سفارشی** روی سرور لینوکس خود راه‌اندازی کنید و با دستور ساده \`starmeet\` آن را مدیریت نمایید.

---

<a id="features"></a>
## ویژگی‌ها و امکانات

- **صفحه اصلی مدرن Neo-Brutalism و پنل مدیریت کامل:** شامل صفحه فرود جدید با ساخت فوری اتاق، سیستم ثبت‌نام و ورود محلی (اولین کاربر به‌صورت خودکار Admin می‌شود)، مدیریت اتاق‌ها، زمان‌بندی جلسات، مدیریت کاربران و گزارش فعالیت‌ها روی پورت \`${config.portalPort}\`.
- **دیتابیس ۱۰۰٪ محلی SQLite با نصب و آپدیت خودکار:** دیتابیس محلی (\`./data/starmeet.db\`) بدون نیاز به سرور ابری یا سرویس خارجی، هم در نصب تازه (\`install.sh\`) و هم هنگام ارتقای نسخه‌های قبلی (\`update.sh\`) به‌صورت خودکار نصب و راه‌اندازی می‌شود.
- **نصب کاملاً تعاملی و بدون دردسر:** نصب خودکار پیش‌نیازها، Docker Compose، تولید رمزهای امنیتی و اجرای کل استک Jitsi + پورتال تنها با یک دستور.
- **برندینگ اختصاصی در حین نصب:** دریافت **نام میت**، **متن خوش‌آمدگویی**، **آدرس یا فایل لوگو** و **رنگ اصلی برند** (تم تیره یا روشن) همراه با حذف واترمارک پیش‌فرض Jitsi.
- **تنظیم خودکار ابعاد لوگو:** برش خودکار حاشیه‌های اضافی لوگو و تولید خودکار ۶ سایز استاندارد (واترمارک داخل جلسه، Favicon، آیکون iOS/PWA و کارت اشتراک‌گذاری لینک).
- **اجرا روی پورت دلخواه:** بالا آوردن سرویس روی پورت‌های سفارشی (پیش‌فرض \`${config.httpPort}\`، \`${config.httpsPort}\`، پورتال \`${config.portalPort}\` و UDP \`${config.jvbPort}\`) بدون تداخل با سایت‌ها یا سرویس‌های موجود.
- **ابزار خط فرمان کامل (\`starmeet\` CLI):** خاموش و روشن کردن سرویس، مدیریت دیتابیس محلی (\`starmeet db\`)، تغییر پورت و برندینگ بدون نصب مجدد، مدیریت کاربران میزبان، بکاپ‌گیری، SSL و عیب‌یابی.
- **امنیت و قابلیت‌های مکمل آماده:** احراز هویت میزبان (Prosody Auth)، اتاق انتظار (Lobby)، پیکربندی خودکار فایروال UFW، پشتیبانی کامل زبان فارسی (RTL + فونت Vazirmatn) و بکاپ زمان‌بندی‌شده روزانه.

---

<a id="requirements"></a>
## پیش‌نیازهای سرور

| مورد | حداقل پیشنهادی |
| :--- | :--- |
| **سیستم‌عامل** | Ubuntu 20.04 / 22.04 / 24.04، Debian 11 / 12 یا CentOS / AlmaLinux |
| **منابع سخت‌افزاری** | حداقل ۲ هسته CPU و ۲ گیگابایت RAM (برای جلسات شلوغ‌تر ۴ گیگابایت) |
| **دسترسی** | کاربر \`root\` یا دارای دسترسی \`sudo\` |
| **شبکه** | باز بودن پورت‌های TCP انتخاب‌شده (\`${config.httpPort}\`، \`${config.httpsPort}\`) و پورت UDP مدیا (\`${config.jvbPort}\`) |

> **نکته:** اگر Docker یا ImageMagick روی سرور شما نصب نباشد، اسکریپت نصب به صورت خودکار آن‌ها را نصب می‌کند.

---

<a id="quick-install"></a>
## نصب سریع (یک خطی)

روی سرور لینوکس خود وارد شوید و دستور زیر را اجرا کنید:

</div>

\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/install.sh | sudo bash
\`\`\`

<div dir="rtl">

### روش جایگزین (کلون دستی ریپازیتوری)

</div>

\`\`\`bash
git clone https://github.com/${repoFull}.git
cd ${config.repoName}
sudo bash install.sh
\`\`\`

<div dir="rtl">

---

<a id="setup-steps"></a>
## در حین نصب چه چیزهایی پرسیده می‌شود؟

هنگام اجرای \`install.sh\`، مراحل زیر به صورت تعاملی از شما پرسیده می‌شود (با زدن Enter مقدار پیش‌فرض انتخاب می‌شود):

| مرحله | سوال نصب‌کننده | مقدار پیش‌فرض |
| :---: | :--- | :--- |
| **۱** | نام میت / برند (Meet Name) | \`${appName}\` |
| **۲** | زیرعنوان صفحه ورود | \`${config.welcomeSubtitle}\` |
| **۳** | آدرس اینترنتی یا مسیر فایل لوگو (\`PNG / SVG / JPG / WebP\`) | لوگوی پیش‌فرض |
| **۴** | رنگ اصلی برند (انتخاب از ۶ رنگ آماده یا وارد کردن کد Hex) | \`${palette.base}\` |
| **۵** | حالت ظاهری (\`dark\` یا \`light\`) و زبان پیش‌فرض (\`fa\` یا \`en\`) | \`${config.themeMode}\` / \`${config.defaultLanguage}\` |
| **۶** | دامنه یا آی‌پی عمومی سرور | \`${config.domain}\` |
| **۷** | پورت‌های سفارشی \`HTTP\`، \`HTTPS\` و \`JVB UDP\` | \`${config.httpPort}\` / \`${config.httpsPort}\` / \`${config.jvbPort}\` |
| **۸** | فعال‌سازی احراز هویت میزبان، اتاق انتظار (Lobby)، SSL، فایروال UFW و بکاپ روزانه | ${config.features.enableAuth ? 'فعال' : 'غیرفعال'} |

پس از پایان نصب، اگر احراز هویت میزبان را فعال کرده باشید، از شما نام کاربری و رمز عبور **اولین مدیر (Moderator)** پرسیده می‌شود و سرویس بلافاصله روی آدرس زیر در دسترس قرار می‌گیرد:

</div>

\`\`\`text
Meet URL:     ${getPublicMeetUrl(config)}
Portal Panel: http://${config.domain}:${config.portalPort}
Admin Panel:  ${getPublicMeetUrl(config)}/admin/
Local DB:     /opt/starmeet/data/starmeet.db (SQLite)
\`\`\`

<div dir="rtl">

---

<a id="cli-commands"></a>
## دستورات مدیریت سرویس (\`starmeet\` CLI)

پس از نصب، کافی است در ترمینال فقط دستور \`starmeet\` را تایپ کنید تا **منوی کامل و شماره‌دار مدیریت** همراه با **لینک صفحه اصلی، لینک پنل ادمین، پورت‌ها و لیست ویرایش‌های مجزا** باز شود:

</div>

\`\`\`bash
starmeet
\`\`\`

<div dir="rtl">

همچنین می‌توانید هر دستور را مستقیماً هم اجرا کنید:

### کنترل وضعیت سرویس و لینک‌ها

| دستور | توضیح |
| :--- | :--- |
| \`starmeet\` | باز کردن منوی کامل تعاملی همراه با نمایش لینک میت و پنل ادمین |
| \`starmeet links\` | نمایش لینک صفحه اصلی، لینک پنل ادمین (\`/admin/\`)، پورت‌ها و مدیران |
| \`starmeet start\` | روشن کردن تمام کانتینرهای Jitsi Meet |
| \`starmeet stop\` | خاموش کردن امن سرویس بدون حذف تنظیمات و کاربران |
| \`starmeet restart\` | راه‌اندازی مجدد سرویس‌ها |
| \`starmeet status\` | نمایش لینک‌ها، وضعیت کانتینرها و پورت‌های فعال |
| \`starmeet logs [service]\` | مشاهده لاگ زنده (\`web\`، \`prosody\`، \`jicofo\` یا \`jvb\`) |

### ویرایش‌های مجزا (بدون نیاز به نصب یا ورود مجدد بقیه موارد)

| دستور | توضیح |
| :--- | :--- |
| \`starmeet edit name\` | تغییر **فقط اسم میت** (عنوان تب، صفحه اصلی و پنل ادمین) |
| \`starmeet edit logo\` | تغییر **فقط لوگو** با تنظیم خودکار ۶ سایز و آیکون سایت (Favicon) |
| \`starmeet edit color\` | تغییر **فقط رنگ اصلی** برند |
| \`starmeet edit subtitle\` | تغییر **فقط متن زیرعنوان** صفحه ورود |
| \`starmeet edit theme\` | تغییر تم (\`dark / light\`) و زبان پیش‌فرض (\`fa / en\`) |
| \`starmeet edit domain\` | تغییر دامنه یا آی‌پی عمومی سرور |
| \`starmeet edit security\` | فعال یا غیرفعال کردن احراز هویت میزبان و اتاق انتظار (Lobby) |
| \`starmeet port <http> <https> [udp]\` | تغییر پورت‌های اجرا، به‌روزرسانی \`.env\` و باز کردن پورت در UFW |
| \`starmeet ssl\` | صدور یا تمدید گواهی SSL (\`Let's Encrypt\` یا \`Self-Signed\`) |

### مدیریت کاربران میزبان (Moderator)

وقتی احراز هویت میزبان فعال باشد، فقط کاربران مجاز می‌توانند اتاق جدید بسازند و مهمان‌ها با لینک دعوت وارد می‌شوند:

</div>

\`\`\`bash
# ساخت کاربر میزبان جدید
starmeet user add ali

# مشاهده لیست کاربران میزبان
starmeet user list

# حذف کاربر میزبان
starmeet user del ali
\`\`\`

<div dir="rtl">

### نگهداری، بکاپ و حذف کامل

| دستور | توضیح |
| :--- | :--- |
| \`starmeet db status\` | نمایش وضعیت، حجم و جداول دیتابیس محلی SQLite (\`/opt/starmeet/data/starmeet.db\`) |
| \`starmeet db backup\` | تهیه نسخه پشتیبان فوری از فایل دیتابیس محلی SQLite |
| \`starmeet backup\` | تهیه فایل پشتیبان فشرده (\`.tar.gz\`) از تنظیمات، دیتابیس، لوگوها و کاربران |
| \`starmeet restore <backup.tar.gz>\` | بازیابی سریع تنظیمات و برندینگ از فایل پشتیبان |
| \`starmeet doctor\` | عیب‌یابی خودکار Docker، ImageMagick، پورت‌ها، دیسک و فایل‌های لوگو |
| \`starmeet update\` | دریافت آخرین نسخه **StarMeet از گیت‌هاب** + نصب/مهاجرت **دیتابیس محلی SQLite** + آپدیت داکر |
| \`starmeet uninstall\` | حذف کامل سرویس و کانتینرها (با پیشنهاد تهیه بکاپ نهایی پیش از حذف) |

---

<a id="update"></a>
## به‌روزرسانی به آخرین نسخه (گیت‌هاب + داکر)

دستور \`starmeet update\` (و گزینه ۱۹ در منوی \`starmeet\`) هم **آخرین نسخه فایل‌ها و منوی StarMeet را از گیت‌هاب** دریافت می‌کند و هم **ایمیج‌های Docker جیتسی** را بدون از دست رفتن \`.env\`، لوگو، پورت‌ها یا کاربران میزبان به‌روزرسانی می‌کند:

</div>

\`\`\`bash
starmeet update
\`\`\`

<div dir="rtl">

### ارتقای سریع نسخه‌های قدیمی‌تر با لینک مستقیم (\`upgrade.sh\` / \`update.sh\`)

اگر روی سرور خود نسخه قدیمی‌تری از StarMeet نصب کرده‌اید (حتی بدون \`.git\` یا قبل از اضافه شدن پورتال، دیتابیس محلی SQLite و منوی جدید)، کافی است دستور یک‌خطی زیر را اجرا کنید. این آپدیتر در هر بار اجرا ابتدا **خودش را به آخرین نسخه بروزرسانی می‌کند**، سپس بکاپ می‌گیرد، تمام فایل‌ها و پوشه‌های جدید گیت‌هاب را اضافه می‌کند، کلیدهای جدید \`.env\` و دیتابیس محلی را مهاجرت می‌دهد و کانتینرها را بدون حذف اطلاعات آپدیت می‌کند:

</div>

\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/upgrade.sh | sudo bash
\`\`\`

<div dir="rtl">

یا اجرای مستقیم آپدیتر اصلی:

</div>

\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/update.sh | sudo bash
\`\`\`

<div dir="rtl">

> برای آپدیت فقط اسکریپت‌ها و منوی StarMeet از گیت‌هاب بدون دانلود مجدد ایمیج‌های داکر، می‌توانید پرچم \`--skip-docker\` را اضافه کنید: \`starmeet update --skip-docker\`.

---

<a id="logo-resize"></a>
## تنظیم خودکار ابعاد لوگو

هر لوگویی با هر اندازه یا نسبت تصویری که در مراحل نصب یا دستور \`starmeet rebrand\` بدهید، توسط اسکریپت \`scripts/resize-logo.sh\` (با ImageMagick و پشتیبانی پشتیبان Python Pillow) به صورت خودکار برش‌کاری و در ۶ سایز استاندارد Jitsi تولید می‌شود:

| فایل خروجی | ابعاد | کاربرد در Jitsi Meet |
| :--- | :---: | :--- |
| \`watermark.png\` | \`240×80\` | واترمارک شفاف در صفحه ورود و گوشه اتاق جلسه |
| \`favicon.ico\` | \`16 / 32 / 48\` | آیکون تب مرورگر به صورت چندسایزه |
| \`apple-touch-icon.png\` | \`180×180\` | آیکون ذخیره روی صفحه اصلی آیفون و آیپد |
| \`logo-192.png\` | \`192×192\` | آیکون استاندارد اپلیکیشن وب (PWA) |
| \`logo-512.png\` | \`512×512\` | آیکون باکیفیت صفحه بارگذاری و نصب |
| \`og-preview.png\` | \`1200×630\` | کارت پیش‌نمایش لینک هنگام ارسال در تلگرام و واتساپ |

---

<a id="nginx-proxy"></a>
## اتصال پورت اختصاصی به دامنه با Nginx

اگر می‌خواهید سرویس روی پورت داخلی \`${config.httpsPort}\` اجرا شود ولی کاربران بدون وارد کردن شماره پورت (روی پورت استاندارد \`443\`) وارد شوند، فایل آماده \`nginx/starmeet-proxy.conf\` در ریپازیتوری قرار داده شده است:

</div>

\`\`\`bash
sudo cp /opt/starmeet/nginx/starmeet-proxy.conf /etc/nginx/sites-available/starmeet.conf
sudo ln -s /etc/nginx/sites-available/starmeet.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
\`\`\`

<div dir="rtl">

---

<a id="faq"></a>
## سوالات متداول و عیب‌یابی

**۱. صفحه باز می‌شود اما صدا یا تصویر برقرار نمی‌شود؟**
مطمئن شوید پورت **UDP** مربوط به \`JVB\` (پیش‌فرض \`${config.jvbPort}/udp\`) هم در فایروال سرور (UFW) و هم در فایروال پنل هاستینگ/ابر شما باز است و آی‌پی/دامنه سرور به درستی وارد شده است. برای بررسی سریع اجرا کنید:
\`starmeet doctor\`

**۲. مرورگر هشدار امنیتی گواهی (Self-Signed) نمایش می‌دهد؟**
در حالت اجرای مستقیم روی پورت دلخواه بدون دامنه، گواهی Self-Signed استفاده می‌شود که می‌توانید با انتخاب \`Advanced → Proceed\` وارد شوید. برای گواهی معتبر و بدون هشدار، یک دامنه به آی‌پی سرور متصل کنید و حالت \`letsencrypt\` یا Nginx Reverse Proxy را انتخاب نمایید.

**۳. چطور بدون نصب مجدد پورت یا رنگ و لوگو را عوض کنم؟**
برای تغییر پورت از \`starmeet port 8090 8450\` و برای تغییر نام، لوگو و رنگ اصلی از \`starmeet rebrand\` استفاده کنید.

**۴. فایل‌های تنظیمات و بکاپ کجا ذخیره می‌شوند؟**
تمامی فایل‌ها در مسیر \`/opt/starmeet\` و نسخه‌های پشتیبان در \`/opt/starmeet/backups\` نگهداری می‌شوند.

---

## مجوز (License)

این پروژه تحت مجوز متن‌باز [MIT](LICENSE) منتشر شده است.

</div>
`;
}

function generateGitignore(): string {
  return `.env
config/
backups/
recordings/
*.bak
.DS_Store
`;
}

function generateLicense(owner: string): string {
  const year = new Date().getFullYear();
  return `MIT License

Copyright (c) ${year} ${owner}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
}

export function generateRepositoryFiles(config: StarMeetConfig): RepoFile[] {
  return [
    {
      path: 'install.sh',
      language: 'bash',
      executable: true,
      description: 'اسکریپت نصب تعاملی Jitsi Meet (دریافت اسم، لوگو، رنگ، پورت و نصب CLI)',
      content: generateInstallSh(config),
    },
    {
      path: 'update.sh',
      language: 'bash',
      executable: true,
      description: 'آپدیتر خودبه‌روزشونده (Self-Updating) برای ارتقای نسخه‌های قدیمی و جدید + همگام‌سازی خودکار فایل‌های جدید و دیتابیس SQLite',
      content: generateUpdateSh(config),
    },
    {
      path: 'upgrade.sh',
      language: 'bash',
      executable: true,
      description: 'لینک سریع ارتقای نسخه‌های قدیمی (دریافت لحظه‌ای آخرین آپدیتر بدون کش و اجرای خودکار)',
      content: generateUpgradeSh(config),
    },
    {
      path: 'bin/starmeet',
      language: 'bash',
      executable: true,
      description: 'منوی تعاملی و دستور مدیریتی سراسری (menu, links, edit, port, user, update, backup, doctor)',
      content: generateCliBin(config),
    },
    {
      path: 'scripts/resize-logo.sh',
      language: 'bash',
      executable: true,
      description: 'موتور دانلود و تغییر سایز خودکار لوگو به ۶ سایز استاندارد Jitsi',
      content: generateResizeLogoSh(config),
    },
    {
      path: 'docker-compose.yml',
      language: 'yaml',
      description: 'استک کامل Docker شامل web، prosody، jicofo، jvb و پورتال محلی Neo-Brutalism + SQLite',
      content: generateDockerCompose(config),
    },
    ...generatePortalRepoFiles(config),
    {
      path: '.env.example',
      language: 'env',
      description: 'الگوی متغیرهای محیطی، پورت‌ها و رمزهای امنیتی',
      content: generateEnvExample(config),
    },
    {
      path: 'branding/custom-interface_config.js',
      language: 'javascript',
      description: 'تنظیمات برندینگ نام میت، واترمارک و صفحه خوش‌آمدگویی',
      content: generateInterfaceConfigJs(config),
    },
    {
      path: 'branding/custom-config.js',
      language: 'javascript',
      description: 'تنظیمات زبان پیش‌فرض، صفحه پیش‌ورود، لابی و کیفیت ویدیو',
      content: generateCustomConfigJs(config),
    },
    {
      path: 'branding/custom.css',
      language: 'css',
      description: 'استایل اختصاصی رنگ اصلی، تم تیره/روشن و فونت فارسی RTL',
      content: generateCustomCss(config),
    },
    {
      path: 'branding/title.html',
      language: 'text',
      description: 'عنوان تب مرورگر، آیکون سایت (favicon.ico) و متاتگ‌های اشتراک‌گذاری Jitsi Meet',
      content: `<title>${sanitizeEnvValue(config.appName)}</title>
<meta property="og:title" content="${sanitizeEnvValue(config.appName)}" />
<meta property="og:description" content="${sanitizeEnvValue(config.welcomeSubtitle)}" />
<meta property="og:image" content="images/og-preview.png" />
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
`,
    },
    {
      path: 'branding/head.html',
      language: 'text',
      description: 'تزریق خودکار تم کامل Neo-Brutalism، محدودسازی دسترسی مستقیم به میت، اصلاح تایمر و نمایش عکس پروفایل در Jitsi Meet',
      content: (() => {
        const p = resolveProxyPaths(config);
        const meetSuffix = p.https && p.https !== '/' ? sanitizeJsString(p.https) : '';
        const portalPathJs = sanitizeJsString(p.portal || '/');
        return `<title>${sanitizeEnvValue(config.appName)}</title>
<link rel="icon" type="image/x-icon" href="favicon.ico" />
<link rel="shortcut icon" type="image/x-icon" href="images/favicon.ico" />
<link rel="apple-touch-icon" href="images/apple-touch-icon.png" />
<link rel="stylesheet" href="css/custom.css?v=nb10" />
<script>window.__STARMEET_BRAND__ = { name: '${sanitizeJsString(config.appName || 'StarMeet')}', sub: '${sanitizeJsString(config.welcomeSubtitle)}', portalPath: '${portalPathJs}', meetPath: '${meetSuffix}', portalPort: ${config.portalPort || 3080} };</script>
${buildJitsiHeadScript()}
`;
      })(),
    },
    {
      path: 'branding/admin.html',
      language: 'text',
      description: 'پنل تحت‌وب مدیریت و ساخت سریع اتاق در مسیر /admin/',
      content: `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${sanitizeEnvValue(config.appName)} — پنل مدیریت</title>
  <link rel="icon" type="image/x-icon" href="../favicon.ico" />
  <style>
    :root { --primary: ${deriveBrandPalette(config.primaryColor).base}; }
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
      <img src="../images/logo-192.png" alt="${sanitizeEnvValue(config.appName)}" />
      <div>
        <h1>پنل مدیریت ${sanitizeEnvValue(config.appName)}</h1>
        <p>${sanitizeEnvValue(config.welcomeSubtitle)}</p>
      </div>
    </div>
    <div class="row">
      <input id="room" type="text" placeholder="نام اتاق جدید (مثلاً team-sync)..." value="admin-room" />
      <button onclick="openRoom()">ساخت و ورود به جلسه</button>
    </div>
    <div class="row">
      <a class="btn" href="../">صفحه اصلی ${sanitizeEnvValue(config.appName)}</a>
      <button style="background:#1E293B" onclick="copyInvite()">کپی لینک دعوت</button>
    </div>
    <div class="meta">
      <div>آدرس اصلی: <code>${getPublicMeetUrl(config)}</code></div>
      <div>پورت‌ها: <code>${config.httpPort} / ${config.httpsPort}</code></div>
      <div>پورت مدیا: <code>${config.jvbPort}/udp</code></div>
      <div>مدیریت سرور: <code>starmeet</code></div>
    </div>
  </main>
  <script>
    function getRoomUrl() {
      var name = (document.getElementById('room').value || 'meeting').trim().replace(/\\s+/g, '-');
      return window.location.origin + '/' + encodeURIComponent(name);
    }
    function openRoom() { window.location.href = getRoomUrl(); }
    function copyInvite() {
      navigator.clipboard.writeText(getRoomUrl()).then(function () { alert('لینک دعوت کپی شد: ' + getRoomUrl()); });
    }
  </script>
</body>
</html>
`,
    },
    {
      path: 'scripts/backup.sh',
      language: 'bash',
      executable: true,
      description: 'اسکریپت بکاپ‌گیری زمان‌بندی‌شده با نگهداری ۱۴ روزه',
      content: generateBackupSh(config),
    },
    {
      path: 'scripts/ssl-setup.sh',
      language: 'bash',
      executable: true,
      description: 'صدور و تمدید گواهی SSL (Let’s Encrypt یا Self-Signed)',
      content: generateSslSetupSh(config),
    },
    {
      path: 'nginx/starmeet-proxy.conf',
      language: 'nginx',
      description: 'تنظیمات Reverse Proxy انجین‌اکس همراه با WebSocket برای پورت اختصاصی',
      content: generateNginxProxyConf(config),
    },
    {
      path: 'assets/default-logo.svg',
      language: 'text',
      description: 'لوگوی برداری پیش‌فرض در رنگ انتخابی (پشتیبان زمانی که آدرس لوگو وارد نشود)',
      content: buildDefaultLogoSvg(config.appName, config.primaryColor),
    },
    {
      path: 'uninstall.sh',
      language: 'bash',
      executable: true,
      description: 'حذف کامل سرویس، کانتینرها و دستور starmeet همراه با بکاپ اختیاری',
      content: generateUninstallSh(config),
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'مستندات کامل ریپازیتوری github.com/arimakomi/starmeet',
      content: generateReadme(config),
    },
    {
      path: '.gitignore',
      language: 'text',
      description: 'مستثنی کردن .env، بکاپ‌ها و داده‌های محلی از Git',
      content: generateGitignore(),
    },
    {
      path: 'LICENSE',
      language: 'text',
      description: 'مجوز متن‌باز MIT',
      content: generateLicense(config.repoOwner),
    },
  ];
}
