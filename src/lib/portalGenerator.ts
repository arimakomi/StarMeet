import { deriveBrandPalette } from './colorUtils';
import type { RepoFile, StarMeetConfig } from './types';

function sanitizeSingleQuote(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getMeetUrl(config: StarMeetConfig): string {
  const domain = config.domain.trim() || 'meet.example.com';
  return config.httpsPort === 443 ? `https://${domain}` : `https://${domain}:${config.httpsPort}`;
}

export function generatePortalDockerfile(): string {
  return `# ==============================================================================
# StarMeet Local Neo-Brutalism Portal & SQLite Backend (Zero npm Dependencies)
# Uses Node.js 22 built-in node:sqlite + node:http + node:crypto
# ==============================================================================
FROM node:22-alpine

WORKDIR /app

COPY server.js /app/server.js
COPY public /app/public

RUN echo '{"type":"module"}' > /app/package.json && mkdir -p /data && chown -R node:node /app /data

USER node

ENV NODE_ENV=production
ENV PORTAL_PORT=3080
ENV STARMEET_DB_PATH=/data/starmeet.db

EXPOSE 3080

CMD ["node", "--experimental-sqlite", "/app/server.js"]
`;
}

export function generatePortalServerJs(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  const appName = sanitizeSingleQuote(config.appName.trim() || 'StarMeet');
  const subtitle = sanitizeSingleQuote(
    config.welcomeSubtitle.trim() || 'در چند ثانیه اتاق جلسه بسازید، لینک دعوت بفرستید و با تصویر HD گفتگو کنید.',
  );
  const meetUrl = sanitizeSingleQuote(getMeetUrl(config));

  return `// ==============================================================================
// StarMeet Local Portal Server (Node.js 22 Built-in SQLite + Scrypt + HttpOnly Cookie Auth)
// Repository: https://github.com/${config.repoOwner}/${config.repoName}
// Zero external packages — 100% local SQLite database at STARMEET_DB_PATH
// ==============================================================================
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const PORT = Number(process.env.PORTAL_PORT || ${config.portalPort || 3080});
const HTTP_PORT = Number(process.env.HTTP_PORT || ${config.httpPort || 8080});
const HTTPS_PORT = Number(process.env.HTTPS_PORT || ${config.httpsPort || 8443});
const JITSI_WEB_HOST = String(process.env.JITSI_WEB_HOST || 'web').trim();
const JITSI_WEB_PORT = Number(process.env.JITSI_WEB_PORT || 443);
const SERVER_IP = String(process.env.SERVER_IP || '').trim();
const REDIRECT_DOMAIN = String(process.env.STARMEET_REDIRECT_DOMAIN || '').trim();
const SSL_MODE = String(process.env.STARMEET_SSL_MODE || 'self-signed').trim();
function normalizeProxyPath(raw, fallback) {
  const s = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!s) return fallback;
  if (s.toLowerCase() === 'none' || s === '-') return '';
  if (s === '/') return '/';
  const cleaned = '/' + s.replace(/^\\/+|\\/+$/g, '');
  return cleaned === '/' ? '/' : cleaned;
}
const PORTAL_PROXY_PATH = normalizeProxyPath(process.env.PORTAL_PROXY_PATH, '/');
const HTTPS_PROXY_PATH = normalizeProxyPath(process.env.HTTPS_PROXY_PATH, '/meet');
const HTTP_PROXY_PATH = normalizeProxyPath(process.env.HTTP_PROXY_PATH, '/http');
const JVB_PROXY_PATH = normalizeProxyPath(process.env.JVB_PROXY_PATH, '/colibri-ws');
const DB_PATH = path.resolve(process.env.STARMEET_DB_PATH || '/data/starmeet.db');
const AVATARS_DIR = path.resolve(path.dirname(DB_PATH), 'avatars');
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const DEFAULT_APP_NAME = process.env.STARMEET_APP_NAME || '${appName}';
const DEFAULT_SUBTITLE = process.env.STARMEET_SUBTITLE || '${subtitle}';
const DEFAULT_PRIMARY = process.env.STARMEET_PRIMARY_COLOR || '${palette.base}';
const DEFAULT_MEET_URL = (process.env.PUBLIC_URL || '${meetUrl}').replace(/\\/+$/, '');
const SESSION_COOKIE_NAME = 'starmeet_sid';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(AVATARS_DIR, { recursive: true });
try { fs.chmodSync(AVATARS_DIR, 0o755); } catch {}
const db = new DatabaseSync(DB_PATH);

db.exec(\`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'member',
    active INTEGER NOT NULL DEFAULT 1,
    avatar_file TEXT,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    lobby_enabled INTEGER NOT NULL DEFAULT 1,
    has_passcode INTEGER NOT NULL DEFAULT 0,
    passcode_hint TEXT NOT NULL DEFAULT '',
    max_participants INTEGER NOT NULL DEFAULT 50,
    is_permanent INTEGER NOT NULL DEFAULT 1,
    sessions_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    room_slug TEXT NOT NULL,
    meeting_date TEXT NOT NULL,
    meeting_time TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 45,
    host_name TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'scheduled',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
\`);

// Auto-migrate older SQLite databases safely without data loss
const userCols = db.prepare('PRAGMA table_info(users)').all();
if (!userCols.some((c) => c.name === 'avatar_file')) {
  db.exec('ALTER TABLE users ADD COLUMN avatar_file TEXT');
}

function initDefaultSetting(key, value) {
  db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run(key, String(value));
}

initDefaultSetting('app_name', DEFAULT_APP_NAME);
initDefaultSetting('welcome_subtitle', DEFAULT_SUBTITLE);
initDefaultSetting('primary_color', DEFAULT_PRIMARY);
initDefaultSetting('meet_url', DEFAULT_MEET_URL);
initDefaultSetting('allow_signup', '1');
initDefaultSetting('default_lobby', '1');

function makeId(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + crypto.randomBytes(6).toString('hex');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString('hex');
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(String(expectedHex), 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function sanitizeSlug(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\\s-_]/g, '')
    .replace(/\\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || 'room-' + crypto.randomBytes(3).toString('hex');
}

function isValidEmail(email) {
  return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(String(email || '').trim());
}

function addLog(actor, action, detail, category = 'system') {
  db.prepare(
    'INSERT INTO activity_logs (id, actor, action, detail, category, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(makeId('log'), String(actor), String(action), String(detail), String(category), new Date().toISOString());
}

function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = {};
  for (const row of rows) out[row.key] = row.value;
  return out;
}

function toPublicUser(row) {
  const avatarFile = row.avatar_file ? String(row.avatar_file) : null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    active: Boolean(row.active),
    avatarFile,
    avatarUrl: avatarFile ? '/api/avatars/' + encodeURIComponent(avatarFile) : null,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}

function parseAndValidateAvatarDataUrl(raw) {
  if (typeof raw !== 'string') return { error: 'داده تصویر معتبر نیست.' };
  const match = raw.trim().match(/^data:image\\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\\s]+)$/);
  if (!match) {
    return { error: 'فقط فرمت‌های تصویری PNG، JPG و WebP مجاز هستند.' };
  }
  const buf = Buffer.from(match[2].replace(/\\s+/g, ''), 'base64');
  if (buf.length < 16 || buf.length > MAX_AVATAR_BYTES) {
    return { error: 'حجم تصویر باید کمتر از ۲ مگابایت باشد.' };
  }
  const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp =
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (isPng) return { buffer: buf, ext: 'png', mime: 'image/png' };
  if (isJpg) return { buffer: buf, ext: 'jpg', mime: 'image/jpeg' };
  if (isWebp) return { buffer: buf, ext: 'webp', mime: 'image/webp' };
  return { error: 'محتوای فایل با فرمت تصویری مجاز مطابقت ندارد.' };
}

function removeAvatarFileSafe(filename) {
  if (!filename || !/^[a-zA-Z0-9_-]+\\.(png|jpg|webp)$/.test(String(filename))) return;
  const resolved = path.resolve(AVATARS_DIR, String(filename));
  if (!resolved.startsWith(AVATARS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {}
}

function isSameOriginMutation(req) {
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ')) return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (!rawHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === rawHost;
  } catch {
    return false;
  }
}

function toPublicRoom(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    lobbyEnabled: Boolean(row.lobby_enabled),
    hasPasscode: Boolean(row.has_passcode),
    passcodeHint: row.passcode_hint || '',
    maxParticipants: Number(row.max_participants || 50),
    isPermanent: Boolean(row.is_permanent),
    sessionsCount: Number(row.sessions_count || 0),
    createdAt: row.created_at,
  };
}

function toPublicMeeting(row) {
  return {
    id: row.id,
    title: row.title,
    roomSlug: row.room_slug,
    date: row.meeting_date,
    time: row.meeting_time,
    durationMinutes: Number(row.duration_minutes || 45),
    hostName: row.host_name,
    ownerId: row.owner_id,
    notes: row.notes || '',
    status: row.status || 'scheduled',
    createdAt: row.created_at,
  };
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  if (!header) return map;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

function isHttpsRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function buildSessionCookie(req, token, maxAgeSeconds) {
  const parts = [
    SESSION_COOKIE_NAME + '=' + encodeURIComponent(token),
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=' + String(maxAgeSeconds),
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  }, extraHeaders));
  res.end(body);
}

function readJsonBody(req, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthContext(req) {
  let token = '';
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req);
    token = String(cookies[SESSION_COOKIE_NAME] || '').trim();
  }
  if (!token || token.length < 32) return null;
  const now = new Date().toISOString();
  const row = db
    .prepare(
      \`SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ? AND u.active = 1\`
    )
    .get(token, now);
  if (!row) return null;
  return { token, user: row };
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expires.toISOString(),
    now.toISOString()
  );
  return token;
}

const JITSI_ROOT_PREFIXES = [
  '/libs/',
  '/css/',
  '/images/',
  '/static/',
  '/fonts/',
  '/lang/',
  '/sounds/',
  '/about/',
  '/admin/',
  '/colibri-ws/',
];
const JITSI_ROOT_EXACT = new Set([
  '/config.js',
  '/interface_config.js',
  '/external_api.js',
  '/logging_config.js',
  '/manifest.json',
  '/pwa-worker.js',
  '/favicon.ico',
  '/http-bind',
  '/xmpp-websocket',
  '/colibri-ws',
  '/_unlock',
  '/body.html',
  '/head.html',
  '/title.html',
  '/admin',
]);

function resolveJitsiUpstreamPath(rawPathname, search) {
  const q = search || '';
  if (JVB_PROXY_PATH && JVB_PROXY_PATH !== '/colibri-ws') {
    if (rawPathname === JVB_PROXY_PATH || rawPathname.startsWith(JVB_PROXY_PATH + '/')) {
      return '/colibri-ws' + rawPathname.slice(JVB_PROXY_PATH.length) + q;
    }
  }
  if (HTTPS_PROXY_PATH && HTTPS_PROXY_PATH !== '/' && HTTPS_PROXY_PATH !== PORTAL_PROXY_PATH) {
    if (rawPathname === HTTPS_PROXY_PATH) {
      return '/' + q;
    }
    if (rawPathname.startsWith(HTTPS_PROXY_PATH + '/')) {
      return rawPathname.slice(HTTPS_PROXY_PATH.length) + q;
    }
  }
  if (JITSI_ROOT_EXACT.has(rawPathname) || JITSI_ROOT_PREFIXES.some((p) => rawPathname.startsWith(p))) {
    return rawPathname + q;
  }
  return null;
}

function proxyHttpToJitsiWeb(req, res, upstreamPath) {
  const headers = Object.assign({}, req.headers);
  delete headers.connection;
  const upstreamReq = https.request(
    {
      host: JITSI_WEB_HOST,
      port: JITSI_WEB_PORT,
      path: upstreamPath,
      method: req.method || 'GET',
      headers,
      rejectUnauthorized: false,
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );
  upstreamReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Jitsi web upstream unavailable');
  });
  req.pipe(upstreamReq);
}

function isAuthorizedRoomSlug(rawSlug) {
  const slug = String(rawSlug || '').trim().toLowerCase();
  if (!slug || slug.length > 80 || !/^[a-z0-9_-]+$/.test(slug)) return false;
  const inRooms = db.prepare('SELECT 1 AS ok FROM rooms WHERE LOWER(slug) = ? LIMIT 1').get(slug);
  if (inRooms) return true;
  const inMeetings = db.prepare('SELECT 1 AS ok FROM meetings WHERE LOWER(room_slug) = ? LIMIT 1').get(slug);
  return Boolean(inMeetings);
}

function getPortalRedirectUrl(blockedDirect) {
  const base = PORTAL_PROXY_PATH && PORTAL_PROXY_PATH !== '/' ? PORTAL_PROXY_PATH : '/';
  if (!blockedDirect) return base;
  return (base === '/' ? '/' : base + '/') + '?blocked=direct';
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const rawPathname = parsedUrl.pathname;

    // Block direct access to Jitsi Meet welcome page and arbitrary uncreated rooms
    // Rooms must be created via the Portal main page or User Panel; valid invite links work for all guests
    if (HTTPS_PROXY_PATH && HTTPS_PROXY_PATH !== '/' && HTTPS_PROXY_PATH !== PORTAL_PROXY_PATH) {
      if (rawPathname === HTTPS_PROXY_PATH || rawPathname === HTTPS_PROXY_PATH + '/') {
        res.writeHead(302, { Location: getPortalRedirectUrl(true), 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      if (rawPathname.startsWith(HTTPS_PROXY_PATH + '/')) {
        const subPath = rawPathname.slice(HTTPS_PROXY_PATH.length);
        const isKnownAsset =
          JITSI_ROOT_EXACT.has(subPath) ||
          JITSI_ROOT_PREFIXES.some((p) => subPath.startsWith(p)) ||
          subPath.includes('.');
        if (!isKnownAsset) {
          const slugMatch = subPath.match(/^\\/([a-zA-Z0-9_-]{1,80})\\/?$/);
          if (slugMatch && !isAuthorizedRoomSlug(slugMatch[1])) {
            res.writeHead(302, { Location: getPortalRedirectUrl(true), 'Cache-Control': 'no-store' });
            res.end();
            return;
          }
        }
      }
    }

    // Transparently bridge Jitsi root-relative assets (/libs, /css, /http-bind, etc.) to internal Jitsi web container
    // Prevents "Missing /libs/lib-jitsi-meet.min.js" when Meet is reverse-proxied under a subpath like /q or /meet
    const jitsiTarget = resolveJitsiUpstreamPath(rawPathname, parsedUrl.search);
    if (jitsiTarget) {
      return proxyHttpToJitsiWeb(req, res, jitsiTarget);
    }

    let pathname = rawPathname;
    if (PORTAL_PROXY_PATH && PORTAL_PROXY_PATH !== '/') {
      if (pathname === PORTAL_PROXY_PATH) {
        pathname = '/';
      } else if (pathname.startsWith(PORTAL_PROXY_PATH + '/')) {
        pathname = pathname.slice(PORTAL_PROXY_PATH.length) || '/';
      }
    }
    const method = req.method || 'GET';

    // Public Health & Bootstrap
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, engine: 'sqlite', dbPath: DB_PATH });
    }

    if (method === 'GET' && pathname === '/api/bootstrap') {
      const settings = getSettingsMap();
      const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
      const roomCount = db.prepare('SELECT COUNT(*) AS c FROM rooms').get().c;
      return sendJson(res, 200, {
        appName: settings.app_name || DEFAULT_APP_NAME,
        welcomeSubtitle: settings.welcome_subtitle || DEFAULT_SUBTITLE,
        primaryColor: settings.primary_color || DEFAULT_PRIMARY,
        meetUrl: settings.meet_url || DEFAULT_MEET_URL,
        httpPort: HTTP_PORT,
        httpsPort: HTTPS_PORT,
        portalPort: PORT,
        serverIp: SERVER_IP,
        redirectDomain: REDIRECT_DOMAIN,
        sslMode: SSL_MODE,
        proxyPaths: {
          portal: PORTAL_PROXY_PATH || '/',
          https: HTTPS_PROXY_PATH || '/',
          http: HTTP_PROXY_PATH || '',
          jvb: JVB_PROXY_PATH || '/colibri-ws',
        },
        allowSignup: settings.allow_signup !== '0',
        stats: { users: Number(userCount), rooms: Number(roomCount) },
      });
    }

    // Auth: Register (First user silently and atomically claims Admin role)
    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const fullName = String(body.fullName || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (fullName.length < 2) return sendJson(res, 400, { error: 'نام باید حداقل ۲ کاراکتر باشد.' });
      if (!isValidEmail(email)) return sendJson(res, 400, { error: 'ایمیل معتبر نیست.' });
      if (password.length < 6) return sendJson(res, 400, { error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });

      const settings = getSettingsMap();
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) return sendJson(res, 409, { error: 'این ایمیل قبلاً ثبت شده است.' });

      db.exec('BEGIN IMMEDIATE');
      let createdUser;
      try {
        const total = Number(db.prepare('SELECT COUNT(*) AS c FROM users').get().c);
        if (total > 0 && settings.allow_signup === '0') {
          db.exec('ROLLBACK');
          return sendJson(res, 403, { error: 'ثبت‌نام عمومی توسط مدیر غیرفعال شده است.' });
        }
        const role = total === 0 ? 'admin' : 'member';
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashPassword(password, salt);
        const now = new Date().toISOString();
        const id = makeId('usr');
        db.prepare(
          \`INSERT INTO users (id, full_name, email, role, active, password_salt, password_hash, created_at, last_login_at)
           VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)\`
        ).run(id, fullName, email, role, salt, hash, now, now);
        createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        addLog(fullName, 'ثبت‌نام کاربر جدید', email + ' (' + role + ')', 'auth');
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }

      const token = createSession(createdUser.id);
      return sendJson(
        res,
        201,
        { token, user: toPublicUser(createdUser) },
        { 'Set-Cookie': buildSessionCookie(req, token, SESSION_TTL_SECONDS) }
      );
    }

    // Auth: Login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
        return sendJson(res, 401, { error: 'ایمیل یا رمز عبور نادرست است.' });
      }
      if (!user.active) {
        return sendJson(res, 403, { error: 'این حساب کاربری غیرفعال شده است.' });
      }
      const now = new Date().toISOString();
      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);
      addLog(user.full_name, 'ورود به پنل', user.email, 'auth');
      const token = createSession(user.id);
      const refreshed = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      return sendJson(
        res,
        200,
        { token, user: toPublicUser(refreshed) },
        { 'Set-Cookie': buildSessionCookie(req, token, SESSION_TTL_SECONDS) }
      );
    }

    // Auth: Logout & Me
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const ctx = getAuthContext(req);
      if (ctx) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(ctx.token);
      }
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookie(req, '', 0) }
      );
    }

    // Public User Avatars (served safely from AVATARS_DIR for Portal & Jitsi Meet)
    if (method === 'GET' && pathname.startsWith('/api/avatars/')) {
      const avatarMatch = pathname.match(/^\\/api\\/avatars\\/([a-zA-Z0-9_-]+\\.(?:png|jpg|webp))$/);
      if (!avatarMatch) {
        return sendJson(res, 404, { error: 'تصویر یافت نشد.' });
      }
      const filename = avatarMatch[1];
      const resolved = path.resolve(AVATARS_DIR, filename);
      if (!resolved.startsWith(AVATARS_DIR + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        return sendJson(res, 404, { error: 'تصویر یافت نشد.' });
      }
      const ext = path.extname(filename).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(resolved).pipe(res);
      return;
    }

    // Public Room Existence Check (used by Jitsi Meet to block arbitrary direct room URLs)
    if (method === 'GET' && pathname === '/api/rooms/check') {
      const slugParam = String(parsedUrl.searchParams.get('slug') || '').trim();
      const exists = isAuthorizedRoomSlug(slugParam);
      return sendJson(res, 200, { exists, slug: slugParam.toLowerCase() }, { 'Cache-Control': 'no-store' });
    }

    // Quick Room Registration from Main Homepage (ensures rooms are created only through Portal)
    if (method === 'POST' && pathname === '/api/rooms/quick') {
      if (!isSameOriginMutation(req)) {
        return sendJson(res, 403, { error: 'درخواست نامعتبر (Origin mismatch).' });
      }
      const body = await readJsonBody(req);
      const RESERVED_SLUGS = new Set([
        'libs', 'css', 'images', 'static', 'fonts', 'lang', 'sounds', 'about', 'admin',
        'api', 'http-bind', 'xmpp-websocket', 'colibri-ws', '_unlock',
      ]);
      const slug = sanitizeSlug(body.slug || body.title);
      if (RESERVED_SLUGS.has(slug)) {
        return sendJson(res, 400, { error: 'این شناسه اتاق رزرو شده است؛ نام دیگری انتخاب کنید.' });
      }
      const ctx = getAuthContext(req);
      const cleanTitle = String(body.title || slug).trim().slice(0, 80) || slug;
      const cleanDisplayName =
        String((ctx && ctx.user && ctx.user.full_name) || body.displayName || 'میزبان جلسه').trim().slice(0, 60) ||
        'میزبان جلسه';
      const existing = db.prepare('SELECT id, slug FROM rooms WHERE LOWER(slug) = ?').get(slug.toLowerCase());
      if (!existing) {
        const settings = getSettingsMap();
        const id = makeId('room');
        const now = new Date().toISOString();
        db.prepare(
          \`INSERT OR IGNORE INTO rooms (id, slug, title, owner_id, owner_name, lobby_enabled, has_passcode, passcode_hint, max_participants, is_permanent, sessions_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, '', 50, 0, 1, ?)\`
        ).run(
          id,
          slug,
          cleanTitle,
          ctx && ctx.user ? ctx.user.id : 'guest',
          cleanDisplayName,
          settings.default_lobby === '0' ? 0 : 1,
          now
        );
        addLog(cleanDisplayName, 'شروع اتاق از صفحه اصلی', cleanTitle + ' (/' + slug + ')', 'room');
      } else {
        db.prepare('UPDATE rooms SET sessions_count = sessions_count + 1 WHERE id = ?').run(existing.id);
      }
      return sendJson(res, 200, { ok: true, slug });
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const ctx = getAuthContext(req);
      if (!ctx) return sendJson(res, 401, { error: 'ابتدا وارد حساب کاربری شوید.' });
      return sendJson(res, 200, { user: toPublicUser(ctx.user) });
    }

    // Protected API Routes
    if (pathname.startsWith('/api/')) {
      const ctx = getAuthContext(req);
      if (!ctx) return sendJson(res, 401, { error: 'دسترسی غیرمجاز؛ ابتدا وارد شوید.' });
      const currentUser = ctx.user;

      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !isSameOriginMutation(req)) {
        return sendJson(res, 403, { error: 'درخواست نامعتبر (Origin mismatch).' });
      }

      // User Profile Avatar Upload / Remove (strictly scoped to signed-in currentUser.id)
      if (pathname === '/api/profile/avatar') {
        if (method === 'POST') {
          let body;
          try {
            body = await readJsonBody(req, 3 * 1024 * 1024);
          } catch {
            return sendJson(res, 413, { error: 'حجم تصویر بیش از حد مجاز است.' });
          }
          const parsed = parseAndValidateAvatarDataUrl(body.imageDataUrl);
          if (parsed.error) {
            return sendJson(res, 400, { error: parsed.error });
          }
          const safeUserId = String(currentUser.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'user';
          const filename = safeUserId + '_' + crypto.randomBytes(6).toString('hex') + '.' + parsed.ext;
          const filePath = path.resolve(AVATARS_DIR, filename);
          if (!filePath.startsWith(AVATARS_DIR + path.sep)) {
            return sendJson(res, 400, { error: 'مسیر ذخیره تصویر نامعتبر است.' });
          }
          fs.writeFileSync(filePath, parsed.buffer, { mode: 0o644 });
          try { fs.chmodSync(filePath, 0o644); } catch {}
          if (currentUser.avatar_file) {
            removeAvatarFileSafe(currentUser.avatar_file);
          }
          db.prepare('UPDATE users SET avatar_file = ? WHERE id = ?').run(filename, currentUser.id);
          addLog(currentUser.full_name, 'به‌روزرسانی عکس پروفایل', 'تصویر جدید ذخیره و برای جلسات Jitsi همگام شد.', 'user');
          const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(currentUser.id);
          return sendJson(res, 200, { user: toPublicUser(updated) });
        }

        if (method === 'DELETE') {
          if (currentUser.avatar_file) {
            removeAvatarFileSafe(currentUser.avatar_file);
          }
          db.prepare('UPDATE users SET avatar_file = NULL WHERE id = ?').run(currentUser.id);
          addLog(currentUser.full_name, 'حذف عکس پروفایل', 'تصویر پروفایل کاربر حذف شد.', 'user');
          const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(currentUser.id);
          return sendJson(res, 200, { user: toPublicUser(updated) });
        }
      }

      // Rooms CRUD
      if (method === 'GET' && pathname === '/api/rooms') {
        const rows = db.prepare('SELECT * FROM rooms ORDER BY created_at DESC').all();
        return sendJson(res, 200, { rooms: rows.map(toPublicRoom) });
      }

      if (method === 'POST' && pathname === '/api/rooms') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        if (title.length < 2) return sendJson(res, 400, { error: 'عنوان اتاق حداقل ۲ کاراکتر باشد.' });
        const slug = sanitizeSlug(body.slug || title);
        const dup = db.prepare('SELECT id FROM rooms WHERE slug = ?').get(slug);
        if (dup) return sendJson(res, 409, { error: 'اتاقی با این شناسه قبلاً ساخته شده است.' });
        const id = makeId('room');
        const now = new Date().toISOString();
        const maxP = Math.max(2, Math.min(500, Number(body.maxParticipants) || 50));
        db.prepare(
          \`INSERT INTO rooms (id, slug, title, owner_id, owner_name, lobby_enabled, has_passcode, passcode_hint, max_participants, is_permanent, sessions_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)\`
        ).run(
          id,
          slug,
          title,
          currentUser.id,
          currentUser.full_name,
          body.lobbyEnabled === false ? 0 : 1,
          body.hasPasscode ? 1 : 0,
          String(body.passcodeHint || '').slice(0, 80),
          maxP,
          body.isPermanent === false ? 0 : 1,
          now
        );
        addLog(currentUser.full_name, 'ساخت اتاق جدید', title + ' (/' + slug + ')', 'room');
        const created = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
        return sendJson(res, 201, { room: toPublicRoom(created) });
      }

      const roomMatch = pathname.match(/^\\/api\\/rooms\\/([a-zA-Z0-9_-]+)$/);
      if (roomMatch) {
        const roomId = roomMatch[1];
        const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
        if (!room) return sendJson(res, 404, { error: 'اتاق یافت نشد.' });
        const canManage = currentUser.role === 'admin' || room.owner_id === currentUser.id;
        if (!canManage) return sendJson(res, 403, { error: 'فقط سازنده اتاق یا مدیر اجازه تغییر دارد.' });

        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          if (typeof body.lobbyEnabled === 'boolean') {
            db.prepare('UPDATE rooms SET lobby_enabled = ? WHERE id = ?').run(body.lobbyEnabled ? 1 : 0, roomId);
          }
          if (body.incrementSession) {
            db.prepare('UPDATE rooms SET sessions_count = sessions_count + 1 WHERE id = ?').run(roomId);
          }
          const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
          return sendJson(res, 200, { room: toPublicRoom(updated) });
        }

        if (method === 'DELETE') {
          db.prepare('DELETE FROM rooms WHERE id = ?').run(roomId);
          addLog(currentUser.full_name, 'حذف اتاق', room.title, 'room');
          return sendJson(res, 200, { ok: true });
        }
      }

      // Meetings CRUD
      if (method === 'GET' && pathname === '/api/meetings') {
        const rows = db.prepare('SELECT * FROM meetings ORDER BY meeting_date ASC, meeting_time ASC').all();
        return sendJson(res, 200, { meetings: rows.map(toPublicMeeting) });
      }

      if (method === 'POST' && pathname === '/api/meetings') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        const date = String(body.date || '').trim();
        const time = String(body.time || '').trim();
        if (title.length < 2 || !date || !time) {
          return sendJson(res, 400, { error: 'عنوان، تاریخ و ساعت جلسه الزامی است.' });
        }
        const id = makeId('meet');
        const slug = sanitizeSlug(body.roomSlug || title);
        const dur = Math.max(10, Math.min(480, Number(body.durationMinutes) || 45));
        db.prepare(
          \`INSERT INTO meetings (id, title, room_slug, meeting_date, meeting_time, duration_minutes, host_name, owner_id, notes, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)\`
        ).run(id, title, slug, date, time, dur, currentUser.full_name, currentUser.id, String(body.notes || '').slice(0, 400), new Date().toISOString());
        addLog(currentUser.full_name, 'زمان‌بندی جلسه جدید', title + ' (' + date + ' ' + time + ')', 'meeting');
        const created = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
        return sendJson(res, 201, { meeting: toPublicMeeting(created) });
      }

      const meetMatch = pathname.match(/^\\/api\\/meetings\\/([a-zA-Z0-9_-]+)$/);
      if (meetMatch) {
        const meetId = meetMatch[1];
        const meeting = db.prepare('SELECT * FROM meetings WHERE id = ?').get(meetId);
        if (!meeting) return sendJson(res, 404, { error: 'جلسه یافت نشد.' });
        const canManage = currentUser.role === 'admin' || meeting.owner_id === currentUser.id;
        if (!canManage) return sendJson(res, 403, { error: 'فقط میزبان یا مدیر اجازه تغییر دارد.' });

        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const allowed = ['scheduled', 'live', 'completed'];
          if (allowed.includes(body.status)) {
            db.prepare('UPDATE meetings SET status = ? WHERE id = ?').run(body.status, meetId);
          }
          const updated = db.prepare('SELECT * FROM meetings WHERE id = ?').get(meetId);
          return sendJson(res, 200, { meeting: toPublicMeeting(updated) });
        }

        if (method === 'DELETE') {
          db.prepare('DELETE FROM meetings WHERE id = ?').run(meetId);
          addLog(currentUser.full_name, 'حذف جلسه زمان‌بندی‌شده', meeting.title, 'meeting');
          return sendJson(res, 200, { ok: true });
        }
      }

      // Users Management (Admin Only)
      if (pathname === '/api/users' || pathname.startsWith('/api/users/')) {
        if (currentUser.role !== 'admin') {
          return sendJson(res, 403, { error: 'این بخش مخصوص مدیر سیستم (Admin) است.' });
        }
        if (method === 'GET' && pathname === '/api/users') {
          const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
          return sendJson(res, 200, { users: rows.map(toPublicUser) });
        }
        if (method === 'POST' && pathname === '/api/users') {
          const body = await readJsonBody(req);
          const fullName = String(body.fullName || '').trim();
          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          const role = ['admin', 'moderator', 'member'].includes(body.role) ? body.role : 'member';
          if (fullName.length < 2 || !isValidEmail(email) || password.length < 6) {
            return sendJson(res, 400, { error: 'اطلاعات کاربر معتبر نیست.' });
          }
          if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
            return sendJson(res, 409, { error: 'ایمیل تکراری است.' });
          }
          const salt = crypto.randomBytes(16).toString('hex');
          const hash = hashPassword(password, salt);
          const id = makeId('usr');
          db.prepare(
            \`INSERT INTO users (id, full_name, email, role, active, password_salt, password_hash, created_at)
             VALUES (?, ?, ?, ?, 1, ?, ?, ?)\`
          ).run(id, fullName, email, role, salt, hash, new Date().toISOString());
          addLog(currentUser.full_name, 'افزودن کاربر توسط مدیر', email + ' (' + role + ')', 'user');
          return sendJson(res, 201, { user: toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
        }
        const userMatch = pathname.match(/^\\/api\\/users\\/([a-zA-Z0-9_-]+)$/);
        if (userMatch) {
          const targetId = userMatch[1];
          const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
          if (!target) return sendJson(res, 404, { error: 'کاربر یافت نشد.' });
          if (method === 'PATCH') {
            const body = await readJsonBody(req);
            if (targetId === currentUser.id && (body.active === false || (body.role && body.role !== 'admin'))) {
              return sendJson(res, 400, { error: 'نمی‌توانید دسترسی مدیر خودتان را لغو کنید.' });
            }
            if (['admin', 'moderator', 'member'].includes(body.role)) {
              db.prepare('UPDATE users SET role = ? WHERE id = ?').run(body.role, targetId);
            }
            if (typeof body.active === 'boolean') {
              db.prepare('UPDATE users SET active = ? WHERE id = ?').run(body.active ? 1 : 0, targetId);
            }
            addLog(currentUser.full_name, 'ویرایش دسترسی کاربر', target.email, 'user');
            return sendJson(res, 200, { user: toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(targetId)) });
          }
          if (method === 'DELETE') {
            if (targetId === currentUser.id) return sendJson(res, 400, { error: 'امکان حذف حساب فعلی وجود ندارد.' });
            if (target.avatar_file) removeAvatarFileSafe(target.avatar_file);
            db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
            addLog(currentUser.full_name, 'حذف کاربر', target.email, 'user');
            return sendJson(res, 200, { ok: true });
          }
        }
      }

      // Activity Logs & Local DB Status
      if (method === 'GET' && pathname === '/api/logs') {
        const rows = db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 80').all();
        return sendJson(res, 200, { logs: rows });
      }

      if (method === 'GET' && pathname === '/api/db/status') {
        const sizeBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
        return sendJson(res, 200, {
          engine: 'SQLite (Local)',
          dbPath: DB_PATH,
          sizeBytes,
          tables: {
            users: Number(db.prepare('SELECT COUNT(*) AS c FROM users').get().c),
            rooms: Number(db.prepare('SELECT COUNT(*) AS c FROM rooms').get().c),
            meetings: Number(db.prepare('SELECT COUNT(*) AS c FROM meetings').get().c),
            sessions: Number(db.prepare('SELECT COUNT(*) AS c FROM sessions').get().c),
            activity_logs: Number(db.prepare('SELECT COUNT(*) AS c FROM activity_logs').get().c),
          },
        });
      }

      // Portal Settings (Admin Only)
      if (pathname === '/api/settings') {
        if (method === 'GET') {
          return sendJson(res, 200, { settings: getSettingsMap() });
        }
        if (method === 'PUT') {
          if (currentUser.role !== 'admin') return sendJson(res, 403, { error: 'فقط مدیر اجازه ویرایش تنظیمات دارد.' });
          const body = await readJsonBody(req);
          const allowedKeys = ['app_name', 'welcome_subtitle', 'primary_color', 'meet_url', 'allow_signup', 'default_lobby'];
          for (const k of allowedKeys) {
            if (body[k] !== undefined) {
              db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(k, String(body[k]).slice(0, 240));
            }
          }
          addLog(currentUser.full_name, 'به‌روزرسانی تنظیمات پورتال', 'تنظیمات برند و دسترسی در SQLite ذخیره شد.', 'settings');
          return sendJson(res, 200, { settings: getSettingsMap() });
        }
      }

      return sendJson(res, 404, { error: 'مسیر API یافت نشد.' });
    }

    // Serve Neo-Brutalism Portal SPA safely from PUBLIC_DIR
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\\/+/, '');
    const targetPath = path.resolve(PUBLIC_DIR, rel);
    const safeFile =
      targetPath.startsWith(PUBLIC_DIR + path.sep) && fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()
        ? targetPath
        : path.join(PUBLIC_DIR, 'index.html');

    const ext = path.extname(safeFile).toLowerCase();
    const mime =
      ext === '.html'
        ? 'text/html; charset=utf-8'
        : ext === '.css'
          ? 'text/css; charset=utf-8'
          : ext === '.js'
            ? 'application/javascript; charset=utf-8'
            : ext === '.svg'
              ? 'image/svg+xml'
              : 'application/octet-stream';

    if (ext === '.html') {
      const injectedPaths = JSON.stringify({
        portal: PORTAL_PROXY_PATH || '/',
        https: HTTPS_PROXY_PATH || '/',
        http: HTTP_PROXY_PATH || '',
        jvb: JVB_PROXY_PATH || '/colibri-ws',
      }).replace(/</g, '\\u003c');
      const html = fs
        .readFileSync(safeFile, 'utf8')
        .replace('</head>', '<script>window.__STARMEET_PROXY_PATHS__=' + injectedPaths + ';</script></head>');
      res.writeHead(200, { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
      res.end(html);
      return;
    }

    res.writeHead(200, { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(safeFile).pipe(res);
  } catch (error) {
    sendJson(res, 500, { error: 'خطای داخلی سرور محلی.' });
  }
});

// Transparent WebSocket tunnel for /xmpp-websocket & /colibri-ws when proxied through root domain
server.on('upgrade', (req, socket, head) => {
  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const jitsiTarget = resolveJitsiUpstreamPath(parsedUrl.pathname, parsedUrl.search);
    if (!jitsiTarget) {
      socket.destroy();
      return;
    }
    const upstream = tls.connect(
      { host: JITSI_WEB_HOST, port: JITSI_WEB_PORT, rejectUnauthorized: false },
      () => {
        let reqHead = (req.method || 'GET') + ' ' + jitsiTarget + ' HTTP/1.1\\r\\n';
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          reqHead += req.rawHeaders[i] + ': ' + req.rawHeaders[i + 1] + '\\r\\n';
        }
        reqHead += '\\r\\n';
        upstream.write(reqHead);
        if (head && head.length) upstream.write(head);
        socket.pipe(upstream);
        upstream.pipe(socket);
      },
    );
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  } catch {
    socket.destroy();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(\`[StarMeet Portal] Neo-Brutalism Portal + Local SQLite running on http://0.0.0.0:\${PORT} (PortalPath: \${PORTAL_PROXY_PATH}, MeetPath: \${HTTPS_PROXY_PATH}, JitsiBridge: \${JITSI_WEB_HOST}:\${JITSI_WEB_PORT}, DB: \${DB_PATH})\`);
});
`;
}

export function generatePortalIndexHtml(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  const safeName = escapeHtml(config.appName.trim() || 'StarMeet');
  const safeSub = escapeHtml(
    config.welcomeSubtitle.trim() ||
      'در چند ثانیه اتاق جلسه بسازید، لینک دعوت را بفرستید و با تصویر HD و صدای شفاف گفتگو کنید.',
  );

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName} — پلتفرم جلسات ویدیویی آنلاین</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Vazirmatn:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #FAF7F0;
      --ink: #111111;
      --brand: ${palette.base};
      --yellow: #FFE600;
      --mint: #A7F3D0;
      --lilac: #DDD6FE;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Vazirmatn', system-ui, sans-serif;
      background: var(--bg);
      background-image: radial-gradient(rgba(17,17,17,0.12) 1px, transparent 1px);
      background-size: 20px 20px;
      color: var(--ink);
    }
    .wrap { max-width: 1220px; margin: 0 auto; padding: 0 20px; }
    .nb-card { background: #fff; border: 2px solid var(--ink); border-radius: 12px; box-shadow: 4px 4px 0 var(--ink); }
    .nb-card-sm { background: #fff; border: 2px solid var(--ink); border-radius: 10px; box-shadow: 3px 3px 0 var(--ink); }
    .nb-btn {
      font-family: inherit; font-weight: 800; font-size: 13px; padding: 10px 18px;
      border: 2px solid var(--ink); border-radius: 8px; box-shadow: 3px 3px 0 var(--ink);
      cursor: pointer; background: #fff; color: var(--ink); transition: transform 120ms ease, box-shadow 120ms ease;
      white-space: nowrap;
    }
    .nb-btn:hover { transform: translate(-1px,-1px); box-shadow: 4px 4px 0 var(--ink); }
    .nb-btn:active { transform: translate(2px,2px); box-shadow: 1px 1px 0 var(--ink); }
    .nb-btn-primary { background: var(--yellow); color: var(--ink); }
    .nb-btn-brand { background: var(--brand); color: #fff; }
    .nb-btn-dark { background: var(--ink); color: #fff; }
    .nb-input {
      width: 100%; font-family: inherit; font-size: 14px; padding: 10px 14px;
      border: 2px solid var(--ink); border-radius: 8px; background: #fff; color: var(--ink); outline: none;
    }
    .nb-input:focus { box-shadow: 3px 3px 0 var(--ink); }
    header {
      position: sticky; top: 0; z-index: 30; background: #fff; border-bottom: 2px solid var(--ink);
    }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; height: 68px; }
    .brand { font-size: 20px; font-weight: 900; letter-spacing: -0.02em; white-space: nowrap; cursor: pointer; }
    nav { display: flex; gap: 22px; }
    nav button { background: none; border: 0; font-family: inherit; font-size: 14px; font-weight: 800; cursor: pointer; padding: 6px 2px; border-bottom: 2px solid transparent; color: #525252; }
    nav button.active { border-bottom-color: var(--ink); color: var(--ink); }
    .sec { margin-top: 56px; }
    .grid-2 { display: grid; grid-template-columns: 1.18fr 0.82fr; gap: 24px; align-items: stretch; }
    .grid-2-eq { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 16px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 18px; }
    .hidden { display: none !important; }
    .mono { font-family: 'JetBrains Mono', monospace; direction: ltr; display: inline-block; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .list-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px; border: 2px solid var(--ink); border-radius: 10px; background: #fff; margin-bottom: 10px; box-shadow: 3px 3px 0 var(--ink); }
    details.faq { background: #fff; border: 2px solid var(--ink); border-radius: 10px; box-shadow: 3px 3px 0 var(--ink); margin-bottom: 12px; overflow: hidden; }
    details.faq summary { list-style: none; padding: 16px 20px; font-weight: 800; font-size: 15px; cursor: pointer; display: flex; align-items: center; justify-content: space-between; }
    details.faq summary::-webkit-details-marker { display: none; }
    details.faq p { margin: 0; padding: 14px 20px 18px; background: var(--bg); border-top: 2px solid #e5e5e5; font-size: 14px; line-height: 1.85; color: #333; }
    footer { margin-top: 64px; padding: 24px 0 40px; border-top: 2px solid var(--ink); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; font-size: 13px; }
    @media (max-width: 900px) { .grid-2, .grid-2-eq, .grid-4, .grid-3 { grid-template-columns: 1fr; } nav { display: none; } }
  </style>
</head>
<body>
  <header>
    <div class="wrap topbar">
      <div class="brand" id="brandTitle">${safeName}</div>
      <nav>
        <button id="navHome" class="active" type="button">صفحه اصلی</button>
        <button id="navPanel" type="button">پنل جلسات و اتاق‌ها</button>
      </nav>
      <button id="authActionBtn" class="nb-btn nb-btn-primary" type="button">ورود / ثبت‌نام</button>
    </div>
  </header>

  <main class="wrap" style="padding-top: 32px; padding-bottom: 56px;">
    <!-- END-USER VIDEO CONFERENCING LANDING VIEW -->
    <section id="landingView">
      <div id="directBlockedNotice" class="nb-card hidden" style="padding: 14px 18px; margin-bottom: 18px; background: var(--yellow); display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
        <div style="font-size: 13px; font-weight: 800;">
          دسترسی مستقیم به صفحه میت غیرفعال است. برای ساخت و شروع اتاق جلسه، فقط از کادر زیر یا پنل کاربری استفاده کنید.
        </div>
        <button id="dismissBlockedNoticeBtn" class="nb-btn" type="button" style="padding: 6px 12px; font-size: 12px;">متوجه شدم</button>
      </div>
      <!-- SECTION 1: HERO & INSTANT ROOM LAUNCHER -->
      <div class="grid-2">
        <div class="nb-card" style="padding: 32px; display: flex; flex-direction: column; justify-content: space-between; gap: 22px;">
          <div>
            <div style="font-size: 12px; font-weight: 800; color: #525252; margin-bottom: 10px;">
              تماس تصویری HD بدون محدودیت زمان · مستقیم در مرورگر بدون نصب
            </div>
            <h1 id="heroTitle" style="font-size: clamp(1.9rem, 3.6vw, 3rem); line-height: 1.24; margin: 0 0 14px; font-weight: 900;">
              جلسات ویدیویی شفاف، سریع و امن برای تیم‌ها و کلاس‌های آنلاین
            </h1>
            <p id="heroSub" style="font-size: 15px; line-height: 1.85; margin: 0; color: #333;">${safeSub}</p>
          </div>

          <div id="heroLauncher" style="background: #FAF7F0; border: 2px solid #111; border-radius: 10px; padding: 18px; display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <span style="font-size: 13px; font-weight: 800;">شروع یا ورود فوری به اتاق جلسه</span>
              <button id="heroRandomBtn" type="button" style="background: none; border: 0; font-family: inherit; font-size: 12px; font-weight: 800; cursor: pointer; text-decoration: underline;">شناسه تصادفی</button>
            </div>
            <div class="grid-2-eq">
              <div>
                <label for="quickDisplayName" style="display: block; font-size: 11px; font-weight: 800; margin-bottom: 5px;">نام نمایشی شما در جلسه</label>
                <input id="quickDisplayName" class="nb-input" placeholder="مثلاً سارا کریمی" />
              </div>
              <div>
                <label for="quickTitleInput" style="display: block; font-size: 11px; font-weight: 800; margin-bottom: 5px;">عنوان جلسه (نمایش در بالای اتاق)</label>
                <input id="quickTitleInput" class="nb-input" value="جلسه هفتگی تیم" placeholder="مثلاً جلسه بررسی پروژه" />
              </div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <input id="quickRoomInput" class="nb-input mono" style="flex: 1; min-width: 180px;" placeholder="team-sync" value="team-sync" />
              <button id="quickJoinBtn" class="nb-btn nb-btn-brand" type="button">شروع و ورود به جلسه</button>
            </div>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; color: #444;">
              <span id="liveRoomLinkPreview" class="mono" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">-</span>
              <button id="copyQuickLinkBtn" type="button" style="background: none; border: 0; font-family: inherit; font-size: 12px; font-weight: 800; cursor: pointer; text-decoration: underline;">کپی لینک دعوت</button>
            </div>
          </div>

          <div style="display: flex; gap: 12px; flex-wrap: wrap;">
            <button id="heroOpenPanelBtn" class="nb-btn nb-btn-primary" type="button">ثبت‌نام رایگان و ساخت اتاق دائمی</button>
            <button id="heroLoginBtn" class="nb-btn" type="button">ورود به حساب کاربری</button>
          </div>
        </div>

        <!-- LIVE NEO-BRUTALIST ROOM PREVIEW -->
        <div class="nb-card" style="padding: 24px; background: var(--mint); display: flex; flex-direction: column; justify-content: space-between; gap: 16px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
            <div>
              <div id="previewSubject" style="font-size: 16px; font-weight: 900;">جلسه هفتگی تیم</div>
              <div id="previewSlug" class="mono" style="font-size: 12px; color: #262626;">/team-sync</div>
            </div>
            <span style="padding: 4px 10px; background: var(--yellow); border: 2px solid #111; border-radius: 6px; font-size: 11px; font-weight: 900;">کیفیت HD</span>
          </div>

          <div style="background: var(--bg); background-image: radial-gradient(rgba(17,17,17,0.12) 1px, transparent 1px); background-size: 18px 18px; border: 2px solid #111; border-radius: 10px; padding: 16px;">
            <div class="grid-2-eq" style="margin-bottom: 14px;">
              <div style="background: #fff; border: 2px solid #111; border-radius: 10px; padding: 18px 12px; text-align: center; box-shadow: 3px 3px 0 var(--yellow);">
                <div id="previewAvatar" style="width: 44px; height: 44px; margin: 0 auto 10px; border: 2px solid #111; border-radius: 8px; background: var(--brand); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 900;">م</div>
                <div id="previewDisplayName" style="font-size: 13px; font-weight: 800;">میزبان جلسه</div>
                <div style="font-size: 11px; color: #525252; margin-top: 3px;">دوربین و صدا آماده</div>
              </div>
              <div style="background: #fff; border: 2px solid #111; border-radius: 10px; padding: 18px 12px; text-align: center; box-shadow: 3px 3px 0 #111;">
                <div style="width: 44px; height: 44px; margin: 0 auto 10px; border: 2px solid #111; border-radius: 8px; background: var(--yellow); color: #111; display: flex; align-items: center; justify-content: center; font-weight: 900;">س</div>
                <div style="font-size: 13px; font-weight: 800;">سارا کریمی</div>
                <div style="font-size: 11px; color: #525252; margin-top: 3px;">متصل با مرورگر</div>
              </div>
            </div>
            <div style="background: #fff; border: 2px solid #111; border-radius: 8px; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 800; box-shadow: 2px 2px 0 #111;">
              <span>اشتراک صفحه · چت زنده · لابی</span>
              <span>HD 1080p</span>
            </div>
          </div>

          <div class="nb-card-sm" style="padding: 13px 16px; display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 800;">
            <span>نام و موضوع جلسه همگام با محیط ویدیویی</span>
            <span style="color: #065F46;">آماده اتصال</span>
          </div>
        </div>
      </div>

      <!-- SECTION 2: 4-CARD PROOF STRIP -->
      <div class="grid-4 sec">
        <div class="nb-card-sm" style="padding: 20px;">
          <div style="font-size: 12px; font-weight: 800; color: #525252;">کیفیت تصویر و صدا</div>
          <div style="font-size: 19px; font-weight: 900; margin-top: 6px;">شفاف HD 1080p</div>
          <p style="font-size: 12px; color: #444; line-height: 1.7; margin: 6px 0 0;">تنظیم هوشمند کیفیت بر اساس سرعت اینترنت و صدای بدون نویز</p>
        </div>
        <div class="nb-card-sm" style="padding: 20px; background: var(--yellow);">
          <div style="font-size: 12px; font-weight: 800;">ورود آنی بدون نصب</div>
          <div style="font-size: 19px; font-weight: 900; margin-top: 6px;">۱۰۰٪ تحت مرورگر</div>
          <p style="font-size: 12px; color: #222; line-height: 1.7; margin: 6px 0 0;">اجرا روی موبایل، تبلت و کامپیوتر تنها با کلیک روی لینک دعوت</p>
        </div>
        <div class="nb-card-sm" style="padding: 20px;">
          <div style="font-size: 12px; font-weight: 800; color: #525252;">همکاری زنده</div>
          <div style="font-size: 19px; font-weight: 900; margin-top: 6px;">اشتراک صفحه و چت</div>
          <p style="font-size: 12px; color: #444; line-height: 1.7; margin: 6px 0 0;">نمایش اسلاید و پنجره کار هم‌زمان با چت متنی و بالا بردن دست</p>
        </div>
        <div class="nb-card-sm" style="padding: 20px; background: var(--lilac);">
          <div style="font-size: 12px; font-weight: 800;">حریم خصوصی جلسه</div>
          <div style="font-size: 19px; font-weight: 900; margin-top: 6px;">اتاق انتظار و رمز</div>
          <p style="font-size: 12px; color: #222; line-height: 1.7; margin: 6px 0 0;">تأیید ورود مهمان‌ها در لابی و قفل کردن اتاق توسط میزبان</p>
        </div>
      </div>

      <!-- SECTION 3: 6-CARD FEATURES BENTO -->
      <div class="sec">
        <h2 style="font-size: 28px; font-weight: 900; margin: 0 0 8px;">همه امکاناتی که برای یک جلسه آنلاین بی‌نقص نیاز دارید</h2>
        <p style="font-size: 15px; color: #444; margin: 0 0 22px;">محیطی تمیز، سریع و حرفه‌ای تا تمام تمرکز شما روی گفتگو و ارائه باشد.</p>
        <div class="grid-3">
          <article class="nb-card" style="padding: 24px;">
            <h3 style="margin: 0 0 10px; font-size: 18px; font-weight: 900;">تماس تصویری گروهی با نمای هوشمند</h3>
            <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #444;">جابه‌جایی آسان بین نمای شبکه‌ای (Tile View) و تمرکز خودکار روی سخنران فعال با کیفیت پایدار.</p>
          </article>
          <article class="nb-card" style="padding: 24px; background: var(--mint);">
            <h3 style="margin: 0 0 10px; font-size: 18px; font-weight: 900;">اشتراک‌گذاری صفحه با وضوح بالا</h3>
            <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #222;">ارائه اسلاید، فایل یا محیط برنامه‌نویسی تنها با یک کلیک و همراه با انتقال صدای سیستم.</p>
          </article>
          <article class="nb-card" style="padding: 24px;">
            <h3 style="margin: 0 0 10px; font-size: 18px; font-weight: 900;">اتاق‌های دائمی با لینک اختصاصی</h3>
            <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #444;">برای هر تیم یا کلاس لینک ثابت بسازید تا اعضا همیشه با نام و عنوان مشخص وارد اتاق شوند.</p>
          </article>
          <article class="nb-card" style="padding: 24px; background: var(--lilac);">
            <h3 style="margin: 0 0 10px; font-size: 18px; font-weight: 900;">تقویم و زمان‌بندی دقیق جلسات</h3>
            <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #222;">جلسات آینده را با تاریخ، ساعت و موضوع ثبت کنید و دعوت‌نامه آماده را برای شرکت‌کنندگان بفرستید.</p>
          </article>
          <article class="nb-card" style="padding: 24px;">
            <h3 style="margin: 0 0 10px; font-size: 18px; font-weight: 900;">چت زنده، نظرسنجی و بالا بردن دست</h3>
            <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #444;">ارسال پیام و لینک در طول مکالمه و مدیریت منظم نوبت صحبت در جلسات گروهی و آموزشی.</p>
          </article>
          <article class="nb-card" style="padding: 24px; background: var(--yellow);">
            <h3 style="margin: 0 0 10px; font-size: 18px; font-weight: 900;">اتاق انتظار (Lobby) و قفل رمزدار</h3>
            <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #222;">مهمان‌ها را پیش از ورود در اتاق انتظار نگه دارید و با قفل رمزدار امنیت جلسه را تضمین کنید.</p>
          </article>
        </div>
      </div>

      <!-- SECTION 4: 3-STEP HOW IT WORKS -->
      <div class="nb-card sec" style="padding: 30px;">
        <h2 style="font-size: 26px; font-weight: 900; margin: 0 0 8px;">چطور در کمتر از ۱۰ ثانیه جلسه را شروع کنید؟</h2>
        <p style="font-size: 14px; color: #444; margin: 0 0 22px;">فقط سه قدم ساده و بدون نیاز به نصب هیچ برنامه‌ای.</p>
        <div class="grid-3">
          <div class="nb-card-sm" style="padding: 22px; background: var(--yellow);">
            <div style="font-size: 28px; font-weight: 900; margin-bottom: 8px;">۰۱</div>
            <div style="font-size: 16px; font-weight: 900; margin-bottom: 6px;">نام خود و موضوع جلسه را بنویسید</div>
            <p style="margin: 0; font-size: 13px; line-height: 1.8;">نام نمایشی شما و عنوان جلسه به‌صورت خودکار به صفحه تماس ویدیویی منتقل می‌شود.</p>
          </div>
          <div class="nb-card-sm" style="padding: 22px; background: var(--mint);">
            <div style="font-size: 28px; font-weight: 900; margin-bottom: 8px;">۰۲</div>
            <div style="font-size: 16px; font-weight: 900; margin-bottom: 6px;">لینک دعوت را برای مهمان‌ها بفرستید</div>
            <p style="margin: 0; font-size: 13px; line-height: 1.8;">لینک اتاق را با یک کلیک کپی کنید و در پیام‌رسان یا ایمیل با اعضای جلسه به اشتراک بگذارید.</p>
          </div>
          <div class="nb-card-sm" style="padding: 22px; background: var(--lilac);">
            <div style="font-size: 28px; font-weight: 900; margin-bottom: 8px;">۰۳</div>
            <div style="font-size: 16px; font-weight: 900; margin-bottom: 6px;">با تصویر شفاف و بدون قطعی گفتگو کنید</div>
            <p style="margin: 0; font-size: 13px; line-height: 1.8;">صدا و دوربینتان را پیش از ورود بررسی کنید و با تمام ابزارهای ارائه و چت وارد گفتگو شوید.</p>
          </div>
        </div>
      </div>

      <!-- SECTION 5: 4 USE CASES -->
      <div class="sec">
        <h2 style="font-size: 26px; font-weight: 900; margin: 0 0 8px;">ساخته‌شده برای هر سبک گفتگو و همکاری آنلاین</h2>
        <p style="font-size: 14px; color: #444; margin: 0 0 22px;">مناسب تیم‌های دورکار، آموزشگاه‌ها، مشاوران و رویدادهای زنده.</p>
        <div class="grid-4">
          <div class="nb-card-sm" style="padding: 22px;">
            <h3 style="margin: 0 0 8px; font-size: 16px; font-weight: 900;">تیم‌های کاری و استارتاپ‌ها</h3>
            <p style="margin: 0; font-size: 13px; line-height: 1.75; color: #444;">اتاق دائمی برای استندآپ روزانه و مرور پروژه‌ها بدون محدودیت ۴۰ دقیقه‌ای.</p>
          </div>
          <div class="nb-card-sm" style="padding: 22px;">
            <h3 style="margin: 0 0 8px; font-size: 16px; font-weight: 900;">کلاس‌های آنلاین و آموزشگاه‌ها</h3>
            <p style="margin: 0; font-size: 13px; line-height: 1.75; color: #444;">تدریس زنده با اشتراک‌گذاری اسلاید، چت کلاسی و بالا بردن دست دانش‌آموزان.</p>
          </div>
          <div class="nb-card-sm" style="padding: 22px;">
            <h3 style="margin: 0 0 8px; font-size: 16px; font-weight: 900;">مشاوره و مصاحبه‌های شغلی</h3>
            <p style="margin: 0; font-size: 13px; line-height: 1.75; color: #444;">اتاق انتظار اختصاصی برای پذیرش منظم مراجعان با حفظ کامل حریم خصوصی.</p>
          </div>
          <div class="nb-card-sm" style="padding: 22px;">
            <h3 style="margin: 0 0 8px; font-size: 16px; font-weight: 900;">وبینار و ارائه‌های گروهی</h3>
            <p style="margin: 0; font-size: 13px; line-height: 1.75; color: #444;">برگزاری دمو و رویداد آنلاین با کیفیت پایدار و لینک دعوت ساده برای مهمان‌ها.</p>
          </div>
        </div>
      </div>

      <!-- SECTION 6: FAQ ACCORDION -->
      <div class="sec">
        <h2 style="font-size: 26px; font-weight: 900; margin: 0 0 18px;">سوالات متداول کاربران</h2>
        <details class="faq" open>
          <summary>آیا برای شرکت در جلسه باید برنامه‌ای نصب کنیم؟<span>+</span></summary>
          <p>خیر. تمام جلسات به‌صورت مستقیم داخل مرورگر موبایل، تبلت و کامپیوتر اجرا می‌شوند و کافی است روی لینک دعوت کلیک کنید.</p>
        </details>
        <details class="faq">
          <summary>چطور نام نمایشی و عنوان جلسه در اتاق ویدیویی نمایش داده می‌شود؟<span>+</span></summary>
          <p>نام نمایشی و عنوان جلسه‌ای که در فرم صفحه اصلی یا داخل پنل کاربری وارد می‌کنید، به‌طور خودکار با محیط تماس ویدیویی همگام می‌شود.</p>
        </details>
        <details class="faq">
          <summary>آیا مهمان‌ها بدون ثبت‌نام می‌توانند وارد اتاق شوند؟<span>+</span></summary>
          <p>بله. مهمان‌ها تنها با باز کردن لینک دعوت و نوشتن نام خود می‌توانند وارد جلسه شوند و نیازی به ساخت حساب ندارند.</p>
        </details>
        <details class="faq">
          <summary>چطور می‌توان از ورود افراد متفرقه جلوگیری کرد؟<span>+</span></summary>
          <p>در پنل کاربری می‌توانید برای هر اتاق قابلیت اتاق انتظار (Lobby) یا رمز ورود قرار دهید تا تنها با تأیید میزبان وارد گفتگو شوند.</p>
        </details>
      </div>

      <!-- SECTION 7: FINAL CTA BANNER -->
      <div class="nb-card sec" style="padding: 34px; background: var(--yellow); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px;">
        <div style="max-width: 660px;">
          <h2 style="margin: 0 0 8px; font-size: 26px; font-weight: 900;">آماده برگزاری اولین جلسه شفاف و بی‌دردسر هستید؟</h2>
          <p style="margin: 0; font-size: 15px; line-height: 1.8;">همین حالا اتاق جلسه خود را باز کنید یا حساب کاربری رایگان بسازید تا اتاق‌های دائمی و تقویم جلساتتان همیشه آماده باشد.</p>
        </div>
        <div style="display: flex; gap: 12px; flex-wrap: wrap;">
          <button id="finalStartBtn" class="nb-btn nb-btn-dark" type="button">شروع جلسه فوری</button>
          <button id="finalSignupBtn" class="nb-btn" type="button">ثبت‌نام رایگان</button>
        </div>
      </div>

      <footer>
        <div style="font-weight: 900;"><span id="footerBrand">${safeName}</span> · پلتفرم اختصاصی جلسات ویدیویی آنلاین</div>
        <div style="display: flex; gap: 18px; font-weight: 800;">
          <button id="footerStartBtn" type="button" style="background: none; border: 0; font-family: inherit; font-weight: 800; cursor: pointer;">شروع جلسه</button>
          <button id="footerPanelBtn" type="button" style="background: none; border: 0; font-family: inherit; font-weight: 800; cursor: pointer;">پنل جلسات</button>
        </div>
      </footer>
    </section>

    <!-- AUTH VIEW (CLEAN — NO FIRST-ADMIN BANNER) -->
    <section id="authView" class="hidden" style="max-width: 480px; margin: 28px auto;">
      <div class="nb-card" style="padding: 28px;">
        <div style="display: flex; gap: 8px; margin-bottom: 20px;">
          <button id="tabLoginBtn" class="nb-btn nb-btn-dark" style="flex: 1;" type="button">ورود به حساب</button>
          <button id="tabRegisterBtn" class="nb-btn" style="flex: 1;" type="button">ثبت‌نام رایگان</button>
        </div>
        <form id="authForm" style="display: flex; flex-direction: column; gap: 14px;">
          <div id="fullNameWrap" class="hidden">
            <label for="authFullName" style="display: block; font-size: 13px; font-weight: 800; margin-bottom: 6px;">نام و نام خانوادگی (نام نمایشی در جلسات)</label>
            <input id="authFullName" class="nb-input" placeholder="مثلاً سارا کریمی" />
          </div>
          <div>
            <label for="authEmail" style="display: block; font-size: 13px; font-weight: 800; margin-bottom: 6px;">ایمیل</label>
            <input id="authEmail" type="email" class="nb-input" placeholder="you@example.com" required />
          </div>
          <div>
            <label for="authPassword" style="display: block; font-size: 13px; font-weight: 800; margin-bottom: 6px;">رمز عبور</label>
            <input id="authPassword" type="password" class="nb-input" placeholder="حداقل ۶ کاراکتر" required />
          </div>
          <div id="authError" style="color: #B91C1C; font-size: 13px; font-weight: 800;"></div>
          <button id="authSubmitBtn" class="nb-btn nb-btn-primary" type="submit">ورود به پنل جلسات</button>
        </form>
      </div>
    </section>

    <!-- FULL PANEL VIEW -->
    <section id="panelView" class="hidden">
      <div class="nb-card" style="padding: 20px; margin-bottom: 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; background: var(--yellow);">
        <div style="display: flex; align-items: center; gap: 14px; min-width: 0;">
          <div style="position: relative; flex-shrink: 0;">
            <input id="avatarFileInput" type="file" accept="image/png,image/jpeg,image/webp" style="display: none;" />
            <button id="panelAvatarBtn" type="button" title="تغییر عکس پروفایل" style="width: 66px; height: 66px; padding: 0; border: 2px solid #111; border-radius: 12px; box-shadow: 3px 3px 0 #111; background: var(--brand); color: #fff; font-size: 22px; font-weight: 900; overflow: hidden; cursor: pointer; display: flex; align-items: center; justify-content: center;">
              <span id="panelAvatarInitial">ک</span>
              <img id="panelAvatarImg" alt="عکس پروفایل" class="hidden" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
            </button>
          </div>
          <div style="min-width: 0;">
            <div style="font-size: 12px; font-weight: 800;">پنل جلسات و اتاق‌های شما · عکس پروفایل در میت هم نمایش داده می‌شود</div>
            <div id="panelUserGreeting" style="font-size: 20px; font-weight: 900; margin-top: 2px;">خوش آمدید</div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px;">
              <button id="uploadAvatarBtn" class="nb-btn" type="button" style="padding: 6px 12px; font-size: 12px;">افزودن عکس پروفایل (نمایش در میت)</button>
              <button id="removeAvatarBtn" class="nb-btn hidden" type="button" style="padding: 6px 10px; font-size: 12px; background: #FCA5A5;">حذف عکس</button>
              <span id="avatarStatusMsg" style="font-size: 12px; font-weight: 800;"></span>
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 8px;">
          <button id="logoutBtn" class="nb-btn nb-btn-dark" type="button">خروج از حساب</button>
        </div>
      </div>

      <div class="tabs">
        <button class="nb-btn nb-btn-dark" data-panel-tab="rooms" type="button">اتاق‌ها و لینک دعوت</button>
        <button class="nb-btn" data-panel-tab="meetings" type="button">زمان‌بندی جلسات</button>
        <button class="nb-btn" data-panel-tab="users" id="usersTabBtn" type="button">کاربران و نقش‌ها</button>
        <button class="nb-btn" data-panel-tab="logs" type="button">گزارش فعالیت</button>
      </div>

      <!-- ROOMS TAB -->
      <div id="tabRooms">
        <div class="nb-card" style="padding: 20px; margin-bottom: 18px;">
          <h3 style="margin: 0 0 12px;">ساخت اتاق جلسه جدید</h3>
          <form id="createRoomForm" style="display: grid; grid-template-columns: 1fr 1fr auto; gap: 10px;">
            <input id="roomTitleInput" class="nb-input" placeholder="عنوان جلسه (مثلاً جلسه تیم فروش)" required />
            <input id="roomSlugInput" class="nb-input mono" placeholder="شناسه انگلیسی (اختیاری)" />
            <button class="nb-btn nb-btn-brand" type="submit">ایجاد اتاق</button>
          </form>
        </div>
        <div id="roomsList"></div>
      </div>

      <!-- MEETINGS TAB -->
      <div id="tabMeetings" class="hidden">
        <div class="nb-card" style="padding: 20px; margin-bottom: 18px;">
          <h3 style="margin: 0 0 12px;">زمان‌بندی جلسه جدید</h3>
          <form id="createMeetingForm" style="display: grid; grid-template-columns: 1.5fr 1fr 1fr auto; gap: 10px;">
            <input id="meetTitleInput" class="nb-input" placeholder="موضوع جلسه" required />
            <input id="meetDateInput" type="date" class="nb-input" required />
            <input id="meetTimeInput" type="time" class="nb-input" value="16:00" required />
            <button class="nb-btn nb-btn-primary" type="submit">ثبت جلسه</button>
          </form>
        </div>
        <div id="meetingsList"></div>
      </div>

      <!-- USERS TAB -->
      <div id="tabUsers" class="hidden">
        <div id="usersList"></div>
      </div>

      <!-- LOGS TAB -->
      <div id="tabLogs" class="hidden">
        <div class="nb-card" style="padding: 18px; margin-bottom: 16px; background: var(--lilac);" id="dbStatusBox"></div>
        <div id="logsList"></div>
      </div>
    </section>
  </main>

  <script>
    (function () {
      let authToken = null;
      let currentUser = null;
      let authMode = 'login';
      let bootstrap = {
        appName: '${sanitizeSingleQuote(config.appName.trim() || 'StarMeet')}',
        meetUrl: '${sanitizeSingleQuote(getMeetUrl(config))}',
        httpsPort: ${config.httpsPort || 8443},
        serverIp: '',
        redirectDomain: '',
        sslMode: 'self-signed',
        proxyPaths: window.__STARMEET_PROXY_PATHS__ || { portal: '/', https: '/meet', http: '/http', jvb: '/colibri-ws' },
      };

      const $ = (id) => document.getElementById(id);

      function getPortalApiBase() {
        const portalPath = String((bootstrap.proxyPaths && bootstrap.proxyPaths.portal) || '/').trim();
        if (portalPath && portalPath !== '/') {
          const norm = '/' + portalPath.replace(/^\\/+|\\/+$/g, '');
          const locPath = window.location.pathname || '/';
          if (locPath === norm || locPath.startsWith(norm + '/')) {
            return norm;
          }
        }
        return '';
      }

      function isProxiedHostMode() {
        const host = window.location.hostname || bootstrap.serverIp || '127.0.0.1';
        const proxiedDomain = String(bootstrap.redirectDomain || '').trim().toLowerCase();
        return Boolean(
          (proxiedDomain && host.toLowerCase() === proxiedDomain) ||
          (bootstrap.sslMode === 'reverse-proxy' && !window.location.port)
        );
      }

      function getDynamicMeetBaseUrl() {
        const host = window.location.hostname || bootstrap.serverIp || '127.0.0.1';
        const httpsPort = Number(bootstrap.httpsPort || 8443);
        const isProxiedHost = isProxiedHostMode();
        if (isProxiedHost) {
          const rawHttpsPath = String((bootstrap.proxyPaths && bootstrap.proxyPaths.https) || '/').trim();
          const httpsSuffix = rawHttpsPath && rawHttpsPath !== '/' ? '/' + rawHttpsPath.replace(/^\\/+|\\/+$/g, '') : '';
          return 'https://' + host + httpsSuffix;
        }
        if (httpsPort === 443) {
          return 'https://' + host;
        }
        return 'https://' + host + ':' + httpsPort;
      }

      function sanitizeClientSlug(raw) {
        const cleaned = String(raw || '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9\\s-_]/g, '')
          .replace(/\\s+/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48);
        return cleaned || 'team-sync';
      }

      function getPortalAvatarUrl(user) {
        if (!user || !user.avatarFile) return null;
        return getPortalApiBase() + '/api/avatars/' + encodeURIComponent(user.avatarFile);
      }

      function getMeetAvatarUrl(user) {
        if (!user || !user.avatarFile) return null;
        const encoded = encodeURIComponent(user.avatarFile);
        if (isProxiedHostMode()) {
          return window.location.origin + getPortalApiBase() + '/api/avatars/' + encoded;
        }
        return getDynamicMeetBaseUrl() + '/images/avatars/' + encoded;
      }

      function buildSyncedMeetUrl(slug, title, displayName) {
        const cleanSlug = sanitizeClientSlug(slug);
        const cleanTitle = String(title || cleanSlug).trim();
        const cleanName = String(displayName || (currentUser && currentUser.fullName) || 'میزبان جلسه').trim();
        const hashParts = [
          'userInfo.displayName=' + encodeURIComponent(JSON.stringify(cleanName)),
          'config.subject=' + encodeURIComponent(JSON.stringify(cleanTitle)),
          'config.prejoinConfig.enabled=true',
        ];
        if (currentUser && currentUser.email) {
          hashParts.push('userInfo.email=' + encodeURIComponent(JSON.stringify(currentUser.email)));
        }
        if (currentUser) {
          const avatarUrl = getMeetAvatarUrl(currentUser) || '';
          hashParts.push('userInfo.avatarURL=' + encodeURIComponent(JSON.stringify(avatarUrl)));
        }
        return getDynamicMeetBaseUrl() + '/' + encodeURIComponent(cleanSlug) + '#' + hashParts.join('&');
      }

      function renderHeroAvatar(name) {
        const box = $('previewAvatar');
        if (!box) return;
        const avatarSrc = getPortalAvatarUrl(currentUser);
        box.textContent = '';
        box.style.overflow = 'hidden';
        if (avatarSrc) {
          const img = document.createElement('img');
          img.src = avatarSrc;
          img.alt = name;
          img.style.width = '100%';
          img.style.height = '100%';
          img.style.objectFit = 'cover';
          img.style.display = 'block';
          box.appendChild(img);
        } else {
          box.textContent = name.slice(0, 1).toUpperCase();
        }
      }

      function refreshHeroPreview() {
        const slug = sanitizeClientSlug($('quickRoomInput').value);
        const title = ($('quickTitleInput').value || slug).trim();
        const name = ($('quickDisplayName').value || (currentUser && currentUser.fullName) || 'میزبان جلسه').trim();
        $('previewSubject').textContent = title;
        $('previewSlug').textContent = '/' + slug;
        $('previewDisplayName').textContent = name;
        renderHeroAvatar(name);
        $('liveRoomLinkPreview').textContent = getDynamicMeetBaseUrl() + '/' + slug;
      }

      function renderUserAvatarUI() {
        const authBtn = $('authActionBtn');
        const img = $('panelAvatarImg');
        const initial = $('panelAvatarInitial');
        const uploadBtn = $('uploadAvatarBtn');
        const removeBtn = $('removeAvatarBtn');
        if (!currentUser) {
          authBtn.textContent = 'ورود / ثبت‌نام';
          authBtn.style.display = '';
          authBtn.style.alignItems = '';
          authBtn.style.gap = '';
          if (img) { img.classList.add('hidden'); img.removeAttribute('src'); }
          if (initial) { initial.classList.remove('hidden'); initial.textContent = 'ک'; }
          if (removeBtn) removeBtn.classList.add('hidden');
          refreshHeroPreview();
          return;
        }
        const avatarSrc = getPortalAvatarUrl(currentUser);
        const letter = String(currentUser.fullName || 'ک').slice(0, 1).toUpperCase();

        // Topbar user button with crisp avatar thumbnail
        authBtn.textContent = '';
        authBtn.style.display = 'inline-flex';
        authBtn.style.alignItems = 'center';
        authBtn.style.gap = '8px';
        if (avatarSrc) {
          const thumb = document.createElement('img');
          thumb.src = avatarSrc;
          thumb.alt = currentUser.fullName;
          thumb.style.width = '24px';
          thumb.style.height = '24px';
          thumb.style.borderRadius = '6px';
          thumb.style.border = '2px solid #111';
          thumb.style.objectFit = 'cover';
          thumb.style.background = '#fff';
          authBtn.appendChild(thumb);
        }
        const nameSpan = document.createElement('span');
        nameSpan.textContent = currentUser.fullName;
        authBtn.appendChild(nameSpan);

        // Panel banner 66x66 avatar
        if (avatarSrc) {
          img.src = avatarSrc;
          img.classList.remove('hidden');
          initial.classList.add('hidden');
          uploadBtn.textContent = 'تغییر عکس پروفایل';
          removeBtn.classList.remove('hidden');
        } else {
          img.classList.add('hidden');
          img.removeAttribute('src');
          initial.textContent = letter;
          initial.classList.remove('hidden');
          uploadBtn.textContent = 'افزودن عکس پروفایل (نمایش در میت)';
          removeBtn.classList.add('hidden');
        }
        refreshHeroPreview();
      }

      async function cropAvatarFileToDataUrl(file) {
        const allowed = ['image/png', 'image/jpeg', 'image/webp'];
        if (!allowed.includes(file.type)) {
          throw new Error('فقط فایل PNG، JPG یا WebP مجاز است.');
        }
        if (file.size > 8 * 1024 * 1024) {
          throw new Error('حجم عکس نباید بیشتر از ۸ مگابایت باشد.');
        }
        const rawUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
          reader.readAsDataURL(file);
        });
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('فایل انتخاب‌شده تصویر معتبر نیست.'));
          el.src = rawUrl;
        });
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const side = Math.min(w, h);
        const sx = Math.max(0, Math.floor((w - side) / 2));
        const sy = Math.max(0, Math.floor((h - side) / 2));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        return canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.88);
      }

      async function api(path, opts = {}) {
        const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
        if (authToken) headers.Authorization = 'Bearer ' + authToken;
        const fullPath = getPortalApiBase() + path;
        const res = await fetch(fullPath, Object.assign({ credentials: 'same-origin' }, opts, { headers }));
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'خطا در ارتباط با سرور');
        return data;
      }

      function showView(view) {
        $('landingView').classList.toggle('hidden', view !== 'landing');
        $('authView').classList.toggle('hidden', view !== 'auth');
        $('panelView').classList.toggle('hidden', view !== 'panel');
        $('navHome').classList.toggle('active', view === 'landing');
        $('navPanel').classList.toggle('active', view === 'panel');
      }

      function setAuthMode(mode) {
        authMode = mode;
        $('fullNameWrap').classList.toggle('hidden', mode !== 'register');
        $('tabLoginBtn').className = mode === 'login' ? 'nb-btn nb-btn-dark' : 'nb-btn';
        $('tabRegisterBtn').className = mode === 'register' ? 'nb-btn nb-btn-dark' : 'nb-btn';
        $('authSubmitBtn').textContent = mode === 'register' ? 'ثبت‌نام و ورود به پنل جلسات' : 'ورود به پنل جلسات';
        $('authError').textContent = '';
      }

      function applySignedInUser(user) {
        currentUser = user;
        $('panelUserGreeting').textContent = 'خوش آمدید، ' + currentUser.fullName;
        if (!$('quickDisplayName').value.trim()) {
          $('quickDisplayName').value = currentUser.fullName;
        }
        renderUserAvatarUI();
      }

      function createRow(titleText, subText, buttons) {
        const row = document.createElement('div');
        row.className = 'list-row';
        const info = document.createElement('div');
        const h = document.createElement('div');
        h.style.fontWeight = '800';
        h.textContent = titleText;
        const s = document.createElement('div');
        s.style.fontSize = '12px';
        s.style.color = '#444';
        s.style.marginTop = '4px';
        s.textContent = subText;
        info.appendChild(h);
        info.appendChild(s);
        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '8px';
        actions.style.flexWrap = 'wrap';
        buttons.forEach((b) => actions.appendChild(b));
        row.appendChild(info);
        row.appendChild(actions);
        return row;
      }

      async function loadPanelData() {
        const [roomsRes, meetingsRes, logsRes, dbRes] = await Promise.all([
          api('/api/rooms'),
          api('/api/meetings'),
          api('/api/logs'),
          api('/api/db/status'),
        ]);

        const roomsEl = $('roomsList');
        roomsEl.textContent = '';
        roomsRes.rooms.forEach((r) => {
          const copyBtn = document.createElement('button');
          copyBtn.className = 'nb-btn nb-btn-primary';
          copyBtn.textContent = 'کپی لینک دعوت';
          copyBtn.onclick = () => {
            const url = getDynamicMeetBaseUrl() + '/' + encodeURIComponent(r.slug);
            navigator.clipboard && navigator.clipboard.writeText(url);
            copyBtn.textContent = 'کپی شد';
            setTimeout(() => { copyBtn.textContent = 'کپی لینک دعوت'; }, 1600);
          };
          const openBtn = document.createElement('button');
          openBtn.className = 'nb-btn nb-btn-brand';
          openBtn.textContent = 'ورود به اتاق';
          openBtn.onclick = () => {
            window.location.href = buildSyncedMeetUrl(r.slug, r.title, currentUser && currentUser.fullName);
          };
          const delBtn = document.createElement('button');
          delBtn.className = 'nb-btn';
          delBtn.textContent = 'حذف';
          delBtn.onclick = async () => { await api('/api/rooms/' + r.id, { method: 'DELETE' }); loadPanelData(); };
          roomsEl.appendChild(createRow(r.title, '/' + r.slug + ' · میزبان: ' + r.ownerName + ' · لابی: ' + (r.lobbyEnabled ? 'فعال' : 'غیرفعال'), [copyBtn, openBtn, delBtn]));
        });

        const meetsEl = $('meetingsList');
        meetsEl.textContent = '';
        meetingsRes.meetings.forEach((m) => {
          const joinBtn = document.createElement('button');
          joinBtn.className = 'nb-btn nb-btn-brand';
          joinBtn.textContent = 'شروع جلسه';
          joinBtn.onclick = () => {
            window.location.href = buildSyncedMeetUrl(m.roomSlug, m.title, currentUser && currentUser.fullName);
          };
          const delBtn = document.createElement('button');
          delBtn.className = 'nb-btn';
          delBtn.textContent = 'حذف';
          delBtn.onclick = async () => { await api('/api/meetings/' + m.id, { method: 'DELETE' }); loadPanelData(); };
          meetsEl.appendChild(createRow(m.title, m.date + ' ساعت ' + m.time + ' · اتاق: /' + m.roomSlug, [joinBtn, delBtn]));
        });

        $('dbStatusBox').textContent =
          'آمار پنل: ' + dbRes.tables.users + ' کاربر · ' + dbRes.tables.rooms + ' اتاق · ' + dbRes.tables.meetings + ' جلسه زمان‌بندی‌شده';

        const logsEl = $('logsList');
        logsEl.textContent = '';
        logsRes.logs.forEach((l) => {
          logsEl.appendChild(createRow(l.action + ' — ' + l.actor, l.detail + ' · ' + l.created_at, []));
        });

        if (currentUser && currentUser.role === 'admin') {
          $('usersTabBtn').classList.remove('hidden');
          const usersRes = await api('/api/users');
          const usersEl = $('usersList');
          usersEl.textContent = '';
          usersRes.users.forEach((u) => {
            const toggleBtn = document.createElement('button');
            toggleBtn.className = 'nb-btn';
            toggleBtn.textContent = u.active ? 'غیرفعال‌سازی' : 'فعال‌سازی';
            toggleBtn.onclick = async () => {
              await api('/api/users/' + u.id, { method: 'PATCH', body: JSON.stringify({ active: !u.active }) });
              loadPanelData();
            };
            const row = createRow(u.fullName + ' (' + u.role + ')', u.email + ' · وضعیت: ' + (u.active ? 'فعال' : 'غیرفعال'), u.id === currentUser.id ? [] : [toggleBtn]);
            const avatarBox = document.createElement('div');
            avatarBox.style.width = '38px';
            avatarBox.style.height = '38px';
            avatarBox.style.border = '2px solid #111';
            avatarBox.style.borderRadius = '8px';
            avatarBox.style.overflow = 'hidden';
            avatarBox.style.flexShrink = '0';
            avatarBox.style.display = 'flex';
            avatarBox.style.alignItems = 'center';
            avatarBox.style.justifyContent = 'center';
            avatarBox.style.background = '#FFE600';
            avatarBox.style.fontWeight = '900';
            const uAvatar = getPortalAvatarUrl(u);
            if (uAvatar) {
              const uImg = document.createElement('img');
              uImg.src = uAvatar;
              uImg.alt = u.fullName;
              uImg.style.width = '100%';
              uImg.style.height = '100%';
              uImg.style.objectFit = 'cover';
              avatarBox.appendChild(uImg);
            } else {
              avatarBox.textContent = String(u.fullName || 'ک').slice(0, 1).toUpperCase();
            }
            const leftWrap = document.createElement('div');
            leftWrap.style.display = 'flex';
            leftWrap.style.alignItems = 'center';
            leftWrap.style.gap = '12px';
            leftWrap.appendChild(avatarBox);
            leftWrap.appendChild(row.firstChild);
            row.insertBefore(leftWrap, row.firstChild);
            usersEl.appendChild(row);
          });
        } else {
          $('usersTabBtn').classList.add('hidden');
        }
      }

      async function init() {
        try {
          const qs = new URLSearchParams(window.location.search);
          if (qs.get('blocked') === 'direct') {
            const notice = $('directBlockedNotice');
            if (notice) notice.classList.remove('hidden');
            if (window.history && window.history.replaceState) {
              qs.delete('blocked');
              const cleanQs = qs.toString();
              window.history.replaceState({}, '', window.location.pathname + (cleanQs ? '?' + cleanQs : '') + window.location.hash);
            }
          }
        } catch {}
        try {
          bootstrap = await api('/api/bootstrap');
          $('brandTitle').textContent = bootstrap.appName;
          $('footerBrand').textContent = bootstrap.appName;
          $('heroSub').textContent = bootstrap.welcomeSubtitle;
        } catch {}
        refreshHeroPreview();
        try {
          const me = await api('/api/auth/me');
          if (me && me.user) {
            applySignedInUser(me.user);
            await loadPanelData();
          }
        } catch {}
      }

      if ($('dismissBlockedNoticeBtn')) {
        $('dismissBlockedNoticeBtn').onclick = () => $('directBlockedNotice').classList.add('hidden');
      }

      $('brandTitle').onclick = () => showView('landing');
      $('navHome').onclick = () => showView('landing');
      $('navPanel').onclick = () => {
        if (currentUser) { showView('panel'); loadPanelData(); } else { setAuthMode('login'); showView('auth'); }
      };
      $('authActionBtn').onclick = () => {
        if (currentUser) { showView('panel'); loadPanelData(); } else { setAuthMode('login'); showView('auth'); }
      };
      $('heroOpenPanelBtn').onclick = () => {
        if (currentUser) { showView('panel'); loadPanelData(); } else { setAuthMode('register'); showView('auth'); }
      };
      $('heroLoginBtn').onclick = () => {
        if (currentUser) { showView('panel'); loadPanelData(); } else { setAuthMode('login'); showView('auth'); }
      };
      $('finalSignupBtn').onclick = () => {
        if (currentUser) { showView('panel'); loadPanelData(); } else { setAuthMode('register'); showView('auth'); }
      };
      $('finalStartBtn').onclick = () => { $('heroLauncher').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      $('footerStartBtn').onclick = () => { $('heroLauncher').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      $('footerPanelBtn').onclick = () => {
        if (currentUser) { showView('panel'); loadPanelData(); } else { setAuthMode('login'); showView('auth'); }
      };

      $('tabLoginBtn').onclick = () => setAuthMode('login');
      $('tabRegisterBtn').onclick = () => setAuthMode('register');

      $('quickDisplayName').oninput = refreshHeroPreview;
      $('quickTitleInput').oninput = refreshHeroPreview;
      $('quickRoomInput').oninput = refreshHeroPreview;

      $('heroRandomBtn').onclick = () => {
        $('quickRoomInput').value = 'meet-' + Math.random().toString(36).slice(2, 7);
        refreshHeroPreview();
      };

      async function registerQuickRoomOnServer(slug, title, displayName) {
        try {
          await api('/api/rooms/quick', {
            method: 'POST',
            body: JSON.stringify({ slug, title, displayName }),
          });
        } catch {}
      }

      $('copyQuickLinkBtn').onclick = async () => {
        const slug = sanitizeClientSlug($('quickRoomInput').value);
        const title = ($('quickTitleInput').value || slug).trim();
        const displayName = ($('quickDisplayName').value || (currentUser && currentUser.fullName) || 'میزبان جلسه').trim();
        await registerQuickRoomOnServer(slug, title, displayName);
        const url = getDynamicMeetBaseUrl() + '/' + slug;
        navigator.clipboard && navigator.clipboard.writeText(url);
        $('copyQuickLinkBtn').textContent = 'کپی شد';
        setTimeout(() => { $('copyQuickLinkBtn').textContent = 'کپی لینک دعوت'; }, 1600);
      };

      $('quickJoinBtn').onclick = async () => {
        const slug = sanitizeClientSlug($('quickRoomInput').value);
        const title = ($('quickTitleInput').value || slug).trim();
        const displayName = ($('quickDisplayName').value || (currentUser && currentUser.fullName) || 'میزبان جلسه').trim();
        const btn = $('quickJoinBtn');
        const prevText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'در حال آماده‌سازی اتاق...';
        await registerQuickRoomOnServer(slug, title, displayName);
        btn.disabled = false;
        btn.textContent = prevText;
        window.location.href = buildSyncedMeetUrl(slug, title, displayName);
      };

      $('authForm').onsubmit = async (e) => {
        e.preventDefault();
        $('authError').textContent = '';
        try {
          const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
          const payload = {
            email: $('authEmail').value,
            password: $('authPassword').value,
            fullName: $('authFullName').value,
          };
          const res = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
          authToken = res.token;
          applySignedInUser(res.user);
          showView('panel');
          await loadPanelData();
        } catch (err) {
          $('authError').textContent = err.message;
        }
      };

      $('panelAvatarBtn').onclick = () => $('avatarFileInput').click();
      $('uploadAvatarBtn').onclick = () => $('avatarFileInput').click();
      $('avatarFileInput').onchange = async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        const msg = $('avatarStatusMsg');
        msg.style.color = '#111';
        msg.textContent = 'در حال پردازش و ذخیره عکس...';
        try {
          const imageDataUrl = await cropAvatarFileToDataUrl(file);
          const res = await api('/api/profile/avatar', {
            method: 'POST',
            body: JSON.stringify({ imageDataUrl }),
          });
          if (res && res.user) {
            applySignedInUser(res.user);
            msg.style.color = '#065F46';
            msg.textContent = 'عکس پروفایل ذخیره شد و در میت نمایش داده می‌شود.';
            loadPanelData();
          }
        } catch (err) {
          msg.style.color = '#B91C1C';
          msg.textContent = err.message || 'خطا در ذخیره عکس پروفایل.';
        }
      };

      $('removeAvatarBtn').onclick = async () => {
        const msg = $('avatarStatusMsg');
        msg.style.color = '#111';
        msg.textContent = 'در حال حذف عکس...';
        try {
          const res = await api('/api/profile/avatar', { method: 'DELETE' });
          if (res && res.user) {
            applySignedInUser(res.user);
            msg.style.color = '#065F46';
            msg.textContent = 'عکس پروفایل حذف شد.';
            loadPanelData();
          }
        } catch (err) {
          msg.style.color = '#B91C1C';
          msg.textContent = err.message || 'خطا در حذف عکس.';
        }
      };

      $('logoutBtn').onclick = async () => {
        try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
        authToken = null;
        currentUser = null;
        $('avatarStatusMsg').textContent = '';
        renderUserAvatarUI();
        showView('landing');
      };

      $('createRoomForm').onsubmit = async (e) => {
        e.preventDefault();
        await api('/api/rooms', {
          method: 'POST',
          body: JSON.stringify({ title: $('roomTitleInput').value, slug: $('roomSlugInput').value }),
        });
        $('roomTitleInput').value = '';
        $('roomSlugInput').value = '';
        await loadPanelData();
      };

      $('createMeetingForm').onsubmit = async (e) => {
        e.preventDefault();
        await api('/api/meetings', {
          method: 'POST',
          body: JSON.stringify({
            title: $('meetTitleInput').value,
            date: $('meetDateInput').value,
            time: $('meetTimeInput').value,
          }),
        });
        $('meetTitleInput').value = '';
        await loadPanelData();
      };

      document.querySelectorAll('[data-panel-tab]').forEach((btn) => {
        btn.onclick = () => {
          const tab = btn.getAttribute('data-panel-tab');
          document.querySelectorAll('[data-panel-tab]').forEach((b) => {
            b.className = b === btn ? 'nb-btn nb-btn-dark' : 'nb-btn';
          });
          $('tabRooms').classList.toggle('hidden', tab !== 'rooms');
          $('tabMeetings').classList.toggle('hidden', tab !== 'meetings');
          $('tabUsers').classList.toggle('hidden', tab !== 'users');
          $('tabLogs').classList.toggle('hidden', tab !== 'logs');
        };
      });

      init();
    })();
  </script>
</body>
</html>
`;
}

export function generateInitDbSh(config: StarMeetConfig): string {
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  return `#!/usr/bin/env bash
# ==============================================================================
# StarMeet Local SQLite Database Initializer & Backup Helper
# Repository: https://github.com/${repoFull}
# Automatically called by install.sh, update.sh, and "starmeet db"
# ==============================================================================
set -euo pipefail

INSTALL_DIR="\${STARMEET_DIR:-/opt/starmeet}"
DATA_DIR="\${INSTALL_DIR}/data"
DB_FILE="\${DATA_DIR}/starmeet.db"
ACTION="\${1:-init}"

info() { printf "\\033[0;34m[db]\\033[0m %s\\n" "$1"; }
ok()   { printf "\\033[0;32m[OK]\\033[0m %s\\n" "$1"; }

case "\${ACTION}" in
  init|migrate)
    mkdir -p "\${DATA_DIR}" "\${DATA_DIR}/avatars"
    chmod 775 "\${DATA_DIR}"
    chmod 755 "\${DATA_DIR}/avatars"
    # Node user inside node:22-alpine uses uid/gid 1000
    chown -R 1000:1000 "\${DATA_DIR}" 2>/dev/null || true
    if [[ -f "\${DB_FILE}" ]]; then
      info "Existing local SQLite database preserved at \${DB_FILE}."
    else
      info "Prepared local SQLite data directory at \${DATA_DIR} (auto-initialized on portal boot)."
    fi
    ok "Local SQLite & user avatar storage ready."
    ;;
  status)
    if [[ -f "\${DB_FILE}" ]]; then
      size="$(du -h "\${DB_FILE}" | awk '{print $1}')"
      ok "Local SQLite DB active: \${DB_FILE} (\${size})"
    else
      info "SQLite DB file will be created at \${DB_FILE} on first portal start."
    fi
    ;;
  backup)
    mkdir -p "\${INSTALL_DIR}/backups"
    stamp="$(date +%Y%m%d-%H%M%S)"
    if [[ -f "\${DB_FILE}" ]]; then
      cp "\${DB_FILE}" "\${INSTALL_DIR}/backups/starmeet-db-\${stamp}.sqlite"
      ok "SQLite backup saved: \${INSTALL_DIR}/backups/starmeet-db-\${stamp}.sqlite"
    else
      info "No SQLite database file found yet at \${DB_FILE}."
    fi
    ;;
  *)
    printf "Usage: bash scripts/init-db.sh <init|status|backup>\\n"
    exit 1
    ;;
esac
`;
}

export function generatePortalRepoFiles(config: StarMeetConfig): RepoFile[] {
  return [
    {
      path: 'portal/Dockerfile',
      language: 'text',
      description: 'ایمیج سبک Node 22 بدون وابستگی خارجی برای اجرای پورتال Neo-Brutalism و دیتابیس محلی SQLite',
      content: generatePortalDockerfile(),
    },
    {
      path: 'portal/server.js',
      language: 'javascript',
      description: 'بک‌اند محلی ثبت‌نام، ورود (HttpOnly Cookie + Scrypt)، مدیریت اتاق‌ها و زمان‌بندی با SQLite',
      content: generatePortalServerJs(config),
    },
    {
      path: 'portal/public/index.html',
      language: 'text',
      description: 'صفحه اصلی کاربرپسند Neo-Brutalism، فرم ورود/ثبت‌نام و پنل جلسات همگام با Jitsi Meet',
      content: generatePortalIndexHtml(config),
    },
    {
      path: 'scripts/init-db.sh',
      language: 'bash',
      executable: true,
      description: 'اسکریپت راه‌اندازی، مهاجرت و بکاپ دیتابیس محلی SQLite (اجرای خودکار در install.sh و update.sh)',
      content: generateInitDbSh(config),
    },
  ];
}
