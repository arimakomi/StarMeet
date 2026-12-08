import { normalizeHex } from './colorUtils';
import { getPublicMeetUrl, isValidPort, normalizeProxyPath, resolveProxyPaths } from './repoGenerator';
import type { ProxyPaths, StarMeetConfig } from './types';

type ThemeMode = StarMeetConfig['themeMode'];
export type ServicePowerState = 'running' | 'stopped';

export interface CliOutputLine {
  id: string;
  kind: 'command' | 'info' | 'success' | 'warn' | 'error' | 'code';
  text: string;
}

export interface CliSimState {
  status: ServicePowerState;
  appName: string;
  welcomeSubtitle: string;
  primaryColor: string;
  themeMode: ThemeMode;
  defaultLanguage: 'fa' | 'en';
  httpPort: number;
  httpsPort: number;
  jvbPort: number;
  portalPort: number;
  domain: string;
  proxyPaths: ProxyPaths;
  logoUrl: string;
  enableAuth: boolean;
  enableLobby: boolean;
  users: string[];
  backups: string[];
  uptimeMinutes: number;
  menuActive: boolean;
  history: CliOutputLine[];
}

let lineSeq = 1;
function makeLine(kind: CliOutputLine['kind'], text: string): CliOutputLine {
  lineSeq += 1;
  return { id: `cli-${lineSeq}`, kind, text };
}

export function getSimPublicUrl(state: Pick<CliSimState, 'domain' | 'httpsPort'>): string {
  const domain = state.domain.trim() || 'meet.example.com';
  return state.httpsPort === 443 ? `https://${domain}` : `https://${domain}:${state.httpsPort}`;
}

export function getSimAdminUrl(state: Pick<CliSimState, 'domain' | 'httpsPort'>): string {
  return `${getSimPublicUrl(state)}/admin/`;
}

export function getSimHttpUrl(state: Pick<CliSimState, 'domain' | 'httpPort'>): string {
  const domain = state.domain.trim() || 'meet.example.com';
  return state.httpPort === 80 ? `http://${domain}` : `http://${domain}:${state.httpPort}`;
}

export function getSimPortalUrl(state: Pick<CliSimState, 'domain' | 'portalPort'>): string {
  const domain = state.domain.trim() || 'meet.example.com';
  return `http://${domain}:${state.portalPort}`;
}

function buildLinksBanner(state: CliSimState): CliOutputLine[] {
  const meetUrl = getSimPublicUrl(state);
  const adminUrl = getSimAdminUrl(state);
  const httpUrl = getSimHttpUrl(state);
  const portalUrl = getSimPortalUrl(state);
  const statusTag = state.status === 'running' ? 'RUNNING' : 'STOPPED';
  const authLabel = state.enableAuth ? 'ON (Moderators only)' : 'OFF (Open)';
  const lobbyLabel = state.enableLobby ? 'ON' : 'OFF';
  const mods = state.users.length > 0 ? state.users.join(', ') : '(none — run: starmeet user add admin)';
  const dom = state.domain.trim() || 'meet.example.com';

  return [
    makeLine('info', `================================================================`),
    makeLine('info', `  ${state.appName} — Connection & Proxy Setup Guide  [${statusTag}]`),
    makeLine('info', `================================================================`),
    makeLine('warn', `  [1] Proxy Routing Rules for https://${dom}:`),
    makeLine('success', `    • Portal (${state.portalPort}):  ${state.proxyPaths.portal}  =>  http://127.0.0.1:${state.portalPort}  (WS: ON, auto-bridges Jitsi /libs)`),
    makeLine('success', `    • Meet   (${state.httpsPort}):  ${state.proxyPaths.https}  =>  https://127.0.0.1:${state.httpsPort}/ (WS: ON, SSL Verify: OFF)`),
    ...(state.proxyPaths.http
      ? [makeLine('code', `    • HTTP   (${state.httpPort}):  ${state.proxyPaths.http}  =>  http://127.0.0.1:${state.httpPort}/`)]
      : []),
    makeLine('code', `    • JVB WS (${state.jvbPort}):  ${state.proxyPaths.jvb}  =>  https://127.0.0.1:${state.httpsPort}/colibri-ws (WS: ON)`),
    makeLine('warn', `  [2] Required UDP Media: ${state.jvbPort}/udp direct on Server IP`),
    makeLine('code', `  [3] Activate Nginx: sudo ln -sf /opt/starmeet/nginx/starmeet-proxy.conf /etc/nginx/sites-enabled/starmeet.conf && sudo nginx -t && sudo systemctl reload nginx`),
    makeLine('success', `  Meet URL:       ${meetUrl}  | Admin Panel: ${adminUrl}`),
    makeLine('code', `  Direct Portal:  ${portalUrl} | HTTP: ${httpUrl}`),
    makeLine('code', `  Security:       Auth=${authLabel} | Lobby=${lobbyLabel} | Mods: ${mods}`),
    makeLine('code', `  Tip:            Run "starmeet guide" for full Nginx / Caddy / NPM configs`),
    makeLine('info', `================================================================`),
  ];
}

function buildInteractiveMenu(state: CliSimState): CliOutputLine[] {
  return [
    ...buildLinksBanner(state),
    makeLine('info', `  [ Service Controls ]`),
    makeLine('code', `    1) Start service                2) Stop service`),
    makeLine('code', `    3) Restart service              4) Service status & containers`),
    makeLine('code', `    5) Show links & Admin Panel`),
    makeLine('info', `  [ Separate Edits ]`),
    makeLine('code', `    6) Edit Meet Name                7) Edit Welcome Subtitle`),
    makeLine('code', `    8) Edit Brand Logo (Auto-Resize) 9) Edit Primary Color`),
    makeLine('code', `   10) Edit Theme & Language        11) Edit IP, Proxy Domain & Port Paths`),
    makeLine('code', `   12) Edit All Ports & Proxy Paths 13) Edit Security (Auth & Lobby)`),
    makeLine('info', `  [ Admin Users & Maintenance ]`),
    makeLine('code', `   14) List Admin/Host Users       15) Add Admin/Host User`),
    makeLine('code', `   16) Remove Admin/Host User      17) View Live Logs`),
    makeLine('code', `   18) Backup Config & Assets      19) Renew / Issue SSL`),
    makeLine('code', `   20) System Diagnostics (Doctor) 21) Update (GitHub + Jitsi)`),
    makeLine('code', `    0) Exit Menu`),
    makeLine('warn', `  Type a number (0-21) or run any direct command like "starmeet update" or "starmeet edit name MyMeet".`),
  ];
}

export function createInitialCliState(config: StarMeetConfig): CliSimState {
  const base: CliSimState = {
    status: 'running',
    appName: config.appName,
    welcomeSubtitle: config.welcomeSubtitle,
    primaryColor: config.primaryColor,
    themeMode: config.themeMode,
    defaultLanguage: config.defaultLanguage,
    httpPort: config.httpPort,
    httpsPort: config.httpsPort,
    jvbPort: config.jvbPort,
    portalPort: config.portalPort,
    domain: config.domain,
    proxyPaths: resolveProxyPaths(config),
    logoUrl: config.logoUrl,
    enableAuth: config.features.enableAuth,
    enableLobby: config.features.enableLobby,
    users: config.features.enableAuth ? ['admin'] : [],
    backups: ['starmeet-backup-20261130-033000.tar.gz'],
    uptimeMinutes: 42,
    menuActive: false,
    history: [],
  };

  return {
    ...base,
    history: [
      makeLine(
        'info',
        `StarMeet CLI Simulator ready — connected to ${config.repoOwner}/${config.repoName}`,
      ),
      makeLine('success', `  Meet URL:     ${getSimPublicUrl(base)}`),
      makeLine('success', `  Portal Panel: ${getSimPortalUrl(base)}`),
      makeLine('success', `  Admin Panel:  ${getSimAdminUrl(base)}`),
      makeLine(
        'code',
        `Type "starmeet" for the full menu, "starmeet db status" for local SQLite DB, or "starmeet update".`,
      ),
    ],
  };
}

export function syncCliStateWithConfig(prev: CliSimState, config: StarMeetConfig): CliSimState {
  return {
    ...prev,
    appName: config.appName,
    welcomeSubtitle: config.welcomeSubtitle,
    primaryColor: config.primaryColor,
    themeMode: config.themeMode,
    defaultLanguage: config.defaultLanguage,
    httpPort: config.httpPort,
    httpsPort: config.httpsPort,
    jvbPort: config.jvbPort,
    portalPort: config.portalPort,
    domain: config.domain,
    logoUrl: config.logoUrl,
    enableAuth: config.features.enableAuth,
    enableLobby: config.features.enableLobby,
  };
}

export function executeCliCommand(
  state: CliSimState,
  rawCommand: string,
  config: StarMeetConfig,
): { nextState: CliSimState; patchConfig?: Partial<StarMeetConfig> } {
  const trimmed = rawCommand.trim();
  if (!trimmed) {
    return { nextState: state };
  }

  const lines: CliOutputLine[] = [makeLine('command', `$ ${trimmed}`)];
  const next: CliSimState = {
    ...state,
    users: [...state.users],
    backups: [...state.backups],
  };
  let patchConfig: Partial<StarMeetConfig> | undefined;

  if (trimmed === 'clear') {
    return {
      nextState: {
        ...next,
        menuActive: false,
        history: [makeLine('info', 'Terminal cleared. Type "starmeet" to open the full control menu.')],
      },
    };
  }

  // Handle numeric menu selection (0..20)
  if (/^\d{1,2}$/.test(trimmed)) {
    const num = Number(trimmed);
    switch (num) {
      case 0:
        next.menuActive = false;
        lines.push(makeLine('info', 'Exited StarMeet interactive menu. Type "starmeet" anytime to reopen.'));
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 1:
        return executeCliCommand(state, 'starmeet start', config);
      case 2:
        return executeCliCommand(state, 'starmeet stop', config);
      case 3:
        return executeCliCommand(state, 'starmeet restart', config);
      case 4:
        return executeCliCommand(state, 'starmeet status', config);
      case 5:
        return executeCliCommand(state, 'starmeet links', config);
      case 6:
        lines.push(
          makeLine('info', `[Edit Meet Name] Current: "${next.appName}"`),
          makeLine('code', `  Run: starmeet edit name <New Name>   (example: starmeet edit name AriaMeet)`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 7:
        lines.push(
          makeLine('info', `[Edit Welcome Subtitle] Current: "${next.welcomeSubtitle}"`),
          makeLine('code', `  Run: starmeet edit subtitle <New Subtitle>`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 8:
        lines.push(
          makeLine('info', `[Edit Brand Logo] Current: ${next.logoUrl || 'assets/default-logo.svg'}`),
          makeLine('code', `  Run: starmeet edit logo <https://url-to-logo.png | /path/logo.png>`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 9:
        lines.push(
          makeLine('info', `[Edit Primary Color] Current: ${next.primaryColor}`),
          makeLine('code', `  Run: starmeet edit color <#RRGGBB>   (example: starmeet edit color #059669)`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 10: {
        const toggledTheme: ThemeMode = next.themeMode === 'dark' ? 'light' : 'dark';
        return executeCliCommand(state, `starmeet edit theme ${toggledTheme} ${next.defaultLanguage}`, config);
      }
      case 11:
        lines.push(
          makeLine('info', `[Edit Server IP, Proxy Domain & Port Paths] Current: ${next.domain}`),
          makeLine('code', `  Run: starmeet edit ip <server_ip> [domain] [portal_path] [https_path] [http_path] [jvb_path]`),
          makeLine('code', `  Example (IP only):  starmeet edit ip 185.120.44.10`),
          makeLine('code', `  Example (Proxied):  starmeet edit ip 185.120.44.10 meet.starly.me / /meet /http /colibri-ws`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 12:
        lines.push(
          makeLine('info', `[Edit All Ports] Current: HTTP=${next.httpPort} | HTTPS=${next.httpsPort} | UDP=${next.jvbPort} | Portal=${next.portalPort}`),
          makeLine('code', `  Run: starmeet port <http> <https> [jvb_udp] [portal_port]`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 13:
        return executeCliCommand(state, 'starmeet edit security toggle', config);
      case 14:
        return executeCliCommand(state, 'starmeet user list', config);
      case 15:
        lines.push(
          makeLine('info', `[Add Admin/Host User]`),
          makeLine('code', `  Run: starmeet user add <username>   (example: starmeet user add sara)`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 16:
        lines.push(
          makeLine('info', `[Remove Admin/Host User]`),
          makeLine('code', `  Run: starmeet user del <username>`),
        );
        next.history = [...state.history, ...lines];
        return { nextState: next };
      case 17:
        return executeCliCommand(state, 'starmeet logs web', config);
      case 18:
        return executeCliCommand(state, 'starmeet backup', config);
      case 19:
        return executeCliCommand(state, 'starmeet ssl', config);
      case 20:
        return executeCliCommand(state, 'starmeet doctor', config);
      case 21:
        return executeCliCommand(state, 'starmeet update', config);
      default:
        lines.push(makeLine('error', `[ERR] Invalid menu choice "${trimmed}". Enter a number between 0 and 21.`));
        next.history = [...state.history, ...lines];
        return { nextState: next };
    }
  }

  // Simulated standalone update.sh execution (works for older versions too)
  if (trimmed.includes('update.sh')) {
    const skipDocker = trimmed.includes('--skip-docker');
    return executeCliCommand(
      state,
      skipDocker ? 'starmeet update --skip-docker' : 'starmeet update',
      config,
    );
  }

  // Simulated interactive installer execution
  if (
    trimmed.includes('install.sh') ||
    trimmed === 'install' ||
    trimmed.startsWith('curl ')
  ) {
    const publicUrl = getPublicMeetUrl(config);
    const adminUrl = `${publicUrl}/admin/`;
    lines.push(
      makeLine('info', `[StarMeet] Checking Docker Engine & ImageMagick...`),
      makeLine('success', `[OK] Docker Compose v2 & ImageMagick 7 ready.`),
      makeLine('info', `[StarMeet] Cloning https://github.com/${config.repoOwner}/${config.repoName}.git -> /opt/starmeet`),
      makeLine('code', `  1) Meet Name:       ${config.appName}`),
      makeLine('code', `  2) Logo Source:     ${config.logoUrl || 'assets/default-logo.svg'}`),
      makeLine('code', `  3) Primary Color:   ${config.primaryColor} (${config.themeMode})`),
      makeLine('code', `  4) Ports:           HTTP=${config.httpPort} | HTTPS=${config.httpsPort} | UDP=${config.jvbPort}`),
      makeLine('info', `[resize-logo] Trimming & generating 6 logo variants (watermark 240x80, favicon.ico, 180/192/512, og-preview)...`),
      makeLine('success', `[OK] Branding assets, title.html, head.html, admin.html & .env secrets generated.`),
      makeLine('info', `[StarMeet] Initializing local SQLite database (/opt/starmeet/data/starmeet.db)...`),
      makeLine('success', `[OK] Local SQLite database ready (tables: users, sessions, rooms, meetings, activity_logs, settings).`),
      makeLine('info', `[StarMeet] Opening UFW ports ${config.httpPort}/tcp, ${config.httpsPort}/tcp, ${config.portalPort}/tcp, ${config.jvbPort}/udp...`),
      makeLine('info', `[StarMeet] Installing /usr/local/bin/starmeet CLI & starting Jitsi + Local Portal containers...`),
      makeLine('success', `[OK] ${config.appName} installed successfully!`),
      makeLine('success', `  Meet URL:     ${publicUrl}`),
      makeLine('success', `  Portal Panel: http://${config.domain}:${config.portalPort}`),
      makeLine('success', `  Admin Panel:  ${adminUrl}`),
      makeLine('info', `  Control Menu: run "starmeet" in terminal to open the full interactive menu.`),
    );
    next.status = 'running';
    next.uptimeMinutes = 1;
    next.history = [...state.history, ...lines];
    return { nextState: next };
  }

  const tokens = trimmed.split(/\s+/);
  const first = tokens[0];
  const args = first === 'starmeet' ? tokens.slice(1) : tokens;

  // Bare "starmeet" or "starmeet menu" opens the full interactive menu
  if ((first === 'starmeet' && args.length === 0) || (args[0] || '').toLowerCase() === 'menu') {
    next.menuActive = true;
    lines.push(...buildInteractiveMenu(next));
    next.history = [...state.history, ...lines];
    return { nextState: next };
  }

  const sub = (args[0] || 'menu').toLowerCase();

  switch (sub) {
    case 'links':
    case 'admin':
    case 'info': {
      lines.push(...buildLinksBanner(next));
      break;
    }

    case 'guide':
    case 'proxy': {
      const dom = next.domain.trim() || 'meet.example.com';
      lines.push(
        ...buildLinksBanner(next),
        makeLine('success', `>>> [A] Nginx Proxy Manager (NPM) Setup for ${dom}`),
        makeLine('code', `  Main Proxy Host: ${dom} -> http://SERVER_IP:${next.portalPort} (WebSockets ON)`),
        makeLine('code', `  Custom Location ${next.proxyPaths.https}/ -> https://SERVER_IP:${next.httpsPort}/ (WebSockets ON)`),
        makeLine('code', `  Custom Location ${next.proxyPaths.jvb} -> https://SERVER_IP:${next.httpsPort}/colibri-ws (WebSockets ON)`),
        makeLine('success', `>>> [B] Caddyfile Snippet for ${dom}`),
        makeLine('code', `  ${dom} { handle_path ${next.proxyPaths.https}* { reverse_proxy https://127.0.0.1:${next.httpsPort} { transport http { tls_insecure_skip_verify } } } handle { reverse_proxy http://127.0.0.1:${next.portalPort} } }`),
        makeLine('success', `>>> [C] Full Nginx Config ready at /opt/starmeet/nginx/starmeet-proxy.conf`),
      );
      break;
    }

    case 'start': {
      if (next.status === 'running') {
        lines.push(makeLine('warn', `[WARN] ${next.appName} containers are already running.`));
      } else {
        next.status = 'running';
        next.uptimeMinutes = 1;
        lines.push(
          makeLine('info', `[starmeet] Starting ${next.appName} on ports ${next.httpPort}/${next.httpsPort}...`),
          makeLine('code', `  Container starmeet-prosody-1  Started`),
          makeLine('code', `  Container starmeet-jicofo-1   Started`),
          makeLine('code', `  Container starmeet-jvb-1      Started (${next.jvbPort}/udp)`),
          makeLine('code', `  Container starmeet-web-1      Started (${next.httpPort}->80, ${next.httpsPort}->443)`),
          makeLine('success', `[OK] All services are running.`),
          makeLine('success', `  Meet URL:    ${getSimPublicUrl(next)}`),
          makeLine('success', `  Admin Panel: ${getSimAdminUrl(next)}`),
        );
      }
      break;
    }

    case 'stop': {
      if (next.status === 'stopped') {
        lines.push(makeLine('warn', `[WARN] ${next.appName} is already stopped.`));
      } else {
        next.status = 'stopped';
        next.uptimeMinutes = 0;
        lines.push(
          makeLine('info', `[starmeet] Stopping ${next.appName} services cleanly...`),
          makeLine('code', `  Container starmeet-web-1      Stopped`),
          makeLine('code', `  Container starmeet-jvb-1      Stopped`),
          makeLine('code', `  Container starmeet-jicofo-1   Stopped`),
          makeLine('code', `  Container starmeet-prosody-1  Stopped`),
          makeLine('success', `[OK] All services stopped.`),
        );
      }
      break;
    }

    case 'restart': {
      next.status = 'running';
      next.uptimeMinutes = 1;
      lines.push(
        makeLine('info', `[starmeet] Restarting ${next.appName} stack...`),
        makeLine('success', `[OK] Containers restarted cleanly (HTTP=${next.httpPort}, HTTPS=${next.httpsPort}).`),
        makeLine('success', `  Meet URL:    ${getSimPublicUrl(next)}`),
        makeLine('success', `  Admin Panel: ${getSimAdminUrl(next)}`),
      );
      break;
    }

    case 'status': {
      const stateLabel = next.status === 'running' ? `Up ${next.uptimeMinutes} minutes (healthy)` : 'Exited (0) — Stopped';
      lines.push(
        ...buildLinksBanner(next),
        makeLine('code', `NAME                 STATUS                        PORTS`),
        makeLine('code', `starmeet-portal-1    ${stateLabel.padEnd(29)} 0.0.0.0:${next.portalPort}->3080/tcp`),
        makeLine('code', `starmeet-web-1       ${stateLabel.padEnd(29)} 0.0.0.0:${next.httpPort}->80, ${next.httpsPort}->443`),
        makeLine('code', `starmeet-prosody-1   ${stateLabel.padEnd(29)} 5222/tcp, 5280/tcp`),
        makeLine('code', `starmeet-jicofo-1    ${stateLabel.padEnd(29)} internal`),
        makeLine('code', `starmeet-jvb-1       ${stateLabel.padEnd(29)} 0.0.0.0:${next.jvbPort}->10000/udp`),
      );
      break;
    }

    case 'port': {
      const httpVal = Number(args[1]);
      const httpsVal = Number(args[2]);
      const jvbVal = args[3] ? Number(args[3]) : next.jvbPort;
      const portalVal = args[4] ? Number(args[4]) : next.portalPort;

      if (!isValidPort(httpVal) || !isValidPort(httpsVal) || !isValidPort(jvbVal) || !isValidPort(portalVal)) {
        lines.push(makeLine('error', `[ERR] Usage: starmeet port <http_port> <https_port> [jvb_udp_port] [portal_port]`));
      } else if (httpVal === httpsVal || portalVal === httpVal || portalVal === httpsVal) {
        lines.push(makeLine('error', `[ERR] HTTP, HTTPS, and Portal TCP ports must be distinct.`));
      } else {
        next.httpPort = httpVal;
        next.httpsPort = httpsVal;
        next.jvbPort = jvbVal;
        next.portalPort = portalVal;
        patchConfig = args[4]
          ? { httpPort: httpVal, httpsPort: httpsVal, jvbPort: jvbVal, portalPort: portalVal }
          : { httpPort: httpVal, httpsPort: httpsVal, jvbPort: jvbVal };
        lines.push(
          makeLine('info', `[starmeet] Updating .env, admin.html & UFW rules -> HTTP=${httpVal}, HTTPS=${httpsVal}, JVB=${jvbVal}/udp, Portal=${portalVal}`),
          makeLine('info', `[starmeet] Recreating web, jvb & portal containers...`),
          makeLine('success', `[OK] All ports updated!`),
          makeLine('success', `  Portal Panel: ${getSimPortalUrl(next)}`),
          makeLine('success', `  Meet URL:     ${getSimPublicUrl(next)}`),
          makeLine('success', `  Admin Panel:  ${getSimAdminUrl(next)}`),
        );
      }
      break;
    }

    case 'edit': {
      const target = (args[1] || '').toLowerCase();
      const restValue = args.slice(2).join(' ').trim();

      switch (target) {
        case 'name': {
          if (!restValue) {
            lines.push(makeLine('error', `[ERR] Usage: starmeet edit name <New Meet Name>`));
          } else {
            next.appName = restValue;
            patchConfig = { appName: restValue };
            lines.push(
              makeLine('info', `[starmeet] Updating APP_NAME, title.html, head.html & admin.html -> "${restValue}"`),
              makeLine('success', `[OK] Meet Name updated to "${restValue}" and web container reloaded.`),
            );
          }
          break;
        }

        case 'subtitle': {
          if (!restValue) {
            lines.push(makeLine('error', `[ERR] Usage: starmeet edit subtitle <New Welcome Subtitle>`));
          } else {
            next.welcomeSubtitle = restValue;
            patchConfig = { welcomeSubtitle: restValue };
            lines.push(
              makeLine('info', `[starmeet] Updating WELCOME_SUBTITLE & head.html...`),
              makeLine('success', `[OK] Welcome Subtitle updated to "${restValue}".`),
            );
          }
          break;
        }

        case 'color': {
          const normalized = normalizeHex(args[2] || '');
          if (!normalized) {
            lines.push(makeLine('error', `[ERR] Usage: starmeet edit color <#RRGGBB>  (example: starmeet edit color #059669)`));
          } else {
            next.primaryColor = normalized;
            patchConfig = { primaryColor: normalized };
            lines.push(
              makeLine('info', `[starmeet] Regenerating branding/custom.css & admin.html with ${normalized}...`),
              makeLine('success', `[OK] Primary brand color updated to ${normalized} and applied live.`),
            );
          }
          break;
        }

        case 'logo': {
          if (!restValue) {
            lines.push(makeLine('error', `[ERR] Usage: starmeet edit logo <https://url-to-logo.png | /local/logo.png>`));
          } else {
            next.logoUrl = restValue;
            patchConfig = { logoUrl: restValue };
            lines.push(
              makeLine('info', `[resize-logo] Downloading & auto-resizing "${restValue}"...`),
              makeLine('code', `  ✓ watermark.png (240x80)  ✓ favicon.ico (48/32/16)  ✓ logo-192/512.png  ✓ og-preview.png`),
              makeLine('success', `[OK] Brand logo & site favicon updated cleanly.`),
            );
          }
          break;
        }

        case 'theme': {
          const modeArg = (args[2] || '').toLowerCase();
          const langArg = (args[3] || '').toLowerCase();
          const nextMode: ThemeMode =
            modeArg === 'light' || modeArg === 'dark'
              ? modeArg
              : next.themeMode === 'dark'
                ? 'light'
                : 'dark';
          const nextLang: 'fa' | 'en' =
            langArg === 'fa' || langArg === 'en' ? langArg : next.defaultLanguage;
          next.themeMode = nextMode;
          next.defaultLanguage = nextLang;
          patchConfig = { themeMode: nextMode, defaultLanguage: nextLang };
          lines.push(
            makeLine('info', `[starmeet] Updating theme=${nextMode}, language=${nextLang} in branding/custom.css & custom-config.js...`),
            makeLine('success', `[OK] Theme (${nextMode}) and Language (${nextLang}) applied.`),
          );
          break;
        }

        case 'domain':
        case 'ip':
        case 'proxy': {
          const ipOrDom = args[2]?.trim();
          const proxiedDom = args[3]?.trim();
          const hasProxyDom = Boolean(proxiedDom && proxiedDom !== 'none');
          if (!ipOrDom || ipOrDom.includes(' ')) {
            lines.push(
              makeLine(
                'error',
                `[ERR] Usage: starmeet edit ip <server_ip> [proxied_domain] [portal_path] [https_path] [http_path] [jvb_path]`,
              ),
            );
          } else {
            const effectiveHost = hasProxyDom ? proxiedDom! : ipOrDom;
            const nextPaths: ProxyPaths = {
              portal: args[4] ? normalizeProxyPath(args[4], '/') : next.proxyPaths.portal,
              https: args[5] ? normalizeProxyPath(args[5], '/meet') : next.proxyPaths.https,
              http: args[6] ? normalizeProxyPath(args[6], '') : next.proxyPaths.http,
              jvb: args[7] ? normalizeProxyPath(args[7], '/colibri-ws') : next.proxyPaths.jvb,
            };
            if (hasProxyDom && nextPaths.portal === nextPaths.https) {
              lines.push(
                makeLine(
                  'error',
                  `[ERR] Portal path (${nextPaths.portal}) and Meet HTTPS path (${nextPaths.https}) cannot be identical on the same domain.`,
                ),
              );
              break;
            }
            next.domain = effectiveHost;
            next.proxyPaths = nextPaths;
            patchConfig = args[4]
              ? {
                  domain: effectiveHost,
                  sslMode: hasProxyDom ? 'reverse-proxy' : 'self-signed',
                  proxyPaths: nextPaths,
                }
              : {
                  domain: effectiveHost,
                  sslMode: hasProxyDom ? 'reverse-proxy' : 'self-signed',
                };
            lines.push(
              makeLine(
                'info',
                `[starmeet] Server IP set to ${ipOrDom} | Proxy: ${hasProxyDom ? proxiedDom : 'OFF (Direct IP only)'}`,
              ),
              ...(hasProxyDom
                ? [
                    makeLine(
                      'code',
                      `  Paths -> Portal:${nextPaths.portal} | Meet:${nextPaths.https} | HTTP:${nextPaths.http || 'none'} | JVB:${nextPaths.jvb}`,
                    ),
                    makeLine('code', `  Nginx Config regenerated: /opt/starmeet/nginx/starmeet-proxy.conf`),
                  ]
                : []),
              makeLine(
                'info',
                `[starmeet] Recreating web, jvb & portal across ALL ports (Portal:${next.portalPort}, HTTPS:${next.httpsPort}, HTTP:${next.httpPort}, UDP:${next.jvbPort})...`,
              ),
              makeLine('success', `[OK] Server IP & Per-Port Proxy settings updated!`),
              makeLine(
                'success',
                `  Portal Panel: ${hasProxyDom ? `https://${proxiedDom}${nextPaths.portal === '/' ? '/' : nextPaths.portal}` : getSimPortalUrl(next)}`,
              ),
              makeLine(
                'success',
                `  Meet URL:     ${hasProxyDom ? `https://${proxiedDom}${nextPaths.https === '/' ? '' : nextPaths.https}` : getSimPublicUrl(next)}`,
              ),
              makeLine('success', `  Admin Panel:  ${getSimAdminUrl(next)}`),
            );
          }
          break;
        }

        case 'port': {
          return executeCliCommand(state, `starmeet port ${args.slice(2).join(' ')}`, config);
        }

        case 'security': {
          const flag = (args[2] || 'toggle').toLowerCase();
          if (flag === 'auth') {
            next.enableAuth = !next.enableAuth;
          } else if (flag === 'lobby') {
            next.enableLobby = !next.enableLobby;
          } else {
            next.enableAuth = !next.enableAuth;
          }
          patchConfig = {
            features: {
              ...config.features,
              enableAuth: next.enableAuth,
              enableLobby: next.enableLobby,
            },
          };
          lines.push(
            makeLine(
              'success',
              `[OK] Security updated -> Host Auth: ${next.enableAuth ? 'ENABLED' : 'DISABLED'} | Lobby: ${next.enableLobby ? 'ENABLED' : 'DISABLED'}`,
            ),
          );
          break;
        }

        default: {
          lines.push(
            makeLine('info', `Separate Edit Subcommands:`),
            makeLine('code', `  starmeet edit name <New Name>`),
            makeLine('code', `  starmeet edit subtitle <New Subtitle>`),
            makeLine('code', `  starmeet edit logo <URL or /path/logo.png>`),
            makeLine('code', `  starmeet edit color <#RRGGBB>`),
            makeLine('code', `  starmeet edit theme <dark|light> [fa|en]`),
            makeLine('code', `  starmeet edit ip <server_ip> [proxied_domain]`),
            makeLine('code', `  starmeet edit port <http> <https> [udp] [portal]`),
            makeLine('code', `  starmeet edit security [auth|lobby]`),
          );
        }
      }
      break;
    }

    case 'rebrand': {
      const maybeColor = args.find((a) => /^#[0-9a-fA-F]{6}$/.test(a));
      const maybeName = args.slice(1).find((a) => !a.startsWith('#'));
      if (maybeColor) {
        const normalized = normalizeHex(maybeColor) ?? next.primaryColor;
        next.primaryColor = normalized;
        patchConfig = { ...patchConfig, primaryColor: normalized };
      }
      if (maybeName) {
        next.appName = maybeName;
        patchConfig = { ...patchConfig, appName: maybeName };
      }
      lines.push(
        makeLine('info', `[starmeet] Running scripts/resize-logo.sh for "${next.appName}" (${next.primaryColor})...`),
        makeLine('code', `  ✓ watermark.png (240x80)  ✓ favicon.ico (48/32/16)  ✓ logo-512.png (512x512)`),
        makeLine('success', `[OK] Rebrand applied. Tip: you can also edit separately with "starmeet edit name|color|logo".`),
      );
      break;
    }

    case 'user': {
      const action = (args[1] || 'list').toLowerCase();
      if (action === 'add') {
        const username = args[2];
        if (!username || !/^[a-zA-Z0-9._-]{2,32}$/.test(username)) {
          lines.push(makeLine('error', `[ERR] Usage: starmeet user add <username>`));
        } else if (next.users.includes(username)) {
          lines.push(makeLine('warn', `[WARN] Host user "${username}" already exists.`));
        } else {
          next.users.push(username);
          lines.push(
            makeLine('success', `[OK] Prosody moderator account "${username}@meet.jitsi" created.`),
            makeLine('info', `  Admin Panel: ${getSimAdminUrl(next)}`),
          );
        }
      } else if (action === 'del' || action === 'remove') {
        const username = args[2];
        if (!username) {
          lines.push(makeLine('error', `[ERR] Usage: starmeet user del <username>`));
        } else if (!next.users.includes(username)) {
          lines.push(makeLine('warn', `[WARN] User "${username}" not found.`));
        } else {
          next.users = next.users.filter((u) => u !== username);
          lines.push(makeLine('success', `[OK] Moderator account "${username}" removed.`));
        }
      } else if (action === 'list') {
        if (next.users.length === 0) {
          lines.push(makeLine('info', `No host accounts registered. Add one with: starmeet user add admin`));
        } else {
          lines.push(makeLine('info', `Registered Prosody moderator accounts (${next.users.length}):`));
          for (const u of next.users) {
            lines.push(makeLine('code', `  - ${u}@meet.jitsi`));
          }
        }
      } else {
        lines.push(makeLine('error', `[ERR] Usage: starmeet user <add|del|list>`));
      }
      break;
    }

    case 'backup': {
      const stamp = `20261201-0130${String(next.backups.length).padStart(2, '0')}`;
      const file = `starmeet-backup-${stamp}.tar.gz`;
      next.backups.unshift(file);
      lines.push(
        makeLine('info', `[backup] Archiving .env, branding/assets, docker-compose.yml & Prosody accounts...`),
        makeLine('success', `[OK] Backup saved: /opt/starmeet/backups/${file} (428 KB)`),
      );
      break;
    }

    case 'ssl': {
      lines.push(
        makeLine('info', `[ssl-setup] Verifying TLS certificate for ${next.domain}...`),
        makeLine('success', `[OK] TLS certificate active and mounted on port ${next.httpsPort}.`),
      );
      break;
    }

    case 'logs': {
      const target = args[1] || 'web';
      lines.push(
        makeLine('info', `[starmeet] Showing recent logs for container "${target}":`),
        makeLine('code', `2026-12-01 01:28:11 [${target}] Nginx worker listening on 0.0.0.0:443 (mapped ${next.httpsPort})`),
        makeLine('code', `2026-12-01 01:28:14 [${target}] Loaded /config/custom-interface_config.js (APP_NAME="${next.appName}")`),
        makeLine('code', `2026-12-01 01:28:15 [${target}] Serving /admin/ panel & favicon.ico (HTTP 200)`),
      );
      break;
    }

    case 'doctor': {
      lines.push(
        makeLine('info', `[starmeet] Running system diagnostics...`),
        makeLine('code', `  Docker Engine:    27.3.1 (active)`),
        makeLine('code', `  Compose Plugin:   v2.29.7`),
        makeLine('code', `  ImageMagick:      /usr/bin/convert (ready for auto logo resize)`),
        makeLine('code', `  Meet URL:         ${getSimPublicUrl(next)}`),
        makeLine('code', `  Admin Panel:      ${getSimAdminUrl(next)}`),
        makeLine('code', `  Ports Bound:      HTTP=${next.httpPort} | HTTPS=${next.httpsPort} | UDP=${next.jvbPort}`),
        makeLine('code', `  Logo & Favicon:   6/6 normalized files + favicon.ico verified`),
        makeLine('code', `  Service State:    ${next.status === 'running' ? 'Running (4/4 containers healthy)' : 'Stopped'}`),
        makeLine('success', `[OK] Diagnostics completed with 0 critical issues.`),
      );
      break;
    }

    case 'db': {
      const dbSub = (args[1] || 'status').toLowerCase();
      if (dbSub === 'backup') {
        const stamp = `20261207-2205${String(next.backups.length).padStart(2, '0')}`;
        const dbFile = `starmeet-db-${stamp}.db`;
        next.backups.unshift(dbFile);
        lines.push(
          makeLine('info', `[db] Backing up /opt/starmeet/data/starmeet.db...`),
          makeLine('success', `[OK] Local SQLite DB backup saved -> /opt/starmeet/backups/${dbFile}`),
        );
      } else if (dbSub === 'init' || dbSub === 'migrate') {
        lines.push(
          makeLine('info', `[db] Running scripts/init-db.sh ${dbSub}...`),
          makeLine('success', `[OK] SQLite schema verified at /opt/starmeet/data/starmeet.db (WAL mode enabled).`),
        );
      } else {
        lines.push(
          makeLine('info', `[db] Local SQLite Database Status`),
          makeLine('code', `  Engine:       SQLite 3 (Node 22 built-in node:sqlite, 100% local)`),
          makeLine('code', `  DB Path:      /opt/starmeet/data/starmeet.db`),
          makeLine('code', `  Portal URL:   ${getSimPortalUrl(next)}`),
          makeLine('code', `  Tables:       users, sessions, rooms, meetings, activity_logs, settings`),
          makeLine('success', `[OK] Database mounted & healthy (0 external cloud dependencies).`),
        );
      }
      break;
    }

    case 'update': {
      const skipDocker = args.includes('--skip-docker');
      const repoFull = `${config.repoOwner}/${config.repoName}`;
      lines.push(
        makeLine('info', `[update] Creating pre-update backup of .env, data/starmeet.db & branding/assets...`),
        makeLine('info', `[update] Downloading latest StarMeet release from GitHub (${repoFull}@main)...`),
        makeLine('success', `[OK] Fetched latest GitHub commit (git / tarball fallback) — preserved .env, DB & logo assets.`),
        makeLine('code', `  ✓ Updated bin/starmeet, update.sh, install.sh, portal/*, scripts/init-db.sh & docker-compose.yml`),
        makeLine('code', `  ✓ Migrated missing .env keys (PORTAL_PORT=${next.portalPort}, STARMEET_DB_PATH=/data/starmeet.db)`),
        makeLine('code', `  ✓ Initialized/migrated local SQLite database (/opt/starmeet/data/starmeet.db)`),
        makeLine('code', `  ✓ Rebuilt branding/title.html, head.html, admin.html, custom.css & favicon.ico`),
      );
      if (skipDocker) {
        lines.push(makeLine('warn', `[update] Skipped Docker image pull (--skip-docker).`));
      } else {
        lines.push(
          makeLine('info', `[update] Pulling latest Jitsi Meet images & building local Neo-Brutalism Portal container...`),
          makeLine('info', `[update] Running docker compose up -d --build --remove-orphans...`),
          makeLine('success', `[OK] Jitsi Meet + Local Portal + SQLite DB updated and running.`),
        );
        next.status = 'running';
        next.uptimeMinutes = 1;
      }
      lines.push(
        makeLine('success', `[OK] StarMeet Updated Successfully!`),
        makeLine('success', `  Meet URL:     ${getSimPublicUrl(next)}`),
        makeLine('success', `  Portal Panel: ${getSimPortalUrl(next)}`),
        makeLine('success', `  Admin Panel:  ${getSimAdminUrl(next)}`),
      );
      break;
    }

    case 'help':
    case '-h':
    case '--help': {
      lines.push(
        makeLine('info', `StarMeet CLI — github.com/${config.repoOwner}/${config.repoName}`),
        makeLine('code', `  starmeet                      Open full interactive numbered menu (0-21)`),
        makeLine('code', `  starmeet links                Show Meet URL, Portal Panel, Admin Panel & DB path`),
        makeLine('code', `  starmeet db status|init|backup  Manage local SQLite database`),
        makeLine('code', `  starmeet start | stop | restart | status`),
        makeLine('code', `  starmeet edit name|subtitle|logo|color|theme|domain|port|security`),
        makeLine('code', `  starmeet user add <name> | del <name> | list`),
        makeLine('code', `  starmeet update [--skip-docker]   Update from GitHub + SQLite Portal + Jitsi images`),
        makeLine('code', `  starmeet backup | logs [svc] | ssl | doctor | clear`),
      );
      break;
    }

    default: {
      lines.push(
        makeLine('error', `[ERR] Unknown command "${sub}". Type "starmeet" for the full menu or "starmeet help".`),
      );
    }
  }

  next.history = [...state.history, ...lines];
  return { nextState: next, patchConfig };
}
