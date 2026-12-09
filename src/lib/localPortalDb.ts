import type {
  LocalPortalDbState,
  MeetingStatus,
  PortalActivityLog,
  PortalMeeting,
  PortalRoom,
  PortalUser,
  PortalUserRole,
} from './types';

export const PORTAL_DB_STORAGE_KEY = 'starmeet_local_sqlite_mirror_v1';

export interface PublicPortalUser {
  id: string;
  fullName: string;
  email: string;
  role: PortalUserRole;
  active: boolean;
  avatarDataUrl: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export function isSafeAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 600_000) return false;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
}

export function toPublicUser(user: PortalUser): PublicPortalUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    active: user.active,
    avatarDataUrl: isSafeAvatarDataUrl(user.avatarDataUrl) ? user.avatarDataUrl : null,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(6)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      : Math.random().toString(16).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return Array.from(crypto.getRandomValues(new Uint8Array(12)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

/**
 * Deterministic salted password digest using Web Crypto SHA-256 (with pure JS fallback for non-secure test contexts).
 * Never stores plaintext passwords in local storage.
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `starmeet::v1::${salt}::${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const encoded = new TextEncoder().encode(input);
    // Iterated digest to slow offline brute-force
    let buf: ArrayBuffer = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
    for (let i = 0; i < 1200; i += 1) {
      buf = await crypto.subtle.digest('SHA-256', buf);
    }
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback for environments without SubtleCrypto
  let h1 = 0xdeadbeef ^ salt.length;
  let h2 = 0x41c6ce57 ^ password.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function sanitizeRoomSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || `room-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateRandomRoomSlug(): string {
  const prefixes = ['design', 'team', 'standup', 'sync', 'product', 'sprint', 'studio'];
  const pick = prefixes[Math.floor(Math.random() * prefixes.length)];
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${pick}-${suffix}`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function createInitialLocalPortalDb(): LocalPortalDbState {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  return {
    schemaVersion: 1,
    engine: 'SQLite (Local)',
    dbPath: '/opt/starmeet/data/starmeet.db',
    users: [],
    rooms: [
      {
        id: 'room_design_sync',
        slug: 'weekly-design-sync',
        title: 'جلسه هفتگی طراحی محصول',
        ownerId: 'system',
        ownerName: 'تیم محصول',
        lobbyEnabled: true,
        hasPasscode: false,
        passcodeHint: '',
        maxParticipants: 30,
        isPermanent: true,
        sessionsCount: 14,
        createdAt: now,
      },
      {
        id: 'room_dev_standup',
        slug: 'engineering-standup',
        title: 'استندآپ روزانه تیم فنی',
        ownerId: 'system',
        ownerName: 'تیم فنی',
        lobbyEnabled: true,
        hasPasscode: true,
        passcodeHint: 'کد داخلی تیم',
        maxParticipants: 20,
        isPermanent: true,
        sessionsCount: 42,
        createdAt: now,
      },
    ],
    meetings: [
      {
        id: 'meet_demo_1',
        title: 'بررسی نسخه جدید و نقشه راه فصل',
        roomSlug: 'weekly-design-sync',
        date: today,
        time: '16:30',
        durationMinutes: 45,
        hostName: 'مدیر سیستم',
        ownerId: 'system',
        notes: 'بررسی خروجی‌های طراحی، وضعیت سرور و زمان‌بندی انتشار',
        status: 'scheduled',
        createdAt: now,
      },
      {
        id: 'meet_demo_2',
        title: 'جلسه هماهنگی زیرساخت و استقرار',
        roomSlug: 'engineering-standup',
        date: today,
        time: '19:00',
        durationMinutes: 30,
        hostName: 'تیم فنی',
        ownerId: 'system',
        notes: 'تست پورت‌های JVB و بررسی بکاپ خودکار دیتابیس محلی',
        status: 'scheduled',
        createdAt: now,
      },
    ],
    logs: [
      {
        id: 'log_init_1',
        actor: 'system',
        action: 'راه‌اندازی دیتابیس محلی SQLite',
        detail: 'جداول users، rooms، meetings، sessions و activity_logs آماده شدند.',
        category: 'db',
        createdAt: now,
      },
    ],
    lastBackupAt: null,
  };
}

export function loadLocalPortalDb(): LocalPortalDbState {
  try {
    const raw = localStorage.getItem(PORTAL_DB_STORAGE_KEY);
    if (!raw) return createInitialLocalPortalDb();
    const parsed = JSON.parse(raw) as Partial<LocalPortalDbState>;
    const defaults = createInitialLocalPortalDb();
    return {
      ...defaults,
      ...parsed,
      users: Array.isArray(parsed.users) ? parsed.users : defaults.users,
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : defaults.rooms,
      meetings: Array.isArray(parsed.meetings) ? parsed.meetings : defaults.meetings,
      logs: Array.isArray(parsed.logs) ? parsed.logs : defaults.logs,
    };
  } catch {
    return createInitialLocalPortalDb();
  }
}

export function saveLocalPortalDb(db: LocalPortalDbState): void {
  try {
    localStorage.setItem(PORTAL_DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

function appendLog(
  logs: PortalActivityLog[],
  entry: Omit<PortalActivityLog, 'id' | 'createdAt'>,
): PortalActivityLog[] {
  return [
    {
      ...entry,
      id: makeId('log'),
      createdAt: new Date().toISOString(),
    },
    ...logs,
  ].slice(0, 120);
}

export interface AuthResult {
  ok: boolean;
  error?: string;
  db: LocalPortalDbState;
  user?: PublicPortalUser;
  sessionToken?: string;
}

export async function registerLocalUser(
  db: LocalPortalDbState,
  input: { fullName: string; email: string; password: string; role?: PortalUserRole },
  actorLabel?: string,
): Promise<AuthResult> {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (fullName.length < 2) {
    return { ok: false, error: 'نام و نام خانوادگی باید حداقل ۲ کاراکتر باشد.', db };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'فرمت ایمیل واردشده معتبر نیست.', db };
  }
  if (password.length < 6) {
    return { ok: false, error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.', db };
  }
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, error: 'حسابی با این ایمیل قبلاً ثبت شده است.', db };
  }

  // First user registered on a fresh local DB automatically claims Admin role
  const isFirstUser = db.users.length === 0;
  const role: PortalUserRole = isFirstUser ? 'admin' : input.role ?? 'member';
  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  const now = new Date().toISOString();

  const newUser: PortalUser = {
    id: makeId('usr'),
    fullName,
    email,
    role,
    active: true,
    avatarDataUrl: null,
    passwordSalt: salt,
    passwordHash,
    createdAt: now,
    lastLoginAt: actorLabel ? null : now,
  };

  const nextDb: LocalPortalDbState = {
    ...db,
    users: [newUser, ...db.users],
    logs: appendLog(db.logs, {
      actor: actorLabel ?? fullName,
      action: isFirstUser ? 'ثبت‌نام اولین مدیر سیستم (Admin)' : 'ثبت‌نام کاربر جدید',
      detail: `${fullName} (${email}) با نقش ${role}`,
      category: actorLabel ? 'user' : 'auth',
    }),
  };

  return {
    ok: true,
    db: nextDb,
    user: toPublicUser(newUser),
    sessionToken: actorLabel ? undefined : makeId('sess'),
  };
}

export async function loginLocalUser(
  db: LocalPortalDbState,
  input: { email: string; password: string },
): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    return { ok: false, error: 'ایمیل یا رمز عبور نادرست است.', db };
  }
  if (!user.active) {
    return { ok: false, error: 'این حساب کاربری توسط مدیر غیرفعال شده است.', db };
  }
  const candidateHash = await hashPassword(input.password, user.passwordSalt);
  if (candidateHash !== user.passwordHash) {
    return { ok: false, error: 'ایمیل یا رمز عبور نادرست است.', db };
  }

  const now = new Date().toISOString();
  const updatedUser: PortalUser = { ...user, lastLoginAt: now };
  const nextDb: LocalPortalDbState = {
    ...db,
    users: db.users.map((u) => (u.id === user.id ? updatedUser : u)),
    logs: appendLog(db.logs, {
      actor: user.fullName,
      action: 'ورود موفق به پنل',
      detail: `ورود با ایمیل ${user.email}`,
      category: 'auth',
    }),
  };

  return {
    ok: true,
    db: nextDb,
    user: toPublicUser(updatedUser),
    sessionToken: makeId('sess'),
  };
}

export function createLocalRoom(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  input: {
    title: string;
    slug?: string;
    lobbyEnabled: boolean;
    hasPasscode: boolean;
    passcodeHint?: string;
    maxParticipants: number;
    isPermanent: boolean;
  },
): { ok: boolean; error?: string; db: LocalPortalDbState; room?: PortalRoom } {
  const title = input.title.trim();
  if (title.length < 2) {
    return { ok: false, error: 'عنوان اتاق باید حداقل ۲ کاراکتر باشد.', db };
  }
  const slug = sanitizeRoomSlug(input.slug?.trim() ? input.slug : title);
  if (db.rooms.some((r) => r.slug === slug)) {
    return { ok: false, error: `اتاقی با شناسه «${slug}» از قبل وجود دارد.`, db };
  }

  const room: PortalRoom = {
    id: makeId('room'),
    slug,
    title,
    ownerId: actor.id,
    ownerName: actor.fullName,
    lobbyEnabled: input.lobbyEnabled,
    hasPasscode: input.hasPasscode,
    passcodeHint: input.hasPasscode ? (input.passcodeHint?.trim() || 'محافظت‌شده با رمز') : '',
    maxParticipants: Math.max(2, Math.min(500, Number(input.maxParticipants) || 50)),
    isPermanent: input.isPermanent,
    sessionsCount: 0,
    createdAt: new Date().toISOString(),
  };

  const nextDb: LocalPortalDbState = {
    ...db,
    rooms: [room, ...db.rooms],
    logs: appendLog(db.logs, {
      actor: actor.fullName,
      action: 'ساخت اتاق جدید',
      detail: `${room.title} (/${room.slug})`,
      category: 'room',
    }),
  };

  return { ok: true, db: nextDb, room };
}

export function toggleRoomLobby(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  roomId: string,
): LocalPortalDbState {
  const target = db.rooms.find((r) => r.id === roomId);
  if (!target) return db;
  const nextLobby = !target.lobbyEnabled;
  return {
    ...db,
    rooms: db.rooms.map((r) => (r.id === roomId ? { ...r, lobbyEnabled: nextLobby } : r)),
    logs: appendLog(db.logs, {
      actor: actor.fullName,
      action: nextLobby ? 'فعال‌سازی لابی اتاق' : 'غیرفعال‌سازی لابی اتاق',
      detail: `${target.title} (/${target.slug})`,
      category: 'room',
    }),
  };
}

export function incrementRoomSession(
  db: LocalPortalDbState,
  actorName: string,
  roomSlug: string,
): LocalPortalDbState {
  const exists = db.rooms.some((r) => r.slug === roomSlug);
  return {
    ...db,
    rooms: exists
      ? db.rooms.map((r) => (r.slug === roomSlug ? { ...r, sessionsCount: r.sessionsCount + 1 } : r))
      : db.rooms,
    logs: appendLog(db.logs, {
      actor: actorName,
      action: 'ورود به اتاق جلسه',
      detail: `/${roomSlug}`,
      category: 'room',
    }),
  };
}

export function deleteLocalRoom(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  roomId: string,
): LocalPortalDbState {
  const target = db.rooms.find((r) => r.id === roomId);
  if (!target) return db;
  return {
    ...db,
    rooms: db.rooms.filter((r) => r.id !== roomId),
    logs: appendLog(db.logs, {
      actor: actor.fullName,
      action: 'حذف اتاق',
      detail: `${target.title} (/${target.slug})`,
      category: 'room',
    }),
  };
}

export function createLocalMeeting(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  input: {
    title: string;
    roomSlug: string;
    date: string;
    time: string;
    durationMinutes: number;
    notes: string;
  },
): { ok: boolean; error?: string; db: LocalPortalDbState; meeting?: PortalMeeting } {
  const title = input.title.trim();
  if (title.length < 2) {
    return { ok: false, error: 'عنوان جلسه را وارد کنید.', db };
  }
  if (!input.date || !input.time) {
    return { ok: false, error: 'تاریخ و ساعت جلسه الزامی است.', db };
  }

  const meeting: PortalMeeting = {
    id: makeId('meet'),
    title,
    roomSlug: sanitizeRoomSlug(input.roomSlug || title),
    date: input.date,
    time: input.time,
    durationMinutes: Math.max(10, Math.min(480, Number(input.durationMinutes) || 45)),
    hostName: actor.fullName,
    ownerId: actor.id,
    notes: input.notes.trim(),
    status: 'scheduled',
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    meeting,
    db: {
      ...db,
      meetings: [meeting, ...db.meetings],
      logs: appendLog(db.logs, {
        actor: actor.fullName,
        action: 'زمان‌بندی جلسه جدید',
        detail: `${meeting.title} — ${meeting.date} ${meeting.time}`,
        category: 'meeting',
      }),
    },
  };
}

export function updateMeetingStatus(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  meetingId: string,
  status: MeetingStatus,
): LocalPortalDbState {
  const target = db.meetings.find((m) => m.id === meetingId);
  if (!target) return db;
  return {
    ...db,
    meetings: db.meetings.map((m) => (m.id === meetingId ? { ...m, status } : m)),
    logs: appendLog(db.logs, {
      actor: actor.fullName,
      action: 'تغییر وضعیت جلسه',
      detail: `${target.title} ← ${status}`,
      category: 'meeting',
    }),
  };
}

export function deleteLocalMeeting(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  meetingId: string,
): LocalPortalDbState {
  const target = db.meetings.find((m) => m.id === meetingId);
  if (!target) return db;
  return {
    ...db,
    meetings: db.meetings.filter((m) => m.id !== meetingId),
    logs: appendLog(db.logs, {
      actor: actor.fullName,
      action: 'حذف جلسه زمان‌بندی‌شده',
      detail: target.title,
      category: 'meeting',
    }),
  };
}

export function updateUserRoleOrStatus(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  targetUserId: string,
  patch: { role?: PortalUserRole; active?: boolean },
): { ok: boolean; error?: string; db: LocalPortalDbState } {
  if (actor.role !== 'admin') {
    return { ok: false, error: 'فقط مدیر سیستم اجازه تغییر نقش یا وضعیت کاربران را دارد.', db };
  }
  const target = db.users.find((u) => u.id === targetUserId);
  if (!target) {
    return { ok: false, error: 'کاربر مورد نظر یافت نشد.', db };
  }
  if (target.id === actor.id && (patch.active === false || (patch.role && patch.role !== 'admin'))) {
    return { ok: false, error: 'نمی‌توانید دسترسی مدیر فعلی خودتان را لغو کنید.', db };
  }

  const nextUsers = db.users.map((u) => (u.id === targetUserId ? { ...u, ...patch } : u));
  const activeAdmins = nextUsers.filter((u) => u.role === 'admin' && u.active);
  if (activeAdmins.length === 0) {
    return { ok: false, error: 'حداقل یک مدیر فعال باید در سیستم باقی بماند.', db };
  }

  return {
    ok: true,
    db: {
      ...db,
      users: nextUsers,
      logs: appendLog(db.logs, {
        actor: actor.fullName,
        action: 'ویرایش دسترسی کاربر',
        detail: `${target.fullName} (${patch.role ?? target.role}, ${patch.active === false ? 'غیرفعال' : 'فعال'})`,
        category: 'user',
      }),
    },
  };
}

export function deleteLocalUser(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  targetUserId: string,
): { ok: boolean; error?: string; db: LocalPortalDbState } {
  if (actor.role !== 'admin') {
    return { ok: false, error: 'فقط مدیر سیستم اجازه حذف کاربران را دارد.', db };
  }
  if (targetUserId === actor.id) {
    return { ok: false, error: 'امکان حذف حساب کاربری فعلی خودتان وجود ندارد.', db };
  }
  const target = db.users.find((u) => u.id === targetUserId);
  if (!target) return { ok: false, error: 'کاربر یافت نشد.', db };

  return {
    ok: true,
    db: {
      ...db,
      users: db.users.filter((u) => u.id !== targetUserId),
      logs: appendLog(db.logs, {
        actor: actor.fullName,
        action: 'حذف حساب کاربری',
        detail: `${target.fullName} (${target.email})`,
        category: 'user',
      }),
    },
  };
}

export function updateLocalUserAvatar(
  db: LocalPortalDbState,
  actor: PublicPortalUser,
  avatarDataUrl: string | null,
): { ok: boolean; error?: string; db: LocalPortalDbState; user?: PublicPortalUser } {
  const target = db.users.find((u) => u.id === actor.id);
  if (!target) {
    return { ok: false, error: 'حساب کاربری یافت نشد.', db };
  }
  if (avatarDataUrl !== null && !isSafeAvatarDataUrl(avatarDataUrl)) {
    return {
      ok: false,
      error: 'فرمت تصویر مجاز نیست. لطفاً فایل PNG، JPG یا WebP انتخاب کنید.',
      db,
    };
  }

  const updatedUser: PortalUser = {
    ...target,
    avatarDataUrl,
  };

  const nextDb: LocalPortalDbState = {
    ...db,
    users: db.users.map((u) => (u.id === actor.id ? updatedUser : u)),
    logs: appendLog(db.logs, {
      actor: actor.fullName,
      action: avatarDataUrl ? 'به‌روزرسانی عکس پروفایل' : 'حذف عکس پروفایل',
      detail: avatarDataUrl ? 'تصویر پروفایل ذخیره و برای جلسات Jitsi همگام شد.' : 'تصویر پروفایل کاربر حذف شد.',
      category: 'user',
    }),
  };

  return {
    ok: true,
    db: nextDb,
    user: toPublicUser(updatedUser),
  };
}

export function recordLocalDbBackup(db: LocalPortalDbState, actorName: string): LocalPortalDbState {
  const now = new Date().toISOString();
  return {
    ...db,
    lastBackupAt: now,
    logs: appendLog(db.logs, {
      actor: actorName,
      action: 'بکاپ‌گیری محلی از دیتابیس',
      detail: `خروجی JSON از ${db.users.length} کاربر، ${db.rooms.length} اتاق و ${db.meetings.length} جلسه`,
      category: 'db',
    }),
  };
}
