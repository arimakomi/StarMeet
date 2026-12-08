import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  Mic,
  MicOff,
  Shuffle,
  Sliders,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { deriveBrandPalette } from '../lib/colorUtils';
import {
  generateRandomRoomSlug,
  sanitizeRoomSlug,
  type PublicPortalUser,
} from '../lib/localPortalDb';
import { getPublicMeetUrl } from '../lib/repoGenerator';
import type { LocalPortalDbState, StarMeetConfig } from '../lib/types';

interface PortalLandingViewProps {
  config: StarMeetConfig;
  brandLogoUrl: string | null;
  db: LocalPortalDbState;
  currentUser: PublicPortalUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenPanel: () => void;
  onOpenStudio: () => void;
  onJoinRoom: (slug: string) => void;
}

export function PortalLandingView({
  config,
  brandLogoUrl,
  db,
  currentUser,
  onOpenAuth,
  onOpenPanel,
  onOpenStudio,
  onJoinRoom,
}: PortalLandingViewProps) {
  const [roomName, setRoomName] = useState('weekly-design-sync');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<'install' | 'update' | 'link' | null>(null);

  const displayBrandName = config.appName.trim() || 'StarMeet';
  const palette = deriveBrandPalette(config.primaryColor);
  const meetUrl = getPublicMeetUrl(config);
  const slug = sanitizeRoomSlug(roomName);
  const fullRoomLink = `${meetUrl.replace(/\/+$/, '')}/${slug}`;
  const repoFull = `${config.repoOwner}/${config.repoName}`;
  const installCmd = `curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/install.sh | sudo bash`;
  const updateCmd = `curl -fsSL https://raw.githubusercontent.com/${repoFull}/main/upgrade.sh | sudo bash`;

  const handleCopy = async (kind: 'install' | 'update' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(kind);
      setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      setCopiedCmd(null);
    }
  };

  const handleLaunchRoom = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(slug);
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Hero Split — 2-Column Balanced Neo-Brutalist Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Primary Value Proposition & Instant Room Launcher */}
        <div className="lg:col-span-7 nb-card rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-neutral-700">
              <span>{displayBrandName}</span>
              <span aria-hidden="true">·</span>
              <span>خودمیزبان روی سرور شخصی</span>
              <span aria-hidden="true">·</span>
              <span>دیتابیس محلی SQLite</span>
            </div>

            <h1
              className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.2] text-neutral-950"
              style={{ textWrap: 'balance' }}
            >
              جلسات ویدیویی اختصاصی، سریع و ۱۰۰٪ محلی روی سرور خودتان
            </h1>

            <p className="text-sm sm:text-base text-neutral-700 leading-relaxed max-w-2xl">
              {config.welcomeSubtitle ||
                'پلتفرم امن جلسات ویدیویی با ثبت‌نام و ورود محلی، پنل مدیریت اتاق‌ها و زمان‌بندی، بدون وابستگی به سرویس‌های ابری خارجی.'}
            </p>
          </div>

          {/* Instant Room Creator / Launcher */}
          <form
            onSubmit={handleLaunchRoom}
            className="p-4 sm:p-5 bg-[#FAF7F0] border-2 border-[#111111] rounded-lg space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="landing-room-input" className="text-xs font-bold text-neutral-900">
                ساخت یا ورود فوری به اتاق جلسه
              </label>
              <button
                type="button"
                onClick={() => setRoomName(generateRandomRoomSlug())}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                نام تصادفی
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch gap-2.5">
              <input
                id="landing-room-input"
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="مثلاً weekly-design-sync"
                dir="ltr"
                className="nb-input flex-1 px-3.5 py-2.5 rounded-lg text-sm font-mono text-neutral-950"
              />
              <button
                type="submit"
                className="nb-btn px-5 py-2.5 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
              >
                شروع یا ورود به جلسه
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-neutral-700">
              <span className="font-mono truncate max-w-[75%]" dir="ltr">
                {fullRoomLink}
              </span>
              <button
                type="button"
                onClick={() => handleCopy('link', fullRoomLink)}
                className="inline-flex items-center gap-1 font-bold text-neutral-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedCmd === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    لینک کپی شد
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    کپی لینک دعوت
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Primary Decision Actions (1 dominant yellow CTA + 1 quiet secondary) */}
          <div className="flex flex-wrap items-center gap-3">
            {currentUser ? (
              <button
                type="button"
                onClick={onOpenPanel}
                data-testid="landing-primary-cta"
                className="nb-btn bg-[#FFE600] text-neutral-950 px-6 py-3 rounded-lg text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ورود به پنل کامل ({currentUser.fullName})</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth(db.users.length === 0 ? 'register' : 'login')}
                  data-testid="landing-primary-cta"
                  className="nb-btn bg-[#FFE600] text-neutral-950 px-6 py-3 rounded-lg text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>
                    {db.users.length === 0 ? 'ساخت حساب مدیر و ورود به پنل' : 'ورود / ثبت‌نام در پنل'}
                  </span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="nb-btn bg-white text-neutral-950 px-5 py-3 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ثبت‌نام سریع
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right Neo-Brutalist Live Interactive Stage Showcase */}
        <div className="lg:col-span-5 nb-card rounded-xl p-6 bg-[#A7F3D0] flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {brandLogoUrl ? (
                <img
                  src={brandLogoUrl}
                  alt={`لوگوی ${displayBrandName}`}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg border-2 border-[#111111] bg-white object-contain p-0.5 shrink-0"
                />
              ) : (
                <span
                  className="w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center font-extrabold text-sm shrink-0"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                  aria-hidden="true"
                >
                  {displayBrandName.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-neutral-950 truncate">{displayBrandName}</div>
                <div className="text-xs font-mono text-neutral-800 truncate" dir="ltr">
                  /{slug}
                </div>
              </div>
            </div>
            <span className="text-xs font-bold font-mono text-neutral-950 tabular-nums" dir="ltr">
              :{config.httpsPort}
            </span>
          </div>

          {/* Interactive Video Tiles Preview */}
          <div className="bg-neutral-950 border-2 border-[#111111] rounded-lg p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border-2 border-neutral-700 bg-neutral-900 p-4 flex flex-col items-center justify-center min-h-[124px]">
                <div
                  className="w-12 h-12 rounded-lg border-2 border-white flex items-center justify-center font-extrabold text-sm"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                >
                  {camOff ? 'خاموش' : 'میزبان'}
                </div>
                <span className="text-xs font-semibold text-neutral-100 mt-2.5">
                  {currentUser ? currentUser.fullName : 'شما (میزبان)'}
                </span>
              </div>

              <div className="rounded-lg border-2 border-neutral-700 bg-neutral-900 p-4 flex flex-col items-center justify-center min-h-[124px]">
                <div className="w-12 h-12 rounded-lg border-2 border-[#111111] bg-[#FFE600] text-neutral-950 flex items-center justify-center font-extrabold text-sm">
                  س
                </div>
                <span className="text-xs font-semibold text-neutral-100 mt-2.5">سارا کریمی</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={micMuted ? 'وصل کردن میکروفون' : 'قطع کردن میکروفون'}
                  onClick={() => setMicMuted((v) => !v)}
                  className={`w-10 h-10 rounded-lg border-2 border-white flex items-center justify-center cursor-pointer transition-colors ${
                    micMuted ? 'bg-red-600 text-white' : 'bg-neutral-800 text-white hover:bg-neutral-700'
                  }`}
                >
                  {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  aria-label={camOff ? 'روشن کردن دوربین' : 'خاموش کردن دوربین'}
                  onClick={() => setCamOff((v) => !v)}
                  className={`w-10 h-10 rounded-lg border-2 border-white flex items-center justify-center cursor-pointer transition-colors ${
                    camOff ? 'bg-red-600 text-white' : 'bg-neutral-800 text-white hover:bg-neutral-700'
                  }`}
                >
                  {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                </button>
              </div>

              <div className="text-xs font-mono text-neutral-300 tabular-nums">
                {config.features.enableLobby ? 'Lobby ON' : 'Open Room'} · HD
              </div>
            </div>
          </div>

          {/* Live Local DB Snapshot Footer */}
          <div className="bg-white border-2 border-[#111111] rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-neutral-950">
              <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>دیتابیس محلی SQLite فعال</span>
            </div>
            <div className="flex items-center gap-2 text-neutral-700 tabular-nums font-semibold">
              <span>{db.rooms.length} اتاق</span>
              <span aria-hidden="true">·</span>
              <span>{db.users.length} کاربر</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Full-Width Proof & Spec Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nb-card-sm rounded-xl p-5">
          <div className="text-xs font-bold text-neutral-600">موتور دیتابیس محلی</div>
          <div className="text-lg font-extrabold text-neutral-950 mt-1.5">SQLite داخلی</div>
          <div className="text-xs font-mono text-neutral-600 mt-1 truncate" dir="ltr">
            /opt/starmeet/data/starmeet.db
          </div>
        </div>

        <div className="nb-card-sm rounded-xl p-5">
          <div className="text-xs font-bold text-neutral-600">احراز هویت و امنیت</div>
          <div className="text-lg font-extrabold text-neutral-950 mt-1.5">هش Scrypt + Salt</div>
          <div className="text-xs text-neutral-600 mt-1">ثبت‌نام، ورود و سطوح دسترسی محلی</div>
        </div>

        <div className="nb-card-sm rounded-xl p-5">
          <div className="text-xs font-bold text-neutral-600">اتاق‌ها و زمان‌بندی</div>
          <div className="text-lg font-extrabold text-neutral-950 mt-1.5 tabular-nums">
            {db.rooms.length} اتاق · {db.meetings.length} جلسه
          </div>
          <div className="text-xs text-neutral-600 mt-1">لابی، لینک دعوت و تاریخچه جلسات</div>
        </div>

        <div className="nb-card-sm rounded-xl p-5">
          <div className="text-xs font-bold text-neutral-600">استقرار و آپدیت</div>
          <div className="text-lg font-extrabold text-neutral-950 mt-1.5">نصب خودکار با CLI</div>
          <div className="text-xs font-mono text-neutral-600 mt-1" dir="ltr">
            install.sh · update.sh
          </div>
        </div>
      </section>

      {/* Asymmetric Capabilities Bento Grid (Editorial Numbered Blocks) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-neutral-950 tracking-tight">
              امکانات کامل پورتال و پنل مدیریت
            </h2>
            <p className="text-sm text-neutral-700 mt-1">
              همه ابزارهای برگزاری جلسه، مدیریت اعضا و نگهداری دیتابیس محلی در یک محیط یکپارچه
            </p>
          </div>
          <button
            type="button"
            onClick={currentUser ? onOpenPanel : () => onOpenAuth('register')}
            className="nb-btn bg-white text-neutral-950 px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            {currentUser ? 'مدیریت اتاق‌ها در پنل' : 'ایجاد حساب کاربری'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <article className="lg:col-span-2 nb-card rounded-xl p-6 bg-white flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-extrabold text-neutral-600">۰۱. احراز هویت و کنترل دسترسی</div>
              <h3 className="text-xl font-extrabold text-neutral-950 mt-1.5">
                ثبت‌نام، ورود و تعریف نقش‌های مدیر، میزبان و عضو
              </h3>
              <p className="text-sm text-neutral-700 leading-relaxed mt-2">
                اولین کاربری که پس از نصب ثبت‌نام کند به صورت خودکار مدیر کل (Admin) می‌شود. مدیر می‌تواند کاربران جدید اضافه کند، نقش میزبان (Moderator) بدهد یا دسترسی حساب‌ها را غیرفعال کند و همه اطلاعات به صورت امن در فایل SQLite محلی ذخیره می‌شوند.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-neutral-800 pt-3 border-t-2 border-neutral-200">
              <span>تایید رمز با Timing-Safe</span>
              <span aria-hidden="true">·</span>
              <span>کوئری‌های پارامتریک SQL</span>
              <span aria-hidden="true">·</span>
              <span>بدون سرویس ابری خارجی</span>
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-[#DDD6FE] flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-extrabold text-neutral-800">۰۲. اتاق‌های دائمی و لابی</div>
              <h3 className="text-xl font-extrabold text-neutral-950 mt-1.5">
                ساخت اتاق با لینک اختصاصی و قفل رمزدار
              </h3>
              <p className="text-sm text-neutral-900 leading-relaxed mt-2">
                برای هر تیم یا کلاس اتاق دائمی بسازید، اتاق انتظار (Lobby) را روشن یا خاموش کنید و لینک دعوت آماده را با یک کلیک به اشتراک بگذارید.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-950 pt-3 border-t-2 border-[#111111]/20">
              متصل مستقیم به سرور Jitsi Meet شما
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-[#FFE600] flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-extrabold text-neutral-900">۰۳. زمان‌بندی و تاریخچه</div>
              <h3 className="text-xl font-extrabold text-neutral-950 mt-1.5">
                تقویم جلسات و ثبت گزارش تمام فعالیت‌ها
              </h3>
              <p className="text-sm text-neutral-900 leading-relaxed mt-2">
                جلسات آینده را با تاریخ، ساعت، مدت و یادداشت ثبت کنید و لاگ کامل ورودها، ساخت اتاق‌ها و بکاپ‌های دیتابیس را رصد نمایید.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-950 pt-3 border-t-2 border-[#111111]/20">
              خروجی بکاپ محلی با یک کلیک
            </div>
          </article>

          <article className="lg:col-span-2 nb-card rounded-xl p-6 bg-white flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-extrabold text-neutral-600">۰۴. نصب و آپدیت خودکار دیتابیس روی سرور</div>
              <h3 className="text-xl font-extrabold text-neutral-950 mt-1.5">
                راه‌اندازی خودکار پورتال و SQLite هم در نصب تازه و هم در آپدیت
              </h3>
              <p className="text-sm text-neutral-700 leading-relaxed mt-2">
                اسکریپت‌های <span className="font-mono font-bold">install.sh</span> و{' '}
                <span className="font-mono font-bold">update.sh</span> به صورت خودکار سرویس پورتال را بدون نیاز به دانلود پکیج‌های npm (با SQLite داخلی Node 22) بالا می‌آورند و دیتابیس محلی را در مسیر{' '}
                <span className="font-mono font-bold">/opt/starmeet/data/starmeet.db</span> می‌سازند یا مهاجرت می‌دهند.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <div className="p-3 bg-neutral-950 text-neutral-100 rounded-lg border-2 border-[#111111] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#FFE600]">نصب تازه (پورتال + دیتابیس + Jitsi)</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('install', installCmd)}
                    className="text-[11px] font-bold text-white hover:underline cursor-pointer"
                  >
                    {copiedCmd === 'install' ? 'کپی شد' : 'کپی دستور'}
                  </button>
                </div>
                <code className="block text-[11px] font-mono break-all text-neutral-200" dir="ltr">
                  {installCmd}
                </code>
              </div>

              <div className="p-3 bg-neutral-950 text-neutral-100 rounded-lg border-2 border-[#111111] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#A7F3D0]">آپدیت نسخه‌های قدیمی + نصب دیتابیس</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('update', updateCmd)}
                    className="text-[11px] font-bold text-white hover:underline cursor-pointer"
                  >
                    {copiedCmd === 'update' ? 'کپی شد' : 'کپی دستور'}
                  </button>
                </div>
                <code className="block text-[11px] font-mono break-all text-neutral-200" dir="ltr">
                  {updateCmd}
                </code>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="pt-6 border-t-2 border-[#111111] flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-700">
        <div className="flex items-center gap-2 font-extrabold text-neutral-950">
          <span>{displayBrandName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono font-medium" dir="ltr">
            github.com/{repoFull}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex items-center gap-1.5 font-bold text-neutral-950 hover:underline cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            تنظیمات ریپازیتوری و دانلود ZIP
          </button>
          <span>۱۰۰٪ محلی و متن‌باز (MIT)</span>
        </div>
      </footer>
    </div>
  );
}
