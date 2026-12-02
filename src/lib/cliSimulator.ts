import { normalizeHex } from './colorUtils';
import { getPublicMeetUrl, isValidPort } from './repoGenerator';
import type { StarMeetConfig } from './types';

export type ServicePowerState = 'running' | 'stopped';

export interface CliOutputLine {
  id: string;
  kind: 'command' | 'info' | 'success' | 'warn' | 'error' | 'code';
  text: string;
}

export interface CliSimState {
  status: ServicePowerState;
  appName: string;
  primaryColor: string;
  httpPort: number;
  httpsPort: number;
  jvbPort: number;
  domain: string;
  users: string[];
  backups: string[];
  uptimeMinutes: number;
  history: CliOutputLine[];
}

let lineSeq = 1;
function makeLine(kind: CliOutputLine['kind'], text: string): CliOutputLine {
  lineSeq += 1;
  return { id: `cli-${lineSeq}`, kind, text };
}

export function createInitialCliState(config: StarMeetConfig): CliSimState {
  return {
    status: 'running',
    appName: config.appName,
    primaryColor: config.primaryColor,
    httpPort: config.httpPort,
    httpsPort: config.httpsPort,
    jvbPort: config.jvbPort,
    domain: config.domain,
    users: config.features.enableAuth ? ['admin'] : [],
    backups: ['starmeet-backup-20261130-033000.tar.gz'],
    uptimeMinutes: 42,
    history: [
      makeLine(
        'info',
        `StarMeet CLI Simulator ready — connected to ${config.repoOwner}/${config.repoName}`,
      ),
      makeLine(
        'code',
        `Type a command like "starmeet status", "starmeet stop", "starmeet start", "starmeet port 8090 8450", or "install.sh".`,
      ),
    ],
  };
}

export function syncCliStateWithConfig(prev: CliSimState, config: StarMeetConfig): CliSimState {
  return {
    ...prev,
    appName: config.appName,
    primaryColor: config.primaryColor,
    httpPort: config.httpPort,
    httpsPort: config.httpsPort,
    jvbPort: config.jvbPort,
    domain: config.domain,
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
  let next: CliSimState = {
    ...state,
    users: [...state.users],
    backups: [...state.backups],
  };
  let patchConfig: Partial<StarMeetConfig> | undefined;

  if (trimmed === 'clear') {
    return {
      nextState: {
        ...next,
        history: [makeLine('info', 'Terminal cleared. Type "starmeet help" for available commands.')],
      },
    };
  }

  // Simulated interactive installer execution
  if (
    trimmed.includes('install.sh') ||
    trimmed === 'install' ||
    trimmed.startsWith('curl ')
  ) {
    const publicUrl = getPublicMeetUrl(config);
    lines.push(
      makeLine('info', `[StarMeet] Checking Docker Engine & ImageMagick...`),
      makeLine('success', `[OK] Docker Compose v2 & ImageMagick 7 ready.`),
      makeLine('info', `[StarMeet] Cloning https://github.com/${config.repoOwner}/${config.repoName}.git -> /opt/starmeet`),
      makeLine('code', `  1) Meet Name:       ${config.appName}`),
      makeLine('code', `  2) Logo Source:     ${config.logoUrl || 'assets/default-logo.svg'}`),
      makeLine('code', `  3) Primary Color:   ${config.primaryColor} (${config.themeMode})`),
      makeLine('code', `  4) Ports:           HTTP=${config.httpPort} | HTTPS=${config.httpsPort} | UDP=${config.jvbPort}`),
      makeLine('info', `[resize-logo] Trimming & generating 6 logo variants (watermark 240x80, favicon.ico, 180/192/512, og-preview)...`),
      makeLine('success', `[OK] Branding assets & .env secrets generated securely.`),
      makeLine('info', `[StarMeet] Opening UFW ports ${config.httpPort}/tcp, ${config.httpsPort}/tcp, ${config.jvbPort}/udp...`),
      makeLine('info', `[StarMeet] Installing /usr/local/bin/starmeet CLI & starting containers...`),
      makeLine('success', `[OK] ${config.appName} is live at ${publicUrl}`),
    );
    next.status = 'running';
    next.uptimeMinutes = 1;
    next.history = [...state.history, ...lines];
    return { nextState: next };
  }

  const tokens = trimmed.split(/\s+/);
  const first = tokens[0];
  const args = first === 'starmeet' ? tokens.slice(1) : tokens;
  const sub = (args[0] || 'help').toLowerCase();

  switch (sub) {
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
          makeLine('success', `[OK] All services are running. Access: https://${next.domain}:${next.httpsPort}`),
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
      );
      break;
    }

    case 'status': {
      const stateLabel = next.status === 'running' ? `Up ${next.uptimeMinutes} minutes (healthy)` : 'Exited (0) — Stopped';
      const url = next.httpsPort === 443 ? `https://${next.domain}` : `https://${next.domain}:${next.httpsPort}`;
      lines.push(
        makeLine('info', `Service:    ${next.appName} (${next.status.toUpperCase()})`),
        makeLine('code', `Public URL: ${url}`),
        makeLine('code', `Ports:      HTTP=${next.httpPort} | HTTPS=${next.httpsPort} | JVB=${next.jvbPort}/udp`),
        makeLine('code', `Primary:    ${next.primaryColor} | Host Users: ${next.users.length}`),
        makeLine('code', `NAME                 STATUS                        PORTS`),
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

      if (!isValidPort(httpVal) || !isValidPort(httpsVal) || !isValidPort(jvbVal)) {
        lines.push(makeLine('error', `[ERR] Usage: starmeet port <http_port> <https_port> [jvb_udp_port]`));
      } else if (httpVal === httpsVal) {
        lines.push(makeLine('error', `[ERR] HTTP and HTTPS ports cannot be identical.`));
      } else {
        next.httpPort = httpVal;
        next.httpsPort = httpsVal;
        next.jvbPort = jvbVal;
        patchConfig = { httpPort: httpVal, httpsPort: httpsVal, jvbPort: jvbVal };
        lines.push(
          makeLine('info', `[starmeet] Updating .env & UFW rules -> HTTP=${httpVal}, HTTPS=${httpsVal}, JVB=${jvbVal}/udp`),
          makeLine('info', `[starmeet] Recreating web & jvb containers...`),
          makeLine('success', `[OK] Ports updated! New URL: https://${next.domain}:${httpsVal}`),
        );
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
        makeLine('success', `[OK] Rebrand applied and web container reloaded. Tip: try "starmeet rebrand MyMeet #059669"`),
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
          lines.push(makeLine('success', `[OK] Prosody moderator account "${username}@meet.jitsi" created.`));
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

    case 'logs': {
      const target = args[1] || 'web';
      lines.push(
        makeLine('info', `[starmeet] Showing recent logs for container "${target}":`),
        makeLine('code', `2026-12-01 01:28:11 [${target}] Nginx worker listening on 0.0.0.0:443 (mapped ${next.httpsPort})`),
        makeLine('code', `2026-12-01 01:28:14 [${target}] Loaded /config/interface_config.js (APP_NAME="${next.appName}")`),
        makeLine('code', `2026-12-01 01:28:15 [${target}] WebSocket /xmpp-websocket upgrade healthy`),
      );
      break;
    }

    case 'doctor': {
      lines.push(
        makeLine('info', `[starmeet] Running system diagnostics...`),
        makeLine('code', `  Docker Engine:    27.3.1 (active)`),
        makeLine('code', `  Compose Plugin:   v2.29.7`),
        makeLine('code', `  ImageMagick:      /usr/bin/convert (ready for auto logo resize)`),
        makeLine('code', `  Ports Bound:      HTTP=${next.httpPort} | HTTPS=${next.httpsPort} | UDP=${next.jvbPort}`),
        makeLine('code', `  Logo Assets:      6/6 normalized files verified`),
        makeLine('code', `  Service State:    ${next.status === 'running' ? 'Running (4/4 containers healthy)' : 'Stopped'}`),
        makeLine('success', `[OK] Diagnostics completed with 0 critical issues.`),
      );
      break;
    }

    case 'help':
    case '-h':
    case '--help': {
      lines.push(
        makeLine('info', `StarMeet CLI — github.com/${config.repoOwner}/${config.repoName}`),
        makeLine('code', `  starmeet start | stop | restart | status`),
        makeLine('code', `  starmeet port <http> <https> [jvb_udp]`),
        makeLine('code', `  starmeet rebrand [AppName] [#HexColor]`),
        makeLine('code', `  starmeet user add <name> | del <name> | list`),
        makeLine('code', `  starmeet backup | logs [svc] | doctor | clear`),
        makeLine('code', `  install.sh   (simulate full interactive installation)`),
      );
      break;
    }

    default: {
      lines.push(
        makeLine('error', `[ERR] Unknown command "${sub}". Run "starmeet help" to see available commands.`),
      );
    }
  }

  next.history = [...state.history, ...lines];
  return { nextState: next, patchConfig };
}
