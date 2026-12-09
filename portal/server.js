// ==============================================================================
// StarMeet Local Portal Server (Node.js 22 Built-in SQLite + Scrypt + HttpOnly Cookie Auth)
// Repository: https://github.com/arimakomi/starmeet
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

const PORT = Number(process.env.PORTAL_PORT || 3080);
const HTTP_PORT = Number(process.env.HTTP_PORT || 8080);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443);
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
  const cleaned = '/' + s.replace(/^\/+|\/+$/g, '');
  return cleaned === '/' ? '/' : cleaned;
}
const PORTAL_PROXY_PATH = normalizeProxyPath(process.env.PORTAL_PROXY_PATH, '/');
const HTTPS_PROXY_PATH = normalizeProxyPath(process.env.HTTPS_PROXY_PATH, '/meet');
const HTTP_PROXY_PATH = normalizeProxyPath(process.env.HTTP_PROXY_PATH, '/http');
const JVB_PROXY_PATH = normalizeProxyPath(process.env.JVB_PROXY_PATH, '/colibri-ws');
const DB_PATH = path.resolve(process.env.STARMEET_DB_PATH || '/data/starmeet.db');
const AVATARS_DIR = path.resolve(path.dirname(DB_PATH), 'avatars');
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const DEFAULT_APP_NAME = process.env.STARMEET_APP_NAME || 'StarMeet';
const DEFAULT_SUBTITLE = process.env.STARMEET_SUBTITLE || 'پلتفرم امن و اختصاصی جلسات ویدیویی با کیفیت بالا';
const DEFAULT_PRIMARY = process.env.STARMEET_PRIMARY_COLOR || '#2563EB';
const DEFAULT_MEET_URL = (process.env.PUBLIC_URL || 'https://meet.example.com:8443').replace(/\/+$/, '');
const SESSION_COOKIE_NAME = 'starmeet_sid';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(AVATARS_DIR, { recursive: true });
try { fs.chmodSync(AVATARS_DIR, 0o755); } catch {}
const db = new DatabaseSync(DB_PATH);

db.exec(`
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
`);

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
    .replace(/[^a-z0-9\s-_]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || 'room-' + crypto.randomBytes(3).toString('hex');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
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
  const match = raw.trim().match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return { error: 'فقط فرمت‌های تصویری PNG، JPG و WebP مجاز هستند.' };
  }
  const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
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
  if (!filename || !/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(String(filename))) return;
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
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ? AND u.active = 1`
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
          const slugMatch = subPath.match(/^\/([a-zA-Z0-9_-]{1,80})\/?$/);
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
          `INSERT INTO users (id, full_name, email, role, active, password_salt, password_hash, created_at, last_login_at)
           VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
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
      const avatarMatch = pathname.match(/^\/api\/avatars\/([a-zA-Z0-9_-]+\.(?:png|jpg|webp))$/);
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
          `INSERT OR IGNORE INTO rooms (id, slug, title, owner_id, owner_name, lobby_enabled, has_passcode, passcode_hint, max_participants, is_permanent, sessions_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, '', 50, 0, 1, ?)`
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
          `INSERT INTO rooms (id, slug, title, owner_id, owner_name, lobby_enabled, has_passcode, passcode_hint, max_participants, is_permanent, sessions_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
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

      const roomMatch = pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)$/);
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
          `INSERT INTO meetings (id, title, room_slug, meeting_date, meeting_time, duration_minutes, host_name, owner_id, notes, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`
        ).run(id, title, slug, date, time, dur, currentUser.full_name, currentUser.id, String(body.notes || '').slice(0, 400), new Date().toISOString());
        addLog(currentUser.full_name, 'زمان‌بندی جلسه جدید', title + ' (' + date + ' ' + time + ')', 'meeting');
        const created = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
        return sendJson(res, 201, { meeting: toPublicMeeting(created) });
      }

      const meetMatch = pathname.match(/^\/api\/meetings\/([a-zA-Z0-9_-]+)$/);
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
            `INSERT INTO users (id, full_name, email, role, active, password_salt, password_hash, created_at)
             VALUES (?, ?, ?, ?, 1, ?, ?, ?)`
          ).run(id, fullName, email, role, salt, hash, new Date().toISOString());
          addLog(currentUser.full_name, 'افزودن کاربر توسط مدیر', email + ' (' + role + ')', 'user');
          return sendJson(res, 201, { user: toPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
        }
        const userMatch = pathname.match(/^\/api\/users\/([a-zA-Z0-9_-]+)$/);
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
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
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
      }).replace(/</g, '\u003c');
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
        let reqHead = (req.method || 'GET') + ' ' + jitsiTarget + ' HTTP/1.1\r\n';
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          reqHead += req.rawHeaders[i] + ': ' + req.rawHeaders[i + 1] + '\r\n';
        }
        reqHead += '\r\n';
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
  console.log(`[StarMeet Portal] Neo-Brutalism Portal + Local SQLite running on http://0.0.0.0:${PORT} (PortalPath: ${PORTAL_PROXY_PATH}, MeetPath: ${HTTPS_PROXY_PATH}, JitsiBridge: ${JITSI_WEB_HOST}:${JITSI_WEB_PORT}, DB: ${DB_PATH})`);
});
