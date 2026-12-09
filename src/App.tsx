import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderGit2,
  Image as ImageIcon,
  Lock,
  Menu,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Sliders,
  UserPlus,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  createInitialCliState,
  executeCliCommand,
  syncCliStateWithConfig,
  type CliSimState,
} from './lib/cliSimulator';
import { deriveBrandPalette } from './lib/colorUtils';
import {
  createLocalMeeting,
  createLocalRoom,
  deleteLocalMeeting,
  deleteLocalRoom,
  deleteLocalUser,
  incrementRoomSession,
  loadLocalPortalDb,
  loginLocalUser,
  recordLocalDbBackup,
  registerLocalUser,
  saveLocalPortalDb,
  toggleRoomLobby,
  updateLocalUserAvatar,
  updateMeetingStatus,
  updateUserRoleOrStatus,
  type PublicPortalUser,
} from './lib/localPortalDb';
import { generateResizedLogoAssets, type RenderedLogoAsset } from './lib/logoResizer';
import {
  generateRepositoryFiles,
  getPublicMeetUrl,
  hasValidationErrors,
  validateConfig,
} from './lib/repoGenerator';
import {
  DEFAULT_CONFIG,
  type LocalPortalDbState,
  type MeetingStatus,
  type PortalUserRole,
  type StarMeetConfig,
  type StarMeetFeatures,
} from './lib/types';
import { buildZipArchive, dataUrlToUint8Array, type ZipEntryInput } from './lib/zipBuilder';
import { ConfiguratorView } from './components/ConfiguratorView';
import { RepoExplorerView } from './components/RepoExplorerView';
import { CliSimulatorView } from './components/CliSimulatorView';
import { LogoResizerView } from './components/LogoResizerView';
import { PortalLandingView } from './components/PortalLandingView';
import { PortalAuthModal } from './components/PortalAuthModal';
import { PortalDashboardView } from './components/PortalDashboardView';

type TopView = 'landing' | 'panel' | 'studio' | 'cli';
type StudioTab = 'configurator' | 'repo' | 'logo';

const STORAGE_KEY = 'starmeet_config_v1';

const TOP_NAV_LINKS: Array<{ id: TopView; label: string }> = [
  { id: 'landing', label: 'صفحه اصلی' },
  { id: 'panel', label: 'پنل کاربری' },
  { id: 'studio', label: 'استودیو ریپو' },
  { id: 'cli', label: 'شبیه‌ساز CLI' },
];

const STUDIO_TABS: Array<{ id: StudioTab; label: string; icon: typeof Sliders }> = [
  { id: 'configurator', label: 'پیکربندی برند و پورت', icon: Sliders },
  { id: 'repo', label: 'فایل‌های ریپازیتوری', icon: FolderGit2 },
  { id: 'logo', label: 'تبدیل خودکار لوگو', icon: ImageIcon },
];

function loadSavedConfig(): StarMeetConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StarMeetConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      features: {
        ...DEFAULT_CONFIG.features,
        ...(parsed.features ?? {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export default function App() {
  const [config, setConfig] = useState<StarMeetConfig>(loadSavedConfig);
  const [activeView, setActiveView] = useState<TopView>('landing');
  const [studioTab, setStudioTab] = useState<StudioTab>('configurator');
  const [selectedRepoPath, setSelectedRepoPath] = useState<string>('portal/server.js');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Local Portal DB & strictly in-memory authenticated session (never persisted in localStorage)
  const [portalDb, setPortalDb] = useState<LocalPortalDbState>(loadLocalPortalDb);
  const [currentUser, setCurrentUser] = useState<PublicPortalUser | null>(null);
  const [, setSessionToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');

  // Interactive Live Room Preview Modal state (synced displayName + meeting title)
  const [activeRoom, setActiveRoom] = useState<{
    slug: string;
    title: string;
    displayName: string;
  } | null>(null);
  const [roomMicMuted, setRoomMicMuted] = useState(false);
  const [roomCamOff, setRoomCamOff] = useState(false);
  const [roomScreenShare, setRoomScreenShare] = useState(false);
  const [roomLinkCopied, setRoomLinkCopied] = useState(false);

  // Branding & CLI Simulator state
  const [uploadedLogoDataUrl, setUploadedLogoDataUrl] = useState<string | null>(null);
  const [uploadedLogoName, setUploadedLogoName] = useState<string | null>(null);
  const [logoAssets, setLogoAssets] = useState<RenderedLogoAsset[]>([]);
  const [logoWarning, setLogoWarning] = useState<string | undefined>(undefined);
  const [cliState, setCliState] = useState<CliSimState>(() => createInitialCliState(config));
  const [notice, setNotice] = useState<string | null>(null);

  const errors = useMemo(() => validateConfig(config), [config]);
  const isInvalid = hasValidationErrors(errors);
  const repoFiles = useMemo(() => generateRepositoryFiles(config), [config]);
  const palette = useMemo(() => deriveBrandPalette(config.primaryColor), [config.primaryColor]);
  const displayBrandName = config.appName.trim() || 'StarMeet';
  const meetBaseUrl = useMemo(() => getPublicMeetUrl(config).replace(/\/+$/, ''), [config]);
  const faviconUrl =
    logoAssets.find((a) => a.spec.id === 'favicon')?.dataUrl ??
    logoAssets.find((a) => a.spec.id === 'pwa-192')?.dataUrl ??
    null;
  const brandLogoUrl =
    logoAssets.find((a) => a.spec.id === 'pwa-192')?.dataUrl ?? faviconUrl;

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  // Sync browser tab title and site favicon with current brand name & logo
  useEffect(() => {
    document.title = `${displayBrandName} — پلتفرم جلسات ویدیویی محلی و پنل مدیریت`;
    if (!faviconUrl) return;
    let iconLink = document.querySelector<HTMLLinkElement>('link#app-favicon, link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.id = 'app-favicon';
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.type = 'image/png';
    iconLink.href = faviconUrl;
  }, [displayBrandName, faviconUrl]);

  // Persist branding/deployment config locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  // Persist local SQLite mirror DB locally
  useEffect(() => {
    saveLocalPortalDb(portalDb);
  }, [portalDb]);

  // Keep CLI simulator synced with latest config
  useEffect(() => {
    setCliState((prev) => syncCliStateWithConfig(prev, config));
  }, [config]);

  // Auto-resize logo variants via Canvas
  useEffect(() => {
    let cancelled = false;
    generateResizedLogoAssets({
      uploadedDataUrl: uploadedLogoDataUrl,
      logoUrl: config.logoUrl,
      primaryColor: config.primaryColor,
      appName: config.appName,
      fitMode: config.logoFitMode,
    }).then((result) => {
      if (cancelled) return;
      setLogoAssets(result.assets);
      setLogoWarning(result.warning);
    });
    return () => {
      cancelled = true;
    };
  }, [uploadedLogoDataUrl, config.logoUrl, config.primaryColor, config.appName, config.logoFitMode]);

  const handleConfigChange = (patch: Partial<StarMeetConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleFeatureToggle = (key: keyof StarMeetFeatures) => {
    setConfig((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: !prev.features[key],
      },
    }));
  };

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedLogoDataUrl(reader.result);
        setUploadedLogoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearUploadedLogo = () => {
    setUploadedLogoDataUrl(null);
    setUploadedLogoName(null);
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_CONFIG);
    setUploadedLogoDataUrl(null);
    setUploadedLogoName(null);
    setCliState(createInitialCliState(DEFAULT_CONFIG));
  };

  const handleRunCliCommand = (cmd: string) => {
    const { nextState, patchConfig } = executeCliCommand(cliState, cmd, config);
    setCliState(nextState);
    if (patchConfig) {
      setConfig((prev) => ({ ...prev, ...patchConfig }));
    }
  };

  const handleNavigate = (view: TopView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const handleOpenAuth = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
    setMobileMenuOpen(false);
  };

  const handleRegister = async (input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<string | null> => {
    const res = await registerLocalUser(portalDb, input);
    if (!res.ok || !res.user) {
      return res.error ?? 'خطا در ثبت‌نام کاربر.';
    }
    setPortalDb(res.db);
    setCurrentUser(res.user);
    setSessionToken(res.sessionToken ?? null);
    setActiveView('panel');
    showNotice(`خوش آمدید ${res.user.fullName}! وارد پنل جلسات شدید.`);
    return null;
  };

  const handleLogin = async (input: {
    email: string;
    password: string;
  }): Promise<string | null> => {
    const res = await loginLocalUser(portalDb, input);
    if (!res.ok || !res.user) {
      return res.error ?? 'ورود ناموفق بود.';
    }
    setPortalDb(res.db);
    setCurrentUser(res.user);
    setSessionToken(res.sessionToken ?? null);
    setActiveView('panel');
    showNotice(`خوش آمدید ${res.user.fullName}!`);
    return null;
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setSessionToken(null);
    setActiveView('landing');
    showNotice('با موفقیت از حساب کاربری خارج شدید.');
  };

  const handleJoinRoom = (payload: { slug: string; title?: string; displayName?: string }) => {
    const cleanDisplayName = (payload.displayName || currentUser?.fullName || 'میزبان جلسه').trim();
    const cleanTitle = (payload.title || payload.slug).trim();
    setPortalDb((prev) => incrementRoomSession(prev, cleanDisplayName, payload.slug));
    setActiveRoom({
      slug: payload.slug,
      title: cleanTitle,
      displayName: cleanDisplayName,
    });
    setRoomMicMuted(false);
    setRoomCamOff(false);
    setRoomScreenShare(false);
    setRoomLinkCopied(false);
  };

  const handleCreateRoom = (input: {
    title: string;
    slug: string;
    lobbyEnabled: boolean;
    hasPasscode: boolean;
    passcodeHint: string;
    maxParticipants: number;
    isPermanent: boolean;
  }): string | null => {
    if (!currentUser) return 'ابتدا وارد حساب کاربری شوید.';
    const res = createLocalRoom(portalDb, currentUser, input);
    if (!res.ok) return res.error ?? 'خطا در ساخت اتاق.';
    setPortalDb(res.db);
    showNotice(`اتاق «${res.room?.title}» در دیتابیس محلی ذخیره شد.`);
    return null;
  };

  const handleToggleRoomLobby = (roomId: string) => {
    if (!currentUser) return;
    setPortalDb((prev) => toggleRoomLobby(prev, currentUser, roomId));
  };

  const handleDeleteRoom = (roomId: string) => {
    if (!currentUser) return;
    setPortalDb((prev) => deleteLocalRoom(prev, currentUser, roomId));
  };

  const handleCreateMeeting = (input: {
    title: string;
    roomSlug: string;
    date: string;
    time: string;
    durationMinutes: number;
    notes: string;
  }): string | null => {
    if (!currentUser) return 'ابتدا وارد حساب کاربری شوید.';
    const res = createLocalMeeting(portalDb, currentUser, input);
    if (!res.ok) return res.error ?? 'خطا در ثبت جلسه.';
    setPortalDb(res.db);
    showNotice(`جلسه «${res.meeting?.title}» زمان‌بندی شد.`);
    return null;
  };

  const handleUpdateMeetingStatus = (meetingId: string, status: MeetingStatus) => {
    if (!currentUser) return;
    setPortalDb((prev) => updateMeetingStatus(prev, currentUser, meetingId, status));
  };

  const handleDeleteMeeting = (meetingId: string) => {
    if (!currentUser) return;
    setPortalDb((prev) => deleteLocalMeeting(prev, currentUser, meetingId));
  };

  const handleAdminCreateUser = async (input: {
    fullName: string;
    email: string;
    password: string;
    role: PortalUserRole;
  }): Promise<string | null> => {
    if (!currentUser || currentUser.role !== 'admin') {
      return 'فقط مدیر کل اجازه ساخت حساب کاربری جدید را دارد.';
    }
    const res = await registerLocalUser(portalDb, input, currentUser.fullName);
    if (!res.ok) return res.error ?? 'خطا در افزودن کاربر.';
    setPortalDb(res.db);
    showNotice(`کاربر «${input.fullName}» به دیتابیس محلی اضافه شد.`);
    return null;
  };

  const handleUpdateUser = (
    userId: string,
    patch: { role?: PortalUserRole; active?: boolean },
  ): string | null => {
    if (!currentUser) return 'دسترسی غیرمجاز.';
    const res = updateUserRoleOrStatus(portalDb, currentUser, userId, patch);
    if (!res.ok) return res.error ?? 'خطا در ویرایش کاربر.';
    setPortalDb(res.db);
    return null;
  };

  const handleDeleteUser = (userId: string): string | null => {
    if (!currentUser) return 'دسترسی غیرمجاز.';
    const res = deleteLocalUser(portalDb, currentUser, userId);
    if (!res.ok) return res.error ?? 'خطا در حذف کاربر.';
    setPortalDb(res.db);
    return null;
  };

  const handleUpdateAvatar = (avatarDataUrl: string | null): string | null => {
    if (!currentUser) return 'ابتدا وارد حساب کاربری شوید.';
    const res = updateLocalUserAvatar(portalDb, currentUser, avatarDataUrl);
    if (!res.ok || !res.user) return res.error ?? 'خطا در ذخیره عکس پروفایل.';
    setPortalDb(res.db);
    setCurrentUser(res.user);
    showNotice(avatarDataUrl ? 'عکس پروفایل ذخیره شد و در جلسات نمایش داده می‌شود.' : 'عکس پروفایل حذف شد.');
    return null;
  };

  const handleExportLocalDb = () => {
    const actorName = currentUser?.fullName ?? 'admin';
    const updatedDb = recordLocalDbBackup(portalDb, actorName);
    setPortalDb(updatedDb);

    // Strip password hashes & salts from exported JSON backup metadata preview if desired,
    // or keep sanitized backup snapshot
    const safeSnapshot = {
      ...updatedDb,
      users: updatedDb.users.map(({ passwordHash: _h, passwordSalt: _s, ...pub }) => pub),
    };
    const blob = new Blob([JSON.stringify(safeSnapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `starmeet-local-db-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showNotice('نسخه پشتیبان JSON از دیتابیس محلی دانلود شد.');
  };

  const handleDownloadZip = () => {
    if (isInvalid) {
      setActiveView('studio');
      setStudioTab('configurator');
      showNotice('ابتدا خطاهای فرم پیکربندی را برطرف کنید.');
      return;
    }

    const entries: ZipEntryInput[] = repoFiles.map((file) => ({
      path: `${config.repoName}/${file.path}`,
      content: file.content,
      executable: file.executable,
    }));

    for (const asset of logoAssets) {
      const bytes = dataUrlToUint8Array(asset.dataUrl);
      if (bytes) {
        entries.push({
          path: `${config.repoName}/${asset.spec.repoPath}`,
          content: bytes,
        });
      }
    }

    const zipBytes = buildZipArchive(entries);
    const blob = new Blob([zipBytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${config.repoName}-repo.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showNotice(`فایل ${config.repoName}-repo.zip با ${entries.length} فایل دانلود شد.`);
  };

  const activeRoomInviteLink = activeRoom ? `${meetBaseUrl}/${encodeURIComponent(activeRoom.slug)}` : '';
  const activeRoomSyncedJitsiUrl = useMemo(() => {
    if (!activeRoom) return '';
    const hashParts = [
      `userInfo.displayName=${encodeURIComponent(JSON.stringify(activeRoom.displayName))}`,
      `config.subject=${encodeURIComponent(JSON.stringify(activeRoom.title))}`,
      'config.prejoinConfig.enabled=true',
    ];
    if (currentUser?.email) {
      hashParts.push(`userInfo.email=${encodeURIComponent(JSON.stringify(currentUser.email))}`);
    }
    if (currentUser?.avatarDataUrl) {
      const avatarRemoteUrl = `${meetBaseUrl}/images/avatars/${encodeURIComponent(currentUser.id)}.jpg`;
      hashParts.push(`userInfo.avatarURL=${encodeURIComponent(JSON.stringify(avatarRemoteUrl))}`);
    }
    return `${activeRoomInviteLink}#${hashParts.join('&')}`;
  }, [activeRoom, activeRoomInviteLink, currentUser, meetBaseUrl]);

  const handleCopyActiveRoomLink = async () => {
    if (!activeRoomInviteLink) return;
    try {
      await navigator.clipboard.writeText(activeRoomInviteLink);
      setRoomLinkCopied(true);
      setTimeout(() => setRoomLinkCopied(false), 1800);
    } catch {
      setRoomLinkCopied(false);
    }
  };

  return (
    <div className="min-h-screen nb-canvas text-[#111111] flex flex-col">
      {/* Strict 3-Zone Neo-Brutalism Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-white border-b-2 border-[#111111]">
        <div className="max-w-[1320px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark + Live Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label="باز کردن منو"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 bg-white border-2 border-[#111111] rounded-md cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('landing')}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            >
              {brandLogoUrl ? (
                <img
                  src={brandLogoUrl}
                  alt={`لوگوی ${displayBrandName}`}
                  referrerPolicy="no-referrer"
                  data-testid="topbar-brand-logo"
                  className="w-8 h-8 rounded-md border-2 border-[#111111] object-contain bg-white shrink-0"
                />
              ) : (
                <span
                  className="w-8 h-8 rounded-md border-2 border-[#111111] flex items-center justify-center text-sm font-black shrink-0"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                  aria-hidden="true"
                >
                  {displayBrandName.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span
                data-testid="topbar-brand-name"
                className="text-lg font-black tracking-tight text-[#111111] whitespace-nowrap"
              >
                {displayBrandName}
              </span>
            </button>
          </div>

          {/* Zone 2: 4 Single-Line Text Navigation Links */}
          <nav
            aria-label="ناوبری اصلی"
            className="hidden lg:flex items-center gap-7"
          >
            {TOP_NAV_LINKS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`nav-${item.id}`}
                  className={`text-sm whitespace-nowrap shrink-0 pb-1 transition-colors cursor-pointer ${
                    isActive
                      ? 'font-black text-[#111111] border-b-2 border-[#111111]'
                      : 'font-semibold text-[#525252] hover:text-[#111111]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action Button */}
          <div className="flex items-center shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={() => handleNavigate('panel')}
                data-testid="topbar-user-cta"
                className="nb-btn bg-[#A7F3D0] text-[#111111] px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentUser.avatarDataUrl ? (
                  <img
                    src={currentUser.avatarDataUrl}
                    alt={currentUser.fullName}
                    data-testid="topbar-user-avatar"
                    className="w-6 h-6 rounded-md border-2 border-[#111111] object-cover shrink-0 bg-white"
                  />
                ) : (
                  <span
                    className="w-6 h-6 rounded-md border-2 border-[#111111] bg-[#FFE600] flex items-center justify-center text-[11px] font-black shrink-0"
                    aria-hidden="true"
                  >
                    {currentUser.fullName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>{currentUser.fullName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenAuth('login')}
                data-testid="topbar-auth-cta"
                className="nb-btn bg-[#FFE600] text-[#111111] px-4 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                ورود / ثبت‌نام
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b-2 border-[#111111] px-4 py-3 space-y-2">
          {TOP_NAV_LINKS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full text-right px-3.5 py-2.5 text-sm font-extrabold rounded-md border-2 cursor-pointer ${
                  isActive
                    ? 'bg-[#FFE600] border-[#111111] text-[#111111]'
                    : 'bg-[#FAF7F0] border-transparent text-[#262626]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Ephemeral Status Toast Bar (only when an action occurred) */}
      {notice && (
        <div
          role="status"
          className="bg-[#A7F3D0] border-b-2 border-[#111111] px-4 sm:px-6 py-2.5 text-xs font-extrabold text-[#111111]"
        >
          <div className="max-w-[1320px] mx-auto flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        </div>
      )}

      {/* Main Active View */}
      <main className="flex-1 w-full">
        {activeView === 'landing' && (
          <PortalLandingView
            config={config}
            brandLogoUrl={brandLogoUrl}
            currentUser={currentUser}
            onOpenAuth={handleOpenAuth}
            onOpenPanel={() => handleNavigate('panel')}
            onJoinRoom={handleJoinRoom}
          />
        )}

        {activeView === 'panel' && (
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
            {currentUser ? (
              <PortalDashboardView
                config={config}
                db={portalDb}
                currentUser={currentUser}
                onLogout={handleLogout}
                onConfigChange={handleConfigChange}
                onJoinRoom={handleJoinRoom}
                onCreateRoom={handleCreateRoom}
                onToggleRoomLobby={handleToggleRoomLobby}
                onDeleteRoom={handleDeleteRoom}
                onCreateMeeting={handleCreateMeeting}
                onUpdateMeetingStatus={handleUpdateMeetingStatus}
                onDeleteMeeting={handleDeleteMeeting}
                onAdminCreateUser={handleAdminCreateUser}
                onUpdateUser={handleUpdateUser}
                onDeleteUser={handleDeleteUser}
                onUpdateAvatar={handleUpdateAvatar}
                onExportLocalDb={handleExportLocalDb}
                onOpenStudio={() => handleNavigate('studio')}
              />
            ) : (
              <section className="max-w-xl mx-auto my-8 nb-card bg-white p-7 sm:p-9 space-y-5 text-center">
                <div className="w-12 h-12 mx-auto bg-[#FFE600] border-2 border-[#111111] rounded-md flex items-center justify-center">
                  <Lock className="w-6 h-6 text-[#111111]" aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-black text-[#111111]">
                  ورود به پنل جلسات و اتاق‌های شما
                </h1>
                <p className="text-sm font-medium text-[#525252] leading-7">
                  برای ساخت اتاق‌های دائمی، زمان‌بندی جلسات، ارسال دعوت‌نامه و همگام‌سازی خودکار نام شما در تماس‌های ویدیویی، وارد حساب کاربری خود شوید یا رایگان ثبت‌نام کنید.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('register')}
                    className="nb-btn bg-[#FFE600] text-[#111111] px-5 py-3 text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>ثبت‌نام رایگان</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('login')}
                    className="nb-btn bg-white text-[#111111] px-5 py-3 text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    ورود به حساب کاربری
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {activeView === 'studio' && (
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
            {/* Neo-Brutalist Studio Toolbar */}
            <section className="nb-card bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {STUDIO_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = studioTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudioTab(tab.id)}
                      data-testid={`studio-tab-${tab.id}`}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold rounded-md border-2 border-[#111111] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#111111] text-white'
                          : 'bg-[#FAF7F0] text-[#111111] hover:bg-[#FFE600]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {tab.label}
                        {tab.id === 'repo' ? ` (${repoFiles.length})` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleDownloadZip}
                className="nb-btn bg-[#FFE600] text-[#111111] px-4 py-2 text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>دانلود ریپازیتوری (ZIP)</span>
              </button>
            </section>

            {studioTab === 'configurator' && (
              <ConfiguratorView
                config={config}
                errors={errors}
                uploadedLogoName={uploadedLogoName}
                logoAssets={logoAssets}
                logoWarning={logoWarning}
                onChange={handleConfigChange}
                onFeatureToggle={handleFeatureToggle}
                onLogoUpload={handleLogoUpload}
                onClearUploadedLogo={handleClearUploadedLogo}
                onResetDefaults={handleResetDefaults}
              />
            )}

            {studioTab === 'repo' && (
              <RepoExplorerView
                files={repoFiles}
                config={config}
                selectedPath={selectedRepoPath}
                logoPreviewUrl={brandLogoUrl}
                onSelectPath={setSelectedRepoPath}
                onDownloadZip={handleDownloadZip}
              />
            )}

            {studioTab === 'logo' && (
              <LogoResizerView
                config={config}
                uploadedLogoName={uploadedLogoName}
                logoAssets={logoAssets}
                logoWarning={logoWarning}
                onChange={handleConfigChange}
                onLogoUpload={handleLogoUpload}
                onClearUploadedLogo={handleClearUploadedLogo}
                onDownloadZip={handleDownloadZip}
              />
            )}
          </div>
        )}

        {activeView === 'cli' && (
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
            <CliSimulatorView cliState={cliState} onRunCommand={handleRunCliCommand} />
          </div>
        )}
      </main>

      {/* Local Auth Modal (Sign Up / Login) */}
      <PortalAuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        config={config}
        onClose={() => setAuthModalOpen(false)}
        onRegister={handleRegister}
        onLogin={handleLogin}
      />

      {/* Interactive Live Room Preview Modal — Neo-Brutalism Jitsi Meet Theme */}
      {activeRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111111]/75"
          role="dialog"
          aria-modal="true"
          aria-label="پیش‌نمایش اتاق جلسه ویدیویی"
          data-testid="live-room-modal"
        >
          <div className="w-full max-w-2xl nb-card rounded-xl bg-[#FAF7F0] text-[#111111] overflow-hidden">
            {/* Neo-Brutalist Jitsi Top Subject Bar */}
            <div className="px-5 py-3.5 bg-[#FFE600] text-[#111111] border-b-2 border-[#111111] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-7 h-7 rounded-md border-2 border-[#111111] flex items-center justify-center text-xs font-black shrink-0"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                  aria-hidden="true"
                >
                  {displayBrandName.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div
                    className="text-sm font-black truncate"
                    data-testid="room-modal-subject"
                  >
                    {activeRoom.title}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-900 truncate" dir="ltr">
                    {activeRoomInviteLink}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyActiveRoomLink}
                  className="nb-btn bg-white text-[#111111] px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {roomLinkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{roomLinkCopied ? 'لینک کپی شد' : 'کپی لینک دعوت'}</span>
                </button>
                <button
                  type="button"
                  aria-label="بستن اتاق"
                  onClick={() => setActiveRoom(null)}
                  className="p-1.5 bg-white border-2 border-[#111111] rounded-md text-[#111111] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Neo-Brutalist Dotted Video Stage */}
            <div className="p-6 nb-canvas space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border-2 border-[#111111] bg-white p-6 shadow-[4px_4px_0_#FFE600] flex flex-col items-center justify-center min-h-[190px] text-center">
                  <div
                    className="w-16 h-16 rounded-xl border-2 border-[#111111] overflow-hidden flex items-center justify-center text-lg font-black mb-3 shadow-[2px_2px_0_#111111]"
                    style={{
                      backgroundColor: roomCamOff ? '#E5E7EB' : palette.base,
                      color: roomCamOff ? '#111111' : palette.textOnPrimary,
                    }}
                  >
                    {currentUser?.avatarDataUrl ? (
                      <img
                        src={currentUser.avatarDataUrl}
                        alt={activeRoom.displayName}
                        data-testid="room-modal-avatar-img"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      activeRoom.displayName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div
                    className="text-sm font-black text-[#111111]"
                    data-testid="room-modal-display-name"
                  >
                    {activeRoom.displayName}
                  </div>
                  <div className="text-xs font-bold text-neutral-600 mt-1">
                    {roomCamOff ? 'دوربین خاموش است' : 'دوربین فعال — کیفیت HD'}
                  </div>
                </div>

                <div className="rounded-xl border-2 border-[#111111] bg-white p-6 shadow-[4px_4px_0_#111111] flex flex-col items-center justify-center min-h-[190px] text-center">
                  <div className="w-14 h-14 rounded-lg border-2 border-[#111111] bg-[#A7F3D0] text-[#111111] flex items-center justify-center text-lg font-black mb-3">
                    {roomScreenShare ? <MonitorUp className="w-6 h-6" aria-hidden="true" /> : 'S'}
                  </div>
                  <div className="text-sm font-black text-[#111111]">
                    {roomScreenShare ? 'در حال اشتراک‌گذاری صفحه‌نمایش' : 'منتظر پیوستن شرکت‌کنندگان'}
                  </div>
                  <div className="text-xs font-mono text-neutral-600 mt-1" dir="ltr">
                    /{activeRoom.slug}
                  </div>
                </div>
              </div>

              {/* Synced Jitsi Hash Link Strip */}
              <div className="bg-white border-2 border-[#111111] rounded-lg px-3.5 py-2.5 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-extrabold text-neutral-900 whitespace-nowrap">
                  همگام‌سازی خودکار نام و موضوع با Jitsi:
                </span>
                <code className="font-mono text-neutral-700 truncate" dir="ltr" data-testid="room-modal-synced-url">
                  {activeRoomSyncedJitsiUrl}
                </code>
              </div>

              {/* Neo-Brutalist Floating Jitsi Toolbox */}
              <div className="bg-white border-2 border-[#111111] rounded-xl p-3 shadow-[4px_4px_0_#111111] flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setRoomMicMuted((v) => !v)}
                  className={`nb-btn px-4 py-2 text-xs font-extrabold rounded-lg inline-flex items-center gap-2 cursor-pointer ${
                    roomMicMuted ? 'bg-[#FCA5A5] text-[#111111]' : 'bg-[#FAF7F0] text-[#111111]'
                  }`}
                >
                  {roomMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{roomMicMuted ? 'میکروفون قطع' : 'میکروفون روشن'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRoomCamOff((v) => !v)}
                  className={`nb-btn px-4 py-2 text-xs font-extrabold rounded-lg inline-flex items-center gap-2 cursor-pointer ${
                    roomCamOff ? 'bg-[#FCA5A5] text-[#111111]' : 'bg-[#FAF7F0] text-[#111111]'
                  }`}
                >
                  {roomCamOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                  <span>{roomCamOff ? 'دوربین خاموش' : 'دوربین روشن'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRoomScreenShare((v) => !v)}
                  className={`nb-btn px-4 py-2 text-xs font-extrabold rounded-lg inline-flex items-center gap-2 cursor-pointer ${
                    roomScreenShare ? 'bg-[#A7F3D0] text-[#111111]' : 'bg-[#FAF7F0] text-[#111111]'
                  }`}
                >
                  <MonitorUp className="w-4 h-4" />
                  <span>{roomScreenShare ? 'توقف اشتراک صفحه' : 'اشتراک صفحه'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveRoom(null)}
                  className="nb-btn px-4 py-2 text-xs font-extrabold rounded-lg bg-[#EF4444] text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>خروج از جلسه</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
