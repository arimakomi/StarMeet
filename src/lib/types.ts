export type JitsiThemeMode = 'dark' | 'light';
export type DefaultLanguage = 'fa' | 'en';
export type SslMode = 'self-signed' | 'letsencrypt' | 'reverse-proxy';
export type LogoFitMode = 'contain' | 'padded-badge' | 'cover';

export interface StarMeetFeatures {
  enableAuth: boolean;
  enableLobby: boolean;
  enableRecording: boolean;
  enableFirewallUfw: boolean;
  enableAutoBackup: boolean;
  hideJitsiWatermark: boolean;
  enablePersianRtl: boolean;
  enablePrejoinPage: boolean;
  enableTurnServer: boolean;
}

export interface ProxyPaths {
  portal: string;
  https: string;
  http: string;
  jvb: string;
}

export interface StarMeetConfig {
  repoOwner: string;
  repoName: string;
  appName: string;
  welcomeSubtitle: string;
  logoUrl: string;
  logoFitMode: LogoFitMode;
  primaryColor: string;
  themeMode: JitsiThemeMode;
  defaultLanguage: DefaultLanguage;
  domain: string;
  httpPort: number;
  httpsPort: number;
  jvbPort: number;
  portalPort: number;
  sslMode: SslMode;
  proxyPaths?: ProxyPaths;
  adminEmail: string;
  timezone: string;
  features: StarMeetFeatures;
}

export interface ValidationErrors {
  appName?: string;
  primaryColor?: string;
  domain?: string;
  httpPort?: string;
  httpsPort?: string;
  jvbPort?: string;
  portalPort?: string;
  logoUrl?: string;
  adminEmail?: string;
}

export type PortalUserRole = 'admin' | 'moderator' | 'member';

export interface PortalUser {
  id: string;
  fullName: string;
  email: string;
  role: PortalUserRole;
  active: boolean;
  avatarDataUrl?: string | null;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface PortalRoom {
  id: string;
  slug: string;
  title: string;
  ownerId: string;
  ownerName: string;
  lobbyEnabled: boolean;
  hasPasscode: boolean;
  passcodeHint: string;
  maxParticipants: number;
  isPermanent: boolean;
  sessionsCount: number;
  createdAt: string;
}

export type MeetingStatus = 'scheduled' | 'live' | 'completed';

export interface PortalMeeting {
  id: string;
  title: string;
  roomSlug: string;
  date: string;
  time: string;
  durationMinutes: number;
  hostName: string;
  ownerId: string;
  notes: string;
  status: MeetingStatus;
  createdAt: string;
}

export interface PortalActivityLog {
  id: string;
  actor: string;
  action: string;
  detail: string;
  category: 'auth' | 'room' | 'meeting' | 'user' | 'db' | 'settings';
  createdAt: string;
}

export interface LocalPortalDbState {
  schemaVersion: number;
  engine: 'SQLite (Local)';
  dbPath: string;
  users: PortalUser[];
  rooms: PortalRoom[];
  meetings: PortalMeeting[];
  logs: PortalActivityLog[];
  lastBackupAt: string | null;
}

export interface RepoFile {
  path: string;
  language: 'bash' | 'yaml' | 'javascript' | 'css' | 'markdown' | 'env' | 'nginx' | 'text';
  description: string;
  executable?: boolean;
  content: string;
}

export interface LogoVariantSpec {
  id: string;
  filename: string;
  repoPath: string;
  label: string;
  purpose: string;
  width: number;
  height: number;
  transparentBg: boolean;
  useBrandBackdrop?: boolean;
}

export interface ColorPreset {
  name: string;
  hex: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { name: 'آبی کوبالت', hex: '#2563EB' },
  { name: 'زمردی', hex: '#059669' },
  { name: 'لاجوردی', hex: '#0284C7' },
  { name: 'یاقوتی', hex: '#E11D48' },
  { name: 'کهربایی', hex: '#D97706' },
  { name: 'فیروزه‌ای', hex: '#0D9488' },
  { name: 'نیلی', hex: '#4F46E5' },
  { name: 'ذغالی', hex: '#334155' },
];

export const LOGO_VARIANTS: LogoVariantSpec[] = [
  {
    id: 'watermark',
    filename: 'watermark.png',
    repoPath: 'branding/assets/watermark.png',
    label: 'واترمارک اتاق جلسه',
    purpose: 'نمایش در گوشه بالای صفحه ویدیو و صفحه خوش‌آمدگویی',
    width: 240,
    height: 80,
    transparentBg: true,
  },
  {
    id: 'favicon',
    filename: 'favicon-48.png',
    repoPath: 'branding/assets/favicon-48.png',
    label: 'آیکون تب مرورگر',
    purpose: 'تبدیل خودکار به favicon.ico چندسایزه (16/32/48)',
    width: 48,
    height: 48,
    transparentBg: true,
  },
  {
    id: 'apple-touch',
    filename: 'apple-touch-icon.png',
    repoPath: 'branding/assets/apple-touch-icon.png',
    label: 'آیکون iOS / Safari',
    purpose: 'ذخیره در صفحه اصلی آیفون و آیپد',
    width: 180,
    height: 180,
    transparentBg: false,
    useBrandBackdrop: true,
  },
  {
    id: 'pwa-192',
    filename: 'logo-192.png',
    repoPath: 'branding/assets/logo-192.png',
    label: 'آیکون PWA استاندارد',
    purpose: 'مانیفست اپلیکیشن وب اندروید و دسکتاپ',
    width: 192,
    height: 192,
    transparentBg: false,
    useBrandBackdrop: true,
  },
  {
    id: 'pwa-512',
    filename: 'logo-512.png',
    repoPath: 'branding/assets/logo-512.png',
    label: 'آیکون اسپلش باکیفیت',
    purpose: 'صفحه بارگذاری و نصب PWA با وضوح بالا',
    width: 512,
    height: 512,
    transparentBg: false,
    useBrandBackdrop: true,
  },
  {
    id: 'og-preview',
    filename: 'og-preview.png',
    repoPath: 'branding/assets/og-preview.png',
    label: 'کارت پیش‌نمایش لینک',
    purpose: 'تصویر اشتراک‌گذاری لینک جلسه در تلگرام، واتساپ و شبکه‌ها',
    width: 600,
    height: 315,
    transparentBg: false,
    useBrandBackdrop: true,
  },
];

export const DEFAULT_CONFIG: StarMeetConfig = {
  repoOwner: 'arimakomi',
  repoName: 'starmeet',
  appName: 'StarMeet',
  welcomeSubtitle: 'پلتفرم امن و اختصاصی جلسات ویدیویی با کیفیت بالا',
  logoUrl: 'https://raw.githubusercontent.com/arimakomi/starmeet/main/assets/default-logo.svg',
  logoFitMode: 'contain',
  primaryColor: '#2563EB',
  themeMode: 'dark',
  defaultLanguage: 'fa',
  domain: 'meet.example.com',
  httpPort: 8080,
  httpsPort: 8443,
  jvbPort: 10000,
  portalPort: 3080,
  sslMode: 'self-signed',
  proxyPaths: {
    portal: '/',
    https: '/meet',
    http: '/http',
    jvb: '/colibri-ws',
  },
  adminEmail: 'admin@example.com',
  timezone: 'Asia/Tehran',
  features: {
    enableAuth: true,
    enableLobby: true,
    enableRecording: false,
    enableFirewallUfw: true,
    enableAutoBackup: true,
    hideJitsiWatermark: true,
    enablePersianRtl: true,
    enablePrejoinPage: true,
    enableTurnServer: false,
  },
};
