import { useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  Camera,
  Check,
  Copy,
  Database,
  Download,
  LayoutDashboard,
  Lock,
  LogOut,
  Plus,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import { processAvatarImageFile } from '../lib/avatarUtils';
import { deriveBrandPalette } from '../lib/colorUtils';
import type { PublicPortalUser } from '../lib/localPortalDb';
import { getPublicMeetUrl } from '../lib/repoGenerator';
import type {
  LocalPortalDbState,
  MeetingStatus,
  PortalUserRole,
  StarMeetConfig,
} from '../lib/types';

type PanelTab = 'overview' | 'rooms' | 'schedule' | 'users' | 'logs' | 'settings';

interface PortalDashboardViewProps {
  config: StarMeetConfig;
  db: LocalPortalDbState;
  currentUser: PublicPortalUser;
  onLogout: () => void;
  onConfigChange: (patch: Partial<StarMeetConfig>) => void;
  onJoinRoom: (payload: { slug: string; title?: string; displayName?: string }) => void;
  onCreateRoom: (input: {
    title: string;
    slug: string;
    lobbyEnabled: boolean;
    hasPasscode: boolean;
    passcodeHint: string;
    maxParticipants: number;
    isPermanent: boolean;
  }) => string | null;
  onToggleRoomLobby: (roomId: string) => void;
  onDeleteRoom: (roomId: string) => void;
  onCreateMeeting: (input: {
    title: string;
    roomSlug: string;
    date: string;
    time: string;
    durationMinutes: number;
    notes: string;
  }) => string | null;
  onUpdateMeetingStatus: (meetingId: string, status: MeetingStatus) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onAdminCreateUser: (input: {
    fullName: string;
    email: string;
    password: string;
    role: PortalUserRole;
  }) => Promise<string | null>;
  onUpdateUser: (userId: string, patch: { role?: PortalUserRole; active?: boolean }) => string | null;
  onDeleteUser: (userId: string) => string | null;
  onUpdateAvatar: (avatarDataUrl: string | null) => string | null;
  onExportLocalDb: () => void;
  onOpenStudio: () => void;
}

const ROLE_LABELS: Record<PortalUserRole, string> = {
  admin: 'مدیر کل (Admin)',
  moderator: 'میزبان (Moderator)',
  member: 'کاربر عادی (Member)',
};

const MEETING_STATUS_LABELS: Record<MeetingStatus, string> = {
  scheduled: 'برنامه‌ریزی‌شده',
  live: 'در حال برگزاری',
  completed: 'برگزار شده',
};

export function PortalDashboardView({
  config,
  db,
  currentUser,
  onLogout,
  onConfigChange,
  onJoinRoom,
  onCreateRoom,
  onToggleRoomLobby,
  onDeleteRoom,
  onCreateMeeting,
  onUpdateMeetingStatus,
  onDeleteMeeting,
  onAdminCreateUser,
  onUpdateUser,
  onDeleteUser,
  onUpdateAvatar,
  onExportLocalDb,
  onOpenStudio,
}: PortalDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('overview');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  // Room form state
  const [roomTitle, setRoomTitle] = useState('');
  const [roomSlug, setRoomSlug] = useState('');
  const [roomLobby, setRoomLobby] = useState(true);
  const [roomPasscode, setRoomPasscode] = useState(false);
  const [roomPasscodeHint, setRoomPasscodeHint] = useState('');
  const [roomMax, setRoomMax] = useState(40);
  const [roomPermanent, setRoomPermanent] = useState(true);

  // Meeting form state
  const [meetTitle, setMeetTitle] = useState('');
  const [meetSlug, setMeetSlug] = useState(db.rooms[0]?.slug || 'team-sync');
  const [meetDate, setMeetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [meetTime, setMeetTime] = useState('16:00');
  const [meetDuration, setMeetDuration] = useState(45);
  const [meetNotes, setMeetNotes] = useState('');
  const [meetFilter, setMeetFilter] = useState<'all' | MeetingStatus>('all');

  // Admin add-user form state
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<PortalUserRole>('moderator');

  // Logs filter
  const [logCategory, setLogCategory] = useState<'all' | 'auth' | 'room' | 'meeting' | 'user' | 'db'>('all');

  const palette = deriveBrandPalette(config.primaryColor);
  const meetBaseUrl = getPublicMeetUrl(config).replace(/\/+$/, '');
  const totalSessions = db.rooms.reduce((sum, r) => sum + r.sessionsCount, 0);

  const flashNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice(null), 3200);
  };

  const handleCopyLink = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarBusy(true);
    try {
      const processed = await processAvatarImageFile(file);
      const err = onUpdateAvatar(processed);
      if (err) {
        flashNotice('err', err);
      } else {
        flashNotice('ok', 'عکس پروفایل ذخیره شد و در جلسات ویدیویی نمایش داده می‌شود.');
      }
    } catch (error) {
      flashNotice('err', error instanceof Error ? error.message : 'آپلود تصویر ناموفق بود.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = () => {
    const err = onUpdateAvatar(null);
    if (err) {
      flashNotice('err', err);
    } else {
      flashNotice('ok', 'عکس پروفایل حذف شد.');
    }
  };

  const handleCreateRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onCreateRoom({
      title: roomTitle,
      slug: roomSlug,
      lobbyEnabled: roomLobby,
      hasPasscode: roomPasscode,
      passcodeHint: roomPasscodeHint,
      maxParticipants: roomMax,
      isPermanent: roomPermanent,
    });
    if (err) {
      flashNotice('err', err);
      return;
    }
    setRoomTitle('');
    setRoomSlug('');
    setRoomPasscodeHint('');
    flashNotice('ok', 'اتاق جدید در دیتابیس محلی ثبت شد.');
  };

  const handleCreateMeetingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onCreateMeeting({
      title: meetTitle,
      roomSlug: meetSlug,
      date: meetDate,
      time: meetTime,
      durationMinutes: meetDuration,
      notes: meetNotes,
    });
    if (err) {
      flashNotice('err', err);
      return;
    }
    setMeetTitle('');
    setMeetNotes('');
    flashNotice('ok', 'جلسه جدید با موفقیت زمان‌بندی شد.');
  };

  const handleAdminCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = await onAdminCreateUser({
      fullName: newUserName,
      email: newUserEmail,
      password: newUserPass,
      role: newUserRole,
    });
    if (err) {
      flashNotice('err', err);
      return;
    }
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPass('');
    flashNotice('ok', 'کاربر جدید با موفقیت در دیتابیس محلی ایجاد شد.');
  };

  const filteredMeetings =
    meetFilter === 'all' ? db.meetings : db.meetings.filter((m) => m.status === meetFilter);

  const filteredLogs =
    logCategory === 'all' ? db.logs : db.logs.filter((l) => l.category === logCategory);

  const tabs: Array<{ id: PanelTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'داشبورد', icon: LayoutDashboard },
    { id: 'rooms', label: `اتاق‌ها (${db.rooms.length})`, icon: Video },
    { id: 'schedule', label: `زمان‌بندی (${db.meetings.length})`, icon: Calendar },
    { id: 'users', label: `کاربران (${db.users.length})`, icon: Users },
    { id: 'logs', label: 'گزارش فعالیت', icon: Activity },
    { id: 'settings', label: 'تنظیمات و دیتابیس', icon: Settings },
  ];

  return (
    <div className="space-y-6 pb-12" data-testid="portal-dashboard">
      {/* Top Panel Identity Banner with Profile Photo Upload */}
      <section className="nb-card rounded-xl p-5 sm:p-6 bg-[#FFE600] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            <input
              ref={avatarFileInputRef}
              id="panel-avatar-upload-input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarFileChange}
              aria-label="انتخاب عکس پروفایل"
              data-testid="panel-avatar-input"
              className="sr-only"
            />
            <button
              type="button"
              disabled={avatarBusy}
              onClick={() => avatarFileInputRef.current?.click()}
              aria-label="تغییر عکس پروفایل"
              data-testid="panel-avatar-trigger"
              className="w-16 h-16 rounded-xl border-2 border-[#111111] shadow-[3px_3px_0_#111111] overflow-hidden flex items-center justify-center cursor-pointer bg-white transition-transform hover:-translate-y-0.5"
            >
              {currentUser.avatarDataUrl ? (
                <img
                  src={currentUser.avatarDataUrl}
                  alt={`عکس پروفایل ${currentUser.fullName}`}
                  data-testid="panel-avatar-image"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span
                  className="w-full h-full flex items-center justify-center text-xl font-black"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                >
                  {currentUser.fullName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </button>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-6 h-6 rounded-md bg-[#111111] text-[#FFE600] border-2 border-white flex items-center justify-center"
            >
              <Camera className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-neutral-900">
              <span>{ROLE_LABELS[currentUser.role]}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono" dir="ltr">
                {currentUser.email}
              </span>
              <span aria-hidden="true">·</span>
              <span>همگام با پروفایل Jitsi</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950 truncate" data-testid="dashboard-greeting">
              خوش آمدید، {currentUser.fullName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarFileInputRef.current?.click()}
                data-testid="panel-avatar-upload-btn"
                className="nb-btn bg-white text-neutral-950 px-3 py-1 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                {avatarBusy
                  ? 'در حال ذخیره...'
                  : currentUser.avatarDataUrl
                    ? 'تغییر عکس پروفایل'
                    : 'افزودن عکس پروفایل (نمایش در میت)'}
              </button>
              {currentUser.avatarDataUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  data-testid="panel-avatar-remove-btn"
                  className="nb-btn bg-[#FCA5A5] text-neutral-950 px-2.5 py-1 rounded-md text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                >
                  حذف عکس
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className="nb-btn bg-white text-neutral-950 px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            ساخت اتاق جدید
          </button>
          <button
            type="button"
            onClick={onLogout}
            data-testid="dashboard-logout-btn"
            className="nb-btn bg-neutral-950 text-white px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            خروج
          </button>
        </div>
      </section>

      {/* Inline Validation Error Feedback (success notifications appear in top bar) */}
      {notice && notice.kind === 'err' && (
        <div
          role="alert"
          className="nb-card-sm rounded-lg px-4 py-3 text-xs font-extrabold bg-[#FCA5A5] text-neutral-950"
        >
          {notice.text}
        </div>
      )}

      {/* Panel Sub-Navigation Tabs */}
      <nav aria-label="بخش‌های پنل مدیریت" className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              data-testid={`panel-tab-${t.id}`}
              className={`nb-btn px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-950'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="nb-card-sm rounded-xl p-5 bg-white">
              <div className="text-xs font-bold text-neutral-600">اتاق‌های ثبت‌شده</div>
              <div className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                {db.rooms.length}
              </div>
              <div className="text-xs text-neutral-600 mt-1">آماده برگزاری فوری</div>
            </div>
            <div className="nb-card-sm rounded-xl p-5 bg-[#A7F3D0]">
              <div className="text-xs font-bold text-neutral-900">جلسات زمان‌بندی‌شده</div>
              <div className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                {db.meetings.filter((m) => m.status !== 'completed').length}
              </div>
              <div className="text-xs text-neutral-800 mt-1">در تقویم پیش‌رو</div>
            </div>
            <div className="nb-card-sm rounded-xl p-5 bg-[#DDD6FE]">
              <div className="text-xs font-bold text-neutral-900">کاربران ثبت‌نام‌شده</div>
              <div className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                {db.users.length}
              </div>
              <div className="text-xs text-neutral-800 mt-1">ذخیره‌شده در SQLite محلی</div>
            </div>
            <div className="nb-card-sm rounded-xl p-5 bg-white">
              <div className="text-xs font-bold text-neutral-600">کل برگزاری‌ها</div>
              <div className="text-2xl font-extrabold text-neutral-950 tabular-nums mt-1">
                {totalSessions}
              </div>
              <div className="text-xs text-neutral-600 mt-1">گزارش نشست‌های ثبت‌شده</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Quick Room Launch List */}
            <section className="lg:col-span-7 nb-card rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-neutral-950">اتاق‌های فعال برای ورود سریع</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('rooms')}
                  className="text-xs font-extrabold text-neutral-900 hover:underline cursor-pointer"
                >
                  مشاهده همه
                </button>
              </div>

              <div className="space-y-3">
                {db.rooms.slice(0, 4).map((room) => {
                  const link = `${meetBaseUrl}/${room.slug}`;
                  return (
                    <div
                      key={room.id}
                      className="p-4 border-2 border-[#111111] rounded-lg bg-[#FAF7F0] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-neutral-950 truncate">{room.title}</div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-700 mt-1">
                          <span className="font-mono" dir="ltr">
                            /{room.slug}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{room.lobbyEnabled ? 'لابی فعال' : 'ورود مستقیم'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{room.sessionsCount} نشست</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(room.id, link)}
                          className="nb-btn bg-white text-neutral-950 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          {copiedId === room.id ? 'کپی شد' : 'کپی لینک'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onJoinRoom({
                              slug: room.slug,
                              title: room.title,
                              displayName: currentUser.fullName,
                            })
                          }
                          className="nb-btn px-3.5 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer"
                          style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                        >
                          ورود به اتاق
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Recent Activity Feed */}
            <section className="lg:col-span-5 nb-card rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-neutral-950">آخرین فعالیت‌های دیتابیس محلی</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('logs')}
                  className="text-xs font-extrabold text-neutral-900 hover:underline cursor-pointer"
                >
                  گزارش کامل
                </button>
              </div>
              <div className="space-y-2.5">
                {db.logs.slice(0, 5).map((log) => (
                  <div key={log.id} className="pb-2.5 border-b border-neutral-200 last:border-0 last:pb-0">
                    <div className="text-xs font-extrabold text-neutral-950">{log.action}</div>
                    <div className="text-xs text-neutral-700 mt-0.5">{log.detail}</div>
                    <div className="text-[11px] text-neutral-500 mt-1 font-mono" dir="ltr">
                      {log.actor} · {new Date(log.createdAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: ROOMS MANAGEMENT */}
      {activeTab === 'rooms' && (
        <div className="space-y-6">
          <section className="nb-card rounded-xl p-6 space-y-4">
            <h2 className="text-base font-extrabold text-neutral-950">ایجاد اتاق جلسه جدید</h2>
            <form onSubmit={handleCreateRoomSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="new-room-title" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  عنوان اتاق
                </label>
                <input
                  id="new-room-title"
                  type="text"
                  required
                  value={roomTitle}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  placeholder="مثلاً جلسه تیم فروش"
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="new-room-slug" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  شناسه لینک (اختیاری)
                </label>
                <input
                  id="new-room-slug"
                  type="text"
                  dir="ltr"
                  value={roomSlug}
                  onChange={(e) => setRoomSlug(e.target.value)}
                  placeholder="sales-weekly"
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="new-room-max" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  سقف شرکت‌کنندگان
                </label>
                <input
                  id="new-room-max"
                  type="number"
                  min={2}
                  max={500}
                  value={roomMax}
                  onChange={(e) => setRoomMax(Number(e.target.value))}
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono tabular-nums"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  data-testid="create-room-submit"
                  className="nb-btn w-full py-2.5 px-4 rounded-lg text-sm font-extrabold cursor-pointer"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                >
                  ثبت اتاق جدید
                </button>
              </div>

              <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-5 pt-1 text-xs font-bold text-neutral-900">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomLobby}
                    onChange={(e) => setRoomLobby(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950"
                  />
                  فعال‌سازی اتاق انتظار (Lobby)
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomPasscode}
                    onChange={(e) => setRoomPasscode(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950"
                  />
                  محافظت با رمز ورود
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomPermanent}
                    onChange={(e) => setRoomPermanent(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950"
                  />
                  اتاق دائمی (لینک ثابت)
                </label>
                {roomPasscode && (
                  <input
                    type="text"
                    value={roomPasscodeHint}
                    onChange={(e) => setRoomPasscodeHint(e.target.value)}
                    placeholder="راهنمای رمز (مثلاً کد داخلی)"
                    className="nb-input px-3 py-1.5 rounded-lg text-xs"
                  />
                )}
              </div>
            </form>
          </section>

          <section className="space-y-3">
            {db.rooms.map((room) => {
              const link = `${meetBaseUrl}/${room.slug}`;
              return (
                <div
                  key={room.id}
                  className="nb-card-sm rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-base font-extrabold text-neutral-950">{room.title}</div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-700">
                      <span className="font-mono font-bold text-neutral-950" dir="ltr">
                        {link}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>سازنده: {room.ownerName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{room.lobbyEnabled ? 'اتاق انتظار فعال' : 'اتاق انتظار خاموش'}</span>
                      {room.hasPasscode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>رمزدار ({room.passcodeHint})</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">ظرفیت {room.maxParticipants} نفر</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleRoomLobby(room.id)}
                      className="nb-btn bg-white text-neutral-950 px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                      {room.lobbyEnabled ? 'خاموش کردن لابی' : 'روشن کردن لابی'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(room.id, link)}
                      className="nb-btn bg-[#FFE600] text-neutral-950 px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === room.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === room.id ? 'کپی شد' : 'لینک دعوت'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onJoinRoom({
                          slug: room.slug,
                          title: room.title,
                          displayName: currentUser.fullName,
                        })
                      }
                      className="nb-btn px-3.5 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer"
                      style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                    >
                      ورود به اتاق
                    </button>
                    <button
                      type="button"
                      aria-label={`حذف اتاق ${room.title}`}
                      onClick={() => onDeleteRoom(room.id)}
                      className="nb-btn bg-[#FCA5A5] text-neutral-950 p-2 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* TAB 3: SCHEDULED MEETINGS */}
      {activeTab === 'schedule' && (
        <div className="space-y-6">
          <section className="nb-card rounded-xl p-6 space-y-4">
            <h2 className="text-base font-extrabold text-neutral-950">زمان‌بندی جلسه جدید</h2>
            <form onSubmit={handleCreateMeetingSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="lg:col-span-2">
                <label htmlFor="meet-title" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  موضوع جلسه
                </label>
                <input
                  id="meet-title"
                  type="text"
                  required
                  value={meetTitle}
                  onChange={(e) => setMeetTitle(e.target.value)}
                  placeholder="مثلاً ارائه دموی نسخه جدید"
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="meet-date" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  تاریخ
                </label>
                <input
                  id="meet-date"
                  type="date"
                  required
                  value={meetDate}
                  onChange={(e) => setMeetDate(e.target.value)}
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="meet-time" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  ساعت
                </label>
                <input
                  id="meet-time"
                  type="time"
                  required
                  value={meetTime}
                  onChange={(e) => setMeetTime(e.target.value)}
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="meet-duration" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  مدت (دقیقه)
                </label>
                <input
                  id="meet-duration"
                  type="number"
                  min={10}
                  max={480}
                  value={meetDuration}
                  onChange={(e) => setMeetDuration(Number(e.target.value))}
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono tabular-nums"
                />
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="meet-room" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  شناسه اتاق
                </label>
                <input
                  id="meet-room"
                  type="text"
                  dir="ltr"
                  value={meetSlug}
                  onChange={(e) => setMeetSlug(e.target.value)}
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="meet-notes" className="block text-xs font-bold text-neutral-800 mb-1.5">
                  توضیحات / دستور جلسه
                </label>
                <input
                  id="meet-notes"
                  type="text"
                  value={meetNotes}
                  onChange={(e) => setMeetNotes(e.target.value)}
                  placeholder="موضوعات کلیدی جلسه..."
                  className="nb-input w-full px-3 py-2 rounded-lg text-sm"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="nb-btn bg-[#FFE600] text-neutral-950 w-full py-2.5 px-4 rounded-lg text-sm font-extrabold cursor-pointer"
                >
                  ثبت در تقویم
                </button>
              </div>
            </form>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'scheduled', 'live', 'completed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setMeetFilter(status)}
                className={`nb-btn px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  meetFilter === status ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-950'
                }`}
              >
                {status === 'all' ? 'همه جلسات' : MEETING_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <section className="space-y-3">
            {filteredMeetings.length === 0 ? (
              <div className="nb-card-sm rounded-xl p-8 text-center text-sm font-bold text-neutral-600">
                جلسه‌ای در این فیلتر ثبت نشده است.
              </div>
            ) : (
              filteredMeetings.map((m) => {
                const inviteText = `دعوت به جلسه «${m.title}»\nتاریخ: ${m.date} ساعت ${m.time}\nلینک ورود: ${meetBaseUrl}/${m.roomSlug}`;
                return (
                  <div
                    key={m.id}
                    className="nb-card-sm rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-base font-extrabold text-neutral-950">{m.title}</div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-700">
                        <span className="font-mono font-bold" dir="ltr">
                          {m.date} · {m.time}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{m.durationMinutes} دقیقه</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono" dir="ltr">
                          /{m.roomSlug}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-neutral-950">{MEETING_STATUS_LABELS[m.status]}</span>
                      </div>
                      {m.notes && <p className="text-xs text-neutral-600 mt-1">{m.notes}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(m.id, inviteText)}
                        className="nb-btn bg-white text-neutral-950 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        {copiedId === m.id ? 'کپی شد' : 'کپی دعوت‌نامه'}
                      </button>
                      {m.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => onUpdateMeetingStatus(m.id, 'completed')}
                          className="nb-btn bg-[#A7F3D0] text-neutral-950 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          اتمام جلسه
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onJoinRoom({
                            slug: m.roomSlug,
                            title: m.title,
                            displayName: currentUser.fullName,
                          })
                        }
                        className="nb-btn px-3.5 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer"
                        style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                      >
                        شروع جلسه
                      </button>
                      <button
                        type="button"
                        aria-label={`حذف جلسه ${m.title}`}
                        onClick={() => onDeleteMeeting(m.id)}
                        className="nb-btn bg-[#FCA5A5] text-neutral-950 p-2 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* TAB 4: USERS & ROLES */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {currentUser.role === 'admin' && (
            <section className="nb-card rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-neutral-950" aria-hidden="true" />
                <h2 className="text-base font-extrabold text-neutral-950">افزودن کاربر یا میزبان جدید</h2>
              </div>
              <form
                onSubmit={handleAdminCreateUserSubmit}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3"
              >
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="نام و نام خانوادگی"
                  className="nb-input px-3 py-2 rounded-lg text-sm"
                />
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="user@example.com"
                  className="nb-input px-3 py-2 rounded-lg text-sm font-mono"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={newUserPass}
                  onChange={(e) => setNewUserPass(e.target.value)}
                  placeholder="رمز عبور (حداقل ۶ کاراکتر)"
                  className="nb-input px-3 py-2 rounded-lg text-sm font-mono"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as PortalUserRole)}
                  className="nb-input px-3 py-2 rounded-lg text-sm font-bold"
                >
                  <option value="member">کاربر عادی (Member)</option>
                  <option value="moderator">میزبان (Moderator)</option>
                  <option value="admin">مدیر کل (Admin)</option>
                </select>
                <button
                  type="submit"
                  className="nb-btn bg-[#FFE600] text-neutral-950 px-4 py-2 rounded-lg text-sm font-extrabold cursor-pointer"
                >
                  ایجاد حساب
                </button>
              </form>
            </section>
          )}

          <section className="nb-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-[#FAF7F0] border-b-2 border-[#111111] text-xs font-extrabold text-neutral-800">
                    <th className="py-3 px-4">نام کاربر</th>
                    <th className="py-3 px-4">ایمیل</th>
                    <th className="py-3 px-4">نقش</th>
                    <th className="py-3 px-4">وضعیت</th>
                    <th className="py-3 px-4">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-neutral-200 text-xs">
                  {db.users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF7F0]/70">
                      <td className="py-3.5 px-4 font-extrabold text-neutral-950">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-md border-2 border-[#111111] overflow-hidden shrink-0 flex items-center justify-center bg-[#FFE600] text-xs font-black">
                            {u.avatarDataUrl ? (
                              <img
                                src={u.avatarDataUrl}
                                alt={u.fullName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              u.fullName.slice(0, 1).toUpperCase()
                            )}
                          </span>
                          <span>{u.fullName}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-neutral-700" dir="ltr">
                        {u.email}
                      </td>
                      <td className="py-3.5 px-4">
                        {currentUser.role === 'admin' && u.id !== currentUser.id ? (
                          <select
                            aria-label={`تغییر نقش ${u.fullName}`}
                            value={u.role}
                            onChange={(e) => {
                              const err = onUpdateUser(u.id, { role: e.target.value as PortalUserRole });
                              if (err) flashNotice('err', err);
                            }}
                            className="nb-input px-2.5 py-1 rounded-md text-xs font-bold"
                          >
                            <option value="admin">Admin</option>
                            <option value="moderator">Moderator</option>
                            <option value="member">Member</option>
                          </select>
                        ) : (
                          <span className="font-bold text-neutral-900">{ROLE_LABELS[u.role]}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold">
                        <span className={u.active ? 'text-emerald-800' : 'text-red-700'}>
                          {u.active ? 'فعال' : 'غیرفعال'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {currentUser.role === 'admin' && u.id !== currentUser.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const err = onUpdateUser(u.id, { active: !u.active });
                                if (err) flashNotice('err', err);
                              }}
                              className="nb-btn bg-white px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer"
                            >
                              {u.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const err = onDeleteUser(u.id);
                                if (err) flashNotice('err', err);
                              }}
                              className="nb-btn bg-[#FCA5A5] px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer"
                            >
                              حذف
                            </button>
                          </div>
                        ) : (
                          <span className="text-neutral-500">حساب فعلی شما</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'auth', 'room', 'meeting', 'user', 'db'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLogCategory(cat)}
                  className={`nb-btn px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    logCategory === cat ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-950'
                  }`}
                >
                  {cat === 'all'
                    ? 'همه'
                    : cat === 'auth'
                      ? 'احراز هویت'
                      : cat === 'room'
                        ? 'اتاق‌ها'
                        : cat === 'meeting'
                          ? 'جلسات'
                          : cat === 'user'
                            ? 'کاربران'
                            : 'دیتابیس'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onExportLocalDb}
              className="nb-btn bg-[#A7F3D0] text-neutral-950 px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              دانلود بکاپ کامل دیتابیس (JSON)
            </button>
          </div>

          <section className="nb-card rounded-xl divide-y-2 divide-neutral-200 overflow-hidden">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div>
                  <div className="text-sm font-extrabold text-neutral-950">{log.action}</div>
                  <div className="text-xs text-neutral-700 mt-0.5">{log.detail}</div>
                </div>
                <div className="text-xs font-mono text-neutral-600 tabular-nums" dir="ltr">
                  {log.actor} · {new Date(log.createdAt).toLocaleString('fa-IR')}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* TAB 6: SETTINGS & LOCAL SQLITE DATABASE */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-7 nb-card rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-neutral-950">تنظیمات سریع برند و سرور</h2>
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="text-xs font-extrabold text-blue-700 hover:underline cursor-pointer"
                >
                  باز کردن استودیو پیشرفته ریپازیتوری
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="panel-brand-name" className="block text-xs font-bold text-neutral-800 mb-1.5">
                    نام برند
                  </label>
                  <input
                    id="panel-brand-name"
                    type="text"
                    value={config.appName}
                    onChange={(e) => onConfigChange({ appName: e.target.value })}
                    className="nb-input w-full px-3 py-2 rounded-lg text-sm font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="panel-domain" className="block text-xs font-bold text-neutral-800 mb-1.5">
                    دامنه سرور
                  </label>
                  <input
                    id="panel-domain"
                    type="text"
                    dir="ltr"
                    value={config.domain}
                    onChange={(e) => onConfigChange({ domain: e.target.value })}
                    className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="panel-https-port" className="block text-xs font-bold text-neutral-800 mb-1.5">
                    پورت HTTPS جیتسی
                  </label>
                  <input
                    id="panel-https-port"
                    type="number"
                    value={config.httpsPort}
                    onChange={(e) => onConfigChange({ httpsPort: Number(e.target.value) })}
                    className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="panel-portal-port" className="block text-xs font-bold text-neutral-800 mb-1.5">
                    پورت پورتال محلی (Portal Port)
                  </label>
                  <input
                    id="panel-portal-port"
                    type="number"
                    value={config.portalPort}
                    onChange={(e) => onConfigChange({ portalPort: Number(e.target.value) })}
                    className="nb-input w-full px-3 py-2 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#FAF7F0] border-2 border-[#111111] rounded-lg space-y-1.5 text-xs">
              <div className="font-extrabold text-neutral-950">
                همگام‌سازی خودکار با نصب‌کننده و آپدیتر سرور
              </div>
              <p className="text-neutral-700 leading-6">
                تغییرات نام برند، دامنه و پورت‌ها بلافاصله در فایل‌های{' '}
                <code className="font-mono font-bold">install.sh</code>،{' '}
                <code className="font-mono font-bold">update.sh</code> و{' '}
                <code className="font-mono font-bold">docker-compose.yml</code> اعمال می‌شوند.
              </p>
            </div>
          </section>

          <section className="lg:col-span-5 nb-card rounded-xl p-6 bg-[#DDD6FE] space-y-4">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              <h2 className="text-base font-extrabold text-neutral-950">وضعیت دیتابیس محلی SQLite</h2>
            </div>

            <div className="bg-white border-2 border-[#111111] rounded-lg p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-600">موتور ذخیره‌سازی:</span>
                <span className="font-extrabold text-neutral-950">{db.engine}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">مسیر فایل روی سرور:</span>
                <span className="font-mono font-bold text-neutral-950 truncate" dir="ltr">
                  {db.dbPath}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">جداول فعال:</span>
                <span className="font-mono font-bold text-neutral-950" dir="ltr">
                  users, sessions, rooms, meetings, activity_logs, settings
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">آخرین بکاپ دستی:</span>
                <span className="font-bold text-neutral-950">
                  {db.lastBackupAt ? new Date(db.lastBackupAt).toLocaleString('fa-IR') : 'هنوز گرفته نشده'}
                </span>
              </div>
            </div>

            <div className="p-3 bg-neutral-950 text-neutral-100 rounded-lg border-2 border-[#111111] text-[11px] font-mono space-y-1" dir="ltr">
              <div className="text-[#FFE600]"># Server CLI Database Commands</div>
              <div>starmeet db status</div>
              <div>starmeet db backup</div>
              <div>starmeet update</div>
            </div>

            <button
              type="button"
              onClick={onExportLocalDb}
              className="nb-btn bg-[#FFE600] text-neutral-950 w-full py-2.5 px-4 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              تهیه بکاپ محلی از دیتابیس (JSON)
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
