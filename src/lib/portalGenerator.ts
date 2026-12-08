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

RUN printf '{"type":"module"}\n' > /app/package.json && mkdir -p /data && chown -R node:node /app /data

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
  const subtitle = sanitizeSingleQuote(config.welcomeSubtitle.trim() || 'پلتفرم امن و اختصاصی جلسات ویدیویی');
  const meetUrl = sanitizeSingleQuote(getMeetUrl(config));

  return `// ==============================================================================
// StarMeet Local Portal Server (Node.js 22 Built-in SQLite + Scrypt Auth)
// Repository: https://github.com/${config.repoOwner}/${config.repoName}
// Zero external packages — 100% local SQLite database at STARMEET_DB_PATH
// ==============================================================================
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const PORT = Number(process.env.PORTAL_PORT || ${config.portalPort || 3080});
const DB_PATH = path.resolve(process.env.STARMEET_DB_PATH || '/data/starmeet.db');
const DEFAULT_APP_NAME = process.env.STARMEET_APP_NAME || '${appName}';
const DEFAULT_SUBTITLE = process.env.STARMEET_SUBTITLE || '${subtitle}';
const DEFAULT_PRIMARY = process.env.STARMEET_PRIMARY_COLOR || '${palette.base}';
const DEFAULT_MEET_URL = (process.env.PUBLIC_URL || '${meetUrl}').replace(/\\/+$/, '');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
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
    .replace(/[^a-z0-9\\u0600-\\u06ff\\s-_]/g, '')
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
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    active: Boolean(row.active),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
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

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512 * 1024) {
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
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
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
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expires.toISOString(),
    now.toISOString()
  );
  return token;
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;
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
        allowSignup: settings.allow_signup !== '0',
        needsFirstAdmin: Number(userCount) === 0,
        stats: { users: Number(userCount), rooms: Number(roomCount) },
      });
    }

    // Auth: Register (First user atomically claims Admin role)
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
        addLog(fullName, total === 0 ? 'ثبت‌نام اولین مدیر سیستم' : 'ثبت‌نام کاربر جدید', email + ' (' + role + ')', 'auth');
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }

      const token = createSession(createdUser.id);
      return sendJson(res, 201, { token, user: toPublicUser(createdUser) });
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
      return sendJson(res, 200, { token, user: toPublicUser(refreshed) });
    }

    // Auth: Logout & Me
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const ctx = getAuthContext(req);
      if (ctx) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(ctx.token);
      }
      return sendJson(res, 200, { ok: true });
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

    res.writeHead(200, { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(safeFile).pipe(res);
  } catch (error) {
    sendJson(res, 500, { error: 'خطای داخلی سرور محلی.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(\`[StarMeet Portal] Neo-Brutalism Portal + Local SQLite running on http://0.0.0.0:\${PORT} (DB: \${DB_PATH})\`);
});
`;
}

export function generatePortalIndexHtml(config: StarMeetConfig): string {
  const palette = deriveBrandPalette(config.primaryColor);
  const safeName = escapeHtml(config.appName.trim() || 'StarMeet');
  const safeSub = escapeHtml(config.welcomeSubtitle.trim() || 'پلتفرم امن و اختصاصی جلسات ویدیویی با کیفیت بالا');

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName} — پلتفرم جلسات ویدیویی و پنل کاربری</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Vazirmatn:wght@400;600;700;800&display=swap" rel="stylesheet" />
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
    .wrap { max-width: 1200px; margin: 0 auto; padding: 0 20px; }
    .nb-card { background: #fff; border: 2px solid var(--ink); border-radius: 10px; box-shadow: 4px 4px 0 var(--ink); }
    .nb-btn {
      font-family: inherit; font-weight: 700; font-size: 13px; padding: 10px 18px;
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
      width: 100%; font-family: inherit; font-size: 14px; padding: 11px 14px;
      border: 2px solid var(--ink); border-radius: 8px; background: #fff; color: var(--ink); outline: none;
    }
    .nb-input:focus { box-shadow: 3px 3px 0 var(--ink); }
    header {
      position: sticky; top: 0; z-index: 30; background: #fff; border-bottom: 2px solid var(--ink);
    }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; height: 68px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; white-space: nowrap; }
    nav { display: flex; gap: 20px; }
    nav button { background: none; border: 0; font-family: inherit; font-size: 14px; font-weight: 700; cursor: pointer; padding: 6px 2px; border-bottom: 2px solid transparent; }
    nav button.active { border-bottom-color: var(--ink); }
    .grid-2 { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 24px; align-items: stretch; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 16px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 18px; }
    .hidden { display: none !important; }
    .mono { font-family: 'JetBrains Mono', monospace; direction: ltr; display: inline-block; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .list-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px; border: 2px solid var(--ink); border-radius: 8px; background: #fff; margin-bottom: 10px; }
    @media (max-width: 900px) { .grid-2, .grid-4, .grid-3 { grid-template-columns: 1fr; } nav { display: none; } }
  </style>
</head>
<body>
  <header>
    <div class="wrap topbar">
      <div class="brand" id="brandTitle">${safeName}</div>
      <nav>
        <button id="navHome" class="active" type="button">صفحه اصلی</button>
        <button id="navPanel" type="button">پنل مدیریت و اتاق‌ها</button>
      </nav>
      <button id="authActionBtn" class="nb-btn nb-btn-primary" type="button">ورود / ثبت‌نام</button>
    </div>
  </header>

  <main class="wrap" style="padding-top: 32px; padding-bottom: 56px;">
    <!-- LANDING VIEW -->
    <section id="landingView">
      <div class="grid-2">
        <div class="nb-card" style="padding: 32px; display: flex; flex-direction: column; justify-content: space-between; gap: 22px;">
          <div>
            <h1 id="heroTitle" style="font-size: clamp(2rem, 3.8vw, 3.2rem); line-height: 1.2; margin: 0 0 14px; font-weight: 800;">
              جلسات ویدیویی اختصاصی، سریع و ۱۰۰٪ محلی
            </h1>
            <p id="heroSub" style="font-size: 15px; line-height: 1.8; margin: 0; color: #333;">${safeSub}</p>
          </div>
          <div style="background: #FAF7F0; border: 2px solid #111; border-radius: 8px; padding: 16px;">
            <label for="quickRoomInput" style="display: block; font-size: 13px; font-weight: 700; margin-bottom: 8px;">ساخت یا ورود فوری به اتاق جلسه</label>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <input id="quickRoomInput" class="nb-input" style="flex: 1; min-width: 200px;" placeholder="نام اتاق (مثلاً team-sync)" value="team-sync" />
              <button id="quickJoinBtn" class="nb-btn nb-btn-brand" type="button">شروع جلسه</button>
            </div>
          </div>
          <div style="display: flex; gap: 12px; flex-wrap: wrap;">
            <button id="heroOpenPanelBtn" class="nb-btn nb-btn-primary" type="button">ساخت حساب و ورود به پنل</button>
            <button id="heroRandomBtn" class="nb-btn" type="button">تولید نام اتاق تصادفی</button>
          </div>
        </div>

        <div class="nb-card" style="padding: 28px; background: var(--mint); display: flex; flex-direction: column; justify-content: space-between; gap: 18px;">
          <div>
            <div style="font-size: 13px; font-weight: 700; margin-bottom: 8px;">وضعیت سرور محلی و دیتابیس</div>
            <h2 style="margin: 0; font-size: 24px; font-weight: 800;">همه‌چیز روی سرور خودتان با SQLite</h2>
            <p style="font-size: 14px; line-height: 1.75; margin: 10px 0 0;">
              مدیریت کامل حساب‌های کاربری، اتاق‌های دائمی، زمان‌بندی جلسات و گزارش فعالیت‌ها بدون وابستگی به هیچ سرویس ابری خارجی.
            </p>
          </div>
          <div class="nb-card" style="padding: 16px; background: #fff;">
            <div style="font-size: 12px; color: #444; margin-bottom: 6px;">آدرس سرور Jitsi Meet</div>
            <div id="meetUrlLabel" class="mono" style="font-size: 13px; font-weight: 700;">-</div>
          </div>
          <div style="font-size: 13px; font-weight: 700;" id="bootstrapSummary">دیتابیس محلی SQLite آماده است</div>
        </div>
      </div>

      <div class="grid-4" style="margin-top: 22px;">
        <div class="nb-card" style="padding: 18px;"><div style="font-size: 12px; color: #555;">موتور دیتابیس</div><div style="font-size: 18px; font-weight: 800; margin-top: 4px;">SQLite محلی</div></div>
        <div class="nb-card" style="padding: 18px;"><div style="font-size: 12px; color: #555;">امنیت رمزها</div><div style="font-size: 18px; font-weight: 800; margin-top: 4px;">Scrypt + Salt</div></div>
        <div class="nb-card" style="padding: 18px;"><div style="font-size: 12px; color: #555;">اتاق انتظار</div><div style="font-size: 18px; font-weight: 800; margin-top: 4px;">Lobby اختصاصی</div></div>
        <div class="nb-card" style="padding: 18px;"><div style="font-size: 12px; color: #555;">استقرار</div><div style="font-size: 18px; font-weight: 800; margin-top: 4px;">۱۰۰٪ خودمیزبان</div></div>
      </div>
    </section>

    <!-- AUTH VIEW -->
    <section id="authView" class="hidden" style="max-width: 480px; margin: 20px auto;">
      <div class="nb-card" style="padding: 28px;">
        <div style="display: flex; gap: 8px; margin-bottom: 20px;">
          <button id="tabLoginBtn" class="nb-btn nb-btn-dark" style="flex: 1;" type="button">ورود به حساب</button>
          <button id="tabRegisterBtn" class="nb-btn" style="flex: 1;" type="button">ثبت‌نام جدید</button>
        </div>
        <div id="firstAdminNotice" class="hidden" style="padding: 12px; background: var(--yellow); border: 2px solid #111; border-radius: 8px; font-size: 13px; font-weight: 700; margin-bottom: 16px;">
          اولین حساب ثبت‌نام‌شده به صورت خودکار مدیر کل (Admin) سرور می‌شود.
        </div>
        <form id="authForm" style="display: flex; flex-direction: column; gap: 14px;">
          <div id="fullNameWrap" class="hidden">
            <label for="authFullName" style="display: block; font-size: 13px; font-weight: 700; margin-bottom: 6px;">نام و نام خانوادگی</label>
            <input id="authFullName" class="nb-input" placeholder="مثلاً علی رضایی" />
          </div>
          <div>
            <label for="authEmail" style="display: block; font-size: 13px; font-weight: 700; margin-bottom: 6px;">ایمیل</label>
            <input id="authEmail" type="email" class="nb-input" placeholder="name@example.com" required />
          </div>
          <div>
            <label for="authPassword" style="display: block; font-size: 13px; font-weight: 700; margin-bottom: 6px;">رمز عبور</label>
            <input id="authPassword" type="password" class="nb-input" placeholder="حداقل ۶ کاراکتر" required />
          </div>
          <div id="authError" style="color: #B91C1C; font-size: 13px; font-weight: 700;"></div>
          <button id="authSubmitBtn" class="nb-btn nb-btn-primary" type="submit">ورود به پنل</button>
        </form>
      </div>
    </section>

    <!-- FULL PANEL VIEW -->
    <section id="panelView" class="hidden">
      <div class="nb-card" style="padding: 20px; margin-bottom: 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; background: var(--yellow);">
        <div>
          <div style="font-size: 12px; font-weight: 700;">پنل کامل مدیریت و جلسات</div>
          <div id="panelUserGreeting" style="font-size: 20px; font-weight: 800;">خوش آمدید</div>
        </div>
        <div style="display: flex; gap: 8px;">
          <button id="logoutBtn" class="nb-btn nb-btn-dark" type="button">خروج از حساب</button>
        </div>
      </div>

      <div class="tabs">
        <button class="nb-btn nb-btn-dark" data-panel-tab="rooms" type="button">اتاق‌ها و لینک دعوت</button>
        <button class="nb-btn" data-panel-tab="meetings" type="button">زمان‌بندی جلسات</button>
        <button class="nb-btn" data-panel-tab="users" id="usersTabBtn" type="button">کاربران و نقش‌ها</button>
        <button class="nb-btn" data-panel-tab="logs" type="button">گزارش فعالیت و دیتابیس</button>
      </div>

      <!-- ROOMS TAB -->
      <div id="tabRooms">
        <div class="nb-card" style="padding: 20px; margin-bottom: 18px;">
          <h3 style="margin: 0 0 12px;">ساخت اتاق جدید</h3>
          <form id="createRoomForm" style="display: grid; grid-template-columns: 1fr 1fr auto; gap: 10px;">
            <input id="roomTitleInput" class="nb-input" placeholder="عنوان اتاق (مثلاً جلسه فروش)" required />
            <input id="roomSlugInput" class="nb-input" placeholder="شناسه انگلیسی (اختیاری)" />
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

      <!-- LOGS & DB TAB -->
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
      let bootstrap = { appName: '${sanitizeSingleQuote(config.appName.trim() || 'StarMeet')}', meetUrl: '${sanitizeSingleQuote(getMeetUrl(config))}' };

      const $ = (id) => document.getElementById(id);

      async function api(path, opts = {}) {
        const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
        if (authToken) headers.Authorization = 'Bearer ' + authToken;
        const res = await fetch(path, Object.assign({}, opts, { headers }));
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
        $('authSubmitBtn').textContent = mode === 'register' ? 'ثبت‌نام و ورود به پنل' : 'ورود به پنل';
        $('authError').textContent = '';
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
          const openBtn = document.createElement('button');
          openBtn.className = 'nb-btn nb-btn-brand';
          openBtn.textContent = 'ورود به اتاق';
          openBtn.onclick = () => { window.location.href = bootstrap.meetUrl.replace(/\\/+$/, '') + '/' + encodeURIComponent(r.slug); };
          const delBtn = document.createElement('button');
          delBtn.className = 'nb-btn';
          delBtn.textContent = 'حذف';
          delBtn.onclick = async () => { await api('/api/rooms/' + r.id, { method: 'DELETE' }); loadPanelData(); };
          roomsEl.appendChild(createRow(r.title, '/' + r.slug + ' · سازنده: ' + r.ownerName + ' · لابی: ' + (r.lobbyEnabled ? 'فعال' : 'غیرفعال'), [openBtn, delBtn]));
        });

        const meetsEl = $('meetingsList');
        meetsEl.textContent = '';
        meetingsRes.meetings.forEach((m) => {
          const delBtn = document.createElement('button');
          delBtn.className = 'nb-btn';
          delBtn.textContent = 'حذف';
          delBtn.onclick = async () => { await api('/api/meetings/' + m.id, { method: 'DELETE' }); loadPanelData(); };
          meetsEl.appendChild(createRow(m.title, m.date + ' ساعت ' + m.time + ' · اتاق: /' + m.roomSlug, [delBtn]));
        });

        $('dbStatusBox').textContent =
          'دیتابیس محلی: ' + dbRes.engine + ' (' + dbRes.dbPath + ') · کاربران: ' + dbRes.tables.users + ' · اتاق‌ها: ' + dbRes.tables.rooms + ' · جلسات: ' + dbRes.tables.meetings;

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
            usersEl.appendChild(createRow(u.fullName + ' (' + u.role + ')', u.email + ' · وضعیت: ' + (u.active ? 'فعال' : 'غیرفعال'), u.id === currentUser.id ? [] : [toggleBtn]));
          });
        } else {
          $('usersTabBtn').classList.add('hidden');
        }
      }

      async function init() {
        try {
          bootstrap = await api('/api/bootstrap');
          $('brandTitle').textContent = bootstrap.appName;
          $('heroSub').textContent = bootstrap.welcomeSubtitle;
          $('meetUrlLabel').textContent = bootstrap.meetUrl;
          $('bootstrapSummary').textContent = 'کاربران ثبت‌شده: ' + bootstrap.stats.users + ' · اتاق‌های فعال: ' + bootstrap.stats.rooms + ' · دیتابیس محلی SQLite';
          if (bootstrap.needsFirstAdmin) {
            $('firstAdminNotice').classList.remove('hidden');
            setAuthMode('register');
          }
        } catch (e) {
          $('bootstrapSummary').textContent = 'آماده اتصال به سرور محلی';
        }
      }

      $('navHome').onclick = () => showView('landing');
      $('navPanel').onclick = () => showView(currentUser ? 'panel' : 'auth');
      $('authActionBtn').onclick = () => showView(currentUser ? 'panel' : 'auth');
      $('heroOpenPanelBtn').onclick = () => showView(currentUser ? 'panel' : 'auth');
      $('tabLoginBtn').onclick = () => setAuthMode('login');
      $('tabRegisterBtn').onclick = () => setAuthMode('register');
      $('heroRandomBtn').onclick = () => { $('quickRoomInput').value = 'meet-' + Math.random().toString(36).slice(2, 7); };
      $('quickJoinBtn').onclick = () => {
        const slug = ($('quickRoomInput').value || 'team-sync').trim().replace(/\\s+/g, '-');
        window.location.href = bootstrap.meetUrl.replace(/\\/+$/, '') + '/' + encodeURIComponent(slug);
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
          currentUser = res.user;
          $('authActionBtn').textContent = currentUser.fullName;
          $('panelUserGreeting').textContent = 'خوش آمدید، ' + currentUser.fullName + ' (' + currentUser.role + ')';
          showView('panel');
          await loadPanelData();
        } catch (err) {
          $('authError').textContent = err.message;
        }
      };

      $('logoutBtn').onclick = async () => {
        try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
        authToken = null;
        currentUser = null;
        $('authActionBtn').textContent = 'ورود / ثبت‌نام';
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
    mkdir -p "\${DATA_DIR}"
    chmod 775 "\${DATA_DIR}"
    # Node user inside node:22-alpine uses uid/gid 1000
    chown -R 1000:1000 "\${DATA_DIR}" 2>/dev/null || true
    if [[ -f "\${DB_FILE}" ]]; then
      info "Existing local SQLite database preserved at \${DB_FILE}."
    else
      info "Prepared local SQLite data directory at \${DATA_DIR} (auto-initialized on portal boot)."
    fi
    ok "Local SQLite storage ready."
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
      description: 'بک‌اند محلی ثبت‌نام، ورود، مدیریت اتاق‌ها، زمان‌بندی و کاربران با دیتابیس SQLite و هش Scrypt',
      content: generatePortalServerJs(config),
    },
    {
      path: 'portal/public/index.html',
      language: 'text',
      description: 'صفحه اصلی Neo-Brutalism، فرم ثبت‌نام/ورود و پنل مدیریت کامل متصل به دیتابیس محلی SQLite',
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
