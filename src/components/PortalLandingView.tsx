import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  GraduationCap,
  Hand,
  Headphones,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Presentation,
  Shield,
  Shuffle,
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
import type { StarMeetConfig } from '../lib/types';

export interface JoinRoomPayload {
  slug: string;
  title?: string;
  displayName?: string;
}

interface PortalLandingViewProps {
  config: StarMeetConfig;
  brandLogoUrl: string | null;
  currentUser: PublicPortalUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenPanel: () => void;
  onJoinRoom: (payload: JoinRoomPayload) => void;
}

const FAQ_ITEMS = [
  {
    q: 'آیا برای شرکت در جلسه باید برنامه‌ای نصب کنیم؟',
    a: 'خیر. جلسات به‌صورت مستقیم داخل مرورگر گوشی موبایل، تبلت و کامپیوتر اجرا می‌شوند و کافی است مهمان‌ها فقط روی لینک دعوت کلیک کنند.',
  },
  {
    q: 'چطور نام نمایشی و عنوان جلسه در محیط ویدیویی نمایش داده می‌شود؟',
    a: 'هر نامی که در فرم شروع جلسه یا پروفایل حساب کاربری خود ثبت کنید، همراه با موضوع جلسه به‌صورت خودکار به محیط تماس ویدیویی منتقل و روی صفحه جلسه نمایش داده می‌شود.',
  },
  {
    q: 'آیا مهمان‌ها بدون ثبت‌نام می‌توانند وارد اتاق شوند؟',
    a: 'بله. اگر اتاق باز باشد یا شما از اتاق انتظار (Lobby) ورودشان را تأیید کنید، مهمان‌ها تنها با وارد کردن نام خود و بدون نیاز به ساخت حساب کاربری وارد جلسه می‌شوند.',
  },
  {
    q: 'چطور از ورود افراد متفرقه به جلسه جلوگیری کنیم؟',
    a: 'در پنل جلسات می‌توانید برای هر اتاق قابلیت «اتاق انتظار (Lobby)» یا رمز ورود اختصاصی فعال کنید تا هیچ‌کس بدون اجازه میزبان وارد گفتگو نشود.',
  },
  {
    q: 'آیا اشتراک‌گذاری صفحه و چت هم‌زمان در طول جلسه امکان‌پذیر است؟',
    a: 'بله. می‌توانید تمام صفحه یا یک پنجره مشخص را با کیفیت بالا به اشتراک بگذارید، در چت زنده پیام و لینک بفرستید و با دکمه بالا بردن دست نوبت صحبت را مدیریت کنید.',
  },
];

export function PortalLandingView({
  config,
  brandLogoUrl,
  currentUser,
  onOpenAuth,
  onOpenPanel,
  onJoinRoom,
}: PortalLandingViewProps) {
  const [displayNameInput, setDisplayNameInput] = useState(currentUser?.fullName || '');
  const [meetingTitle, setMeetingTitle] = useState('جلسه هفتگی تیم طراحی');
  const [roomCode, setRoomCode] = useState('weekly-design-sync');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  useEffect(() => {
    if (currentUser?.fullName && !displayNameInput.trim()) {
      setDisplayNameInput(currentUser.fullName);
    }
  }, [currentUser, displayNameInput]);

  const displayBrandName = config.appName.trim() || 'StarMeet';
  const palette = deriveBrandPalette(config.primaryColor);
  const meetUrl = getPublicMeetUrl(config);
  const slug = sanitizeRoomSlug(roomCode || meetingTitle);
  const fullRoomLink = `${meetUrl.replace(/\/+$/, '')}/${slug}`;
  const activeDisplayName = displayNameInput.trim() || currentUser?.fullName || 'میزبان جلسه';
  const activeMeetingTitle = meetingTitle.trim() || slug;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullRoomLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleRandomRoom = () => {
    const nextSlug = generateRandomRoomSlug();
    setRoomCode(nextSlug);
    if (!meetingTitle.trim()) {
      setMeetingTitle(`جلسه ${nextSlug}`);
    }
  };

  const handleLaunchRoom = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom({
      slug,
      title: activeMeetingTitle,
      displayName: activeDisplayName,
    });
  };

  const scrollToLauncher = () => {
    const el = document.getElementById('hero-room-launcher');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const titleInput = document.getElementById('landing-meeting-title');
      if (titleInput instanceof HTMLInputElement) {
        titleInput.focus();
      }
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-8 pb-16 space-y-16" data-testid="end-user-landing">
      {/* SECTION 1: HERO & INSTANT VIDEO MEETING LAUNCHER */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
        {/* Left Hero Column */}
        <div className="lg:col-span-7 nb-card rounded-xl p-6 sm:p-9 bg-white flex flex-col justify-between gap-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-extrabold text-neutral-700">
              <span>{displayBrandName}</span>
              <span aria-hidden="true">·</span>
              <span>تماس تصویری HD بدون محدودیت زمان</span>
              <span aria-hidden="true">·</span>
              <span>مستقیم در مرورگر بدون نصب</span>
            </div>

            <h1
              className="text-3xl sm:text-4xl lg:text-[44px] font-black tracking-tight leading-[1.22] text-neutral-950"
              style={{ textWrap: 'balance' }}
            >
              جلسات ویدیویی شفاف، سریع و امن برای تیم‌ها و کلاس‌های آنلاین
            </h1>

            <p className="text-sm sm:text-base text-neutral-700 leading-8 max-w-2xl">
              {config.welcomeSubtitle ||
                'در چند ثانیه اتاق جلسه بسازید، لینک دعوت را برای همکاران یا دانش‌آموزان بفرستید و با تصویر واضح، صدای شفاف و اشتراک‌گذاری صفحه گفتگو کنید.'}
            </p>
          </div>

          {/* Instant Room Launcher with Synced User Name & Meeting Title */}
          <form
            id="hero-room-launcher"
            onSubmit={handleLaunchRoom}
            className="p-5 bg-[#FAF7F0] border-2 border-[#111111] rounded-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-neutral-950">
                شروع یا ورود فوری به جلسه ویدیویی
              </span>
              <button
                type="button"
                onClick={handleRandomRoom}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-neutral-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                شناسه تصادفی
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="landing-display-name" className="block text-[11px] font-extrabold text-neutral-800 mb-1.5">
                  نام نمایشی شما در جلسه
                </label>
                <input
                  id="landing-display-name"
                  type="text"
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  placeholder="مثلاً سارا کریمی"
                  data-testid="landing-display-name-input"
                  className="nb-input w-full px-3.5 py-2.5 rounded-lg text-sm font-semibold text-neutral-950"
                />
              </div>

              <div>
                <label htmlFor="landing-meeting-title" className="block text-[11px] font-extrabold text-neutral-800 mb-1.5">
                  عنوان جلسه (نمایش در بالای اتاق)
                </label>
                <input
                  id="landing-meeting-title"
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  placeholder="مثلاً جلسه بررسی پروژه"
                  data-testid="landing-meeting-title-input"
                  className="nb-input w-full px-3.5 py-2.5 rounded-lg text-sm font-semibold text-neutral-950"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch gap-2.5">
              <input
                id="landing-room-input"
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                placeholder="شناسه لینک اتاق (مثلاً weekly-design-sync)"
                aria-label="شناسه لینک اتاق"
                dir="ltr"
                className="nb-input flex-1 px-3.5 py-2.5 rounded-lg text-sm font-mono text-neutral-950"
              />
              <button
                type="submit"
                data-testid="landing-join-room-btn"
                className="nb-btn px-6 py-2.5 rounded-lg text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
              >
                شروع و ورود به جلسه
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-neutral-700">
              <span className="font-mono truncate max-w-[75%]" dir="ltr">
                {fullRoomLink}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 font-extrabold text-neutral-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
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

          {/* Primary Decision Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {currentUser ? (
              <button
                type="button"
                onClick={onOpenPanel}
                data-testid="landing-primary-cta"
                className="nb-btn bg-[#FFE600] text-neutral-950 px-6 py-3 rounded-lg text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ورود به پنل جلسات ({currentUser.fullName})</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  data-testid="landing-primary-cta"
                  className="nb-btn bg-[#FFE600] text-neutral-950 px-6 py-3 rounded-lg text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ثبت‌نام رایگان و ساخت اتاق دائمی</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="nb-btn bg-white text-neutral-950 px-5 py-3 rounded-lg text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ورود به حساب کاربری
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right Hero Column — Live Interactive Neo-Brutalist Meeting Preview */}
        <div className="lg:col-span-5 nb-card rounded-xl p-6 bg-[#A7F3D0] flex flex-col justify-between gap-5">
          {/* Top Room Subject Preview Header */}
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
                  className="w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center font-black text-sm shrink-0"
                  style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                  aria-hidden="true"
                >
                  {displayBrandName.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <div className="text-sm font-black text-neutral-950 truncate">{activeMeetingTitle}</div>
                <div className="text-xs font-mono text-neutral-800 truncate" dir="ltr">
                  /{slug}
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 bg-[#FFE600] border-2 border-[#111111] rounded-md text-[11px] font-black text-neutral-950 whitespace-nowrap shrink-0">
              کیفیت HD
            </span>
          </div>

          {/* Interactive Neo-Brutalist Video Call Stage Preview */}
          <div className="nb-canvas border-2 border-[#111111] rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {/* Host Live Tile (Synced with Display Name & Profile Avatar) */}
              <div className="rounded-lg border-2 border-[#111111] bg-white p-4 flex flex-col items-center justify-center min-h-[144px] shadow-[3px_3px_0_#FFE600]">
                <div
                  className="w-12 h-12 rounded-lg border-2 border-[#111111] overflow-hidden flex items-center justify-center font-black text-base"
                  style={{
                    backgroundColor: camOff ? '#E5E7EB' : palette.base,
                    color: camOff ? '#111111' : palette.textOnPrimary,
                  }}
                >
                  {currentUser?.avatarDataUrl ? (
                    <img
                      src={currentUser.avatarDataUrl}
                      alt={activeDisplayName}
                      data-testid="landing-host-avatar-img"
                      className="w-full h-full object-cover"
                    />
                  ) : camOff ? (
                    'خاموش'
                  ) : (
                    activeDisplayName.slice(0, 1).toUpperCase()
                  )}
                </div>
                <span className="text-xs font-extrabold text-neutral-950 mt-2.5 text-center truncate max-w-full">
                  {activeDisplayName}
                </span>
                <span className="text-[10px] font-bold text-neutral-600 mt-0.5">
                  {micMuted ? 'میکروفون قطع' : 'در حال صحبت'}
                  {handRaised ? ' · دست بالا' : ''}
                </span>
              </div>

              {/* Guest / Screen Share Tile */}
              <div className="rounded-lg border-2 border-[#111111] bg-white p-4 flex flex-col items-center justify-center min-h-[144px] shadow-[3px_3px_0_#111111]">
                <div className="w-12 h-12 rounded-lg border-2 border-[#111111] bg-[#FFE600] text-neutral-950 flex items-center justify-center font-black text-base">
                  {screenActive ? <MonitorUp className="w-5 h-5" aria-hidden="true" /> : 'م'}
                </div>
                <span className="text-xs font-extrabold text-neutral-950 mt-2.5 text-center">
                  {screenActive ? 'اشتراک صفحه‌نمایش' : 'مهسا مرادی'}
                </span>
                <span className="text-[10px] font-bold text-neutral-600 mt-0.5">
                  {screenActive ? 'ارائه زنده ۱۰۸۰p' : 'متصل با مرورگر'}
                </span>
              </div>
            </div>

            {/* Interactive Neo-Brutalist Floating Toolbox */}
            <div className="bg-white border-2 border-[#111111] rounded-lg px-3 py-2.5 shadow-[3px_3px_0_#111111] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={micMuted ? 'وصل کردن میکروفون' : 'قطع کردن میکروفون'}
                  onClick={() => setMicMuted((v) => !v)}
                  className={`w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center cursor-pointer transition-colors ${
                    micMuted ? 'bg-[#FCA5A5] text-neutral-950' : 'bg-[#FAF7F0] text-neutral-950 hover:bg-[#FFE600]'
                  }`}
                >
                  {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  aria-label={camOff ? 'روشن کردن دوربین' : 'خاموش کردن دوربین'}
                  onClick={() => setCamOff((v) => !v)}
                  className={`w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center cursor-pointer transition-colors ${
                    camOff ? 'bg-[#FCA5A5] text-neutral-950' : 'bg-[#FAF7F0] text-neutral-950 hover:bg-[#FFE600]'
                  }`}
                >
                  {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  aria-label="اشتراک‌گذاری صفحه"
                  onClick={() => setScreenActive((v) => !v)}
                  className={`w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center cursor-pointer transition-colors ${
                    screenActive ? 'bg-[#A7F3D0] text-neutral-950' : 'bg-[#FAF7F0] text-neutral-950 hover:bg-[#FFE600]'
                  }`}
                >
                  <MonitorUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="بالا بردن دست"
                  onClick={() => setHandRaised((v) => !v)}
                  className={`w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center cursor-pointer transition-colors ${
                    handRaised ? 'bg-[#FFE600] text-neutral-950' : 'bg-[#FAF7F0] text-neutral-950 hover:bg-[#FFE600]'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                </button>
              </div>
              <span className="text-[11px] font-extrabold text-neutral-800 whitespace-nowrap">
                پیش‌نمایش زنده اتاق
              </span>
            </div>
          </div>

          {/* Bottom User-Friendly Guarantee */}
          <div className="bg-white border-2 border-[#111111] rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-extrabold text-neutral-950">
              <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>نام و موضوع جلسه همگام با اتاق ویدیویی</span>
            </div>
            <span className="text-neutral-700 font-bold whitespace-nowrap">لابی فعال</span>
          </div>
        </div>
      </section>

      {/* SECTION 2: 4-CARD END-USER PROOF & QUALITY STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nb-card-sm rounded-xl p-5 bg-white">
          <div className="text-xs font-extrabold text-neutral-600">کیفیت تصویر و صدا</div>
          <div className="text-xl font-black text-neutral-950 mt-1.5">شفاف HD 1080p</div>
          <div className="text-xs text-neutral-700 mt-1.5 leading-relaxed">
            تنظیم هوشمند کیفیت ویدیو و حذف نویز پس‌زمینه برای مکالمه‌ای روان
          </div>
        </div>

        <div className="nb-card-sm rounded-xl p-5 bg-[#FFE600]">
          <div className="text-xs font-extrabold text-neutral-900">ورود آنی بدون نصب</div>
          <div className="text-xl font-black text-neutral-950 mt-1.5">۱۰۰٪ تحت مرورگر</div>
          <div className="text-xs text-neutral-900 mt-1.5 leading-relaxed">
            بدون نیاز به نصب اپلیکیشن روی موبایل، تبلت، ویندوز و مک
          </div>
        </div>

        <div className="nb-card-sm rounded-xl p-5 bg-white">
          <div className="text-xs font-extrabold text-neutral-600">همکاری و ارائه زنده</div>
          <div className="text-xl font-black text-neutral-950 mt-1.5">اشتراک صفحه و چت</div>
          <div className="text-xs text-neutral-700 mt-1.5 leading-relaxed">
            نمایش اسلاید، فایل و کد هم‌زمان با چت متنی و بالا بردن دست
          </div>
        </div>

        <div className="nb-card-sm rounded-xl p-5 bg-[#DDD6FE]">
          <div className="text-xs font-extrabold text-neutral-900">حریم خصوصی جلسه</div>
          <div className="text-xl font-black text-neutral-950 mt-1.5">اتاق انتظار و رمز</div>
          <div className="text-xs text-neutral-900 mt-1.5 leading-relaxed">
            تأیید ورود مهمان‌ها در لابی و امکان قفل کردن اتاق توسط میزبان
          </div>
        </div>
      </section>

      {/* SECTION 3: 6-CARD VIDEO CONFERENCING CAPABILITIES BENTO GRID */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-black text-neutral-950 tracking-tight">
              همه امکاناتی که برای یک جلسه آنلاین بی‌نقص نیاز دارید
            </h2>
            <p className="text-sm sm:text-base text-neutral-700 max-w-2xl">
              طراحی ساده و بدون شلوغی، تا تمام تمرکز شما روی گفتگو، ارائه و تصمیم‌گیری باشد.
            </p>
          </div>
          <button
            type="button"
            onClick={currentUser ? onOpenPanel : () => onOpenAuth('register')}
            className="nb-btn bg-white text-neutral-950 px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            {currentUser ? 'مدیریت اتاق‌های من' : 'ساخت حساب کاربری رایگان'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <article className="nb-card rounded-xl p-6 bg-white flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#FFE600] flex items-center justify-center">
                <Video className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-neutral-950">تماس تصویری گروهی با نمای هوشمند</h3>
              <p className="text-sm text-neutral-700 leading-7">
                بین نمای شبکه‌ای (Tile View) و تمرکز خودکار روی سخنران فعال جابه‌جا شوید و حتی در جلسات پرجمعیت همه شرکت‌کنندگان را شفاف ببینید.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-900 pt-3 border-t-2 border-neutral-200">
              تطبیق خودکار با اینترنت همراه و ثابت
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-[#A7F3D0] flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-white flex items-center justify-center">
                <MonitorUp className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-neutral-950">اشتراک‌گذاری صفحه نمایش با وضوح بالا</h3>
              <p className="text-sm text-neutral-900 leading-7">
                اسلایدهای ارائه، تب مرورگر یا محیط کار خود را تنها با یک کلیک با همه اعضای جلسه به اشتراک بگذارید و هم‌زمان صدا را منتقل کنید.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-950 pt-3 border-t-2 border-[#111111]/20">
              مناسب دمو محصول، کدنویسی و تدریس
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-white flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#DDD6FE] flex items-center justify-center">
                <Users className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-neutral-950">اتاق‌های دائمی با لینک اختصاصی</h3>
              <p className="text-sm text-neutral-700 leading-7">
                برای هر تیم، پروژه یا کلاس یک اتاق با نام و لینک ثابت بسازید تا اعضا همیشه بدون نیاز به ساخت لینک جدید، سر ساعت وارد جلسه شوند.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-900 pt-3 border-t-2 border-neutral-200">
              همگام‌سازی خودکار نام اتاق در صفحه تماس
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-[#DDD6FE] flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-white flex items-center justify-center">
                <Calendar className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-neutral-950">تقویم و زمان‌بندی دقیق جلسات</h3>
              <p className="text-sm text-neutral-900 leading-7">
                جلسات آینده را با تاریخ، ساعت، مدت زمان و دستور جلسه در پنل کاربری ثبت کنید و متن دعوت‌نامه آماده را با یک کلیک کپی و ارسال نمایید.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-950 pt-3 border-t-2 border-[#111111]/20">
              پیگیری وضعیت جلسات پیش‌رو و برگزارشده
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-white flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#A7F3D0] flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-neutral-950">چت زنده، نظرسنجی و بالا بردن دست</h3>
              <p className="text-sm text-neutral-700 leading-7">
                ارسال پیام و لینک در طول جلسه، ساخت نظرسنجی سریع و مدیریت منظم نوبت صحبت شرکت‌کنندگان بدون قطع کردن حرف سخنران.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-900 pt-3 border-t-2 border-neutral-200">
              تجربه تعاملی برای جلسات تیمی و آموزشی
            </div>
          </article>

          <article className="nb-card rounded-xl p-6 bg-[#FFE600] flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-white flex items-center justify-center">
                <Lock className="w-5 h-5 text-neutral-950" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-neutral-950">اتاق انتظار (Lobby) و قفل رمزدار</h3>
              <p className="text-sm text-neutral-900 leading-7">
                کنترل کامل در دست میزبان است: مهمان‌ها را پیش از ورود در اتاق انتظار نگه دارید، روی اتاق رمز بگذارید و میکروفون‌ها را مدیریت کنید.
              </p>
            </div>
            <div className="text-xs font-extrabold text-neutral-950 pt-3 border-t-2 border-[#111111]/20">
              محافظت کامل از حریم خصوصی گفتگوها
            </div>
          </article>
        </div>
      </section>

      {/* SECTION 4: 3-STEP HOW IT WORKS */}
      <section className="nb-card rounded-xl p-6 sm:p-9 bg-white space-y-7">
        <div className="max-w-2xl space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-black text-neutral-950 tracking-tight">
            چطور در کمتر از ۱۰ ثانیه جلسه را شروع کنید؟
          </h2>
          <p className="text-sm sm:text-base text-neutral-700">
            بدون مراحل پیچیده و بدون نیاز به دانلود نرم‌افزار؛ فقط سه قدم ساده تا شروع گفتگو.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-6 rounded-xl border-2 border-[#111111] bg-[#FFE600] shadow-[3px_3px_0_#111111] space-y-3">
            <div className="text-3xl font-black text-neutral-950 tabular-nums">۰۱</div>
            <h3 className="text-lg font-black text-neutral-950">نام خود و موضوع جلسه را بنویسید</h3>
            <p className="text-sm text-neutral-900 leading-7">
              در فرم بالای صفحه یا داخل پنل کاربری، نام نمایشی و عنوان جلسه را وارد کنید تا دقیقاً همان نام روی صفحه تماس نمایش داده شود.
            </p>
          </div>

          <div className="p-6 rounded-xl border-2 border-[#111111] bg-[#A7F3D0] shadow-[3px_3px_0_#111111] space-y-3">
            <div className="text-3xl font-black text-neutral-950 tabular-nums">۰۲</div>
            <h3 className="text-lg font-black text-neutral-950">لینک دعوت را با یک کلیک بفرستید</h3>
            <p className="text-sm text-neutral-900 leading-7">
              آدرس اختصاصی اتاق را کپی کنید و در تلگرام، واتساپ، ایمیل یا تقویم کاری برای مهمان‌ها ارسال نمایید.
            </p>
          </div>

          <div className="p-6 rounded-xl border-2 border-[#111111] bg-[#DDD6FE] shadow-[3px_3px_0_#111111] space-y-3">
            <div className="text-3xl font-black text-neutral-950 tabular-nums">۰۳</div>
            <h3 className="text-lg font-black text-neutral-950">با تصویر شفاف و بدون قطعی گفتگو کنید</h3>
            <p className="text-sm text-neutral-900 leading-7">
              پیش از ورود صدا و تصویرتان را چک کنید و وارد اتاق شوید؛ با امکان اشتراک صفحه، چت زنده و مدیریت کامل میزبان.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 5: 4 USE CASES SHOWCASE */}
      <section className="space-y-6">
        <div className="max-w-2xl space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-black text-neutral-950 tracking-tight">
            ساخته‌شده برای هر سبک گفتگو و همکاری آنلاین
          </h2>
          <p className="text-sm sm:text-base text-neutral-700">
            از جلسات سریع روزانه گرفته تا کلاس‌های آموزشی و مصاحبه‌های شغلی، {displayBrandName} همراه تیم شماست.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="nb-card-sm rounded-xl p-6 bg-white space-y-3">
            <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#FFE600] flex items-center justify-center">
              <Briefcase className="w-5 h-5 text-neutral-950" aria-hidden="true" />
            </div>
            <h3 className="text-base font-black text-neutral-950">تیم‌های کاری و استارتاپ‌ها</h3>
            <p className="text-xs text-neutral-700 leading-6">
              اتاق دائمی برای جلسات روزانه استندآپ، مرور طراحی‌ها و هماهنگی اعضای دورکار بدون محدودیت ۴۰ دقیقه‌ای.
            </p>
          </div>

          <div className="nb-card-sm rounded-xl p-6 bg-white space-y-3">
            <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#A7F3D0] flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-neutral-950" aria-hidden="true" />
            </div>
            <h3 className="text-base font-black text-neutral-950">کلاس آنلاین و آموزشگاه‌ها</h3>
            <p className="text-xs text-neutral-700 leading-6">
              تدریس با اشتراک‌گذاری اسلاید و جزوه، قابلیت بالا بردن دست دانش‌آموزان و مدیریت منظم میکروفون کلاس.
            </p>
          </div>

          <div className="nb-card-sm rounded-xl p-6 bg-white space-y-3">
            <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#DDD6FE] flex items-center justify-center">
              <Headphones className="w-5 h-5 text-neutral-950" aria-hidden="true" />
            </div>
            <h3 className="text-base font-black text-neutral-950">مشاوره و مصاحبه‌های شغلی</h3>
            <p className="text-xs text-neutral-700 leading-6">
              با فعال کردن اتاق انتظار (Lobby)، مراجعان و متقاضیان را به‌نوبت و با حفظ کامل حریم خصوصی به جلسه دعوت کنید.
            </p>
          </div>

          <div className="nb-card-sm rounded-xl p-6 bg-white space-y-3">
            <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#FAF7F0] flex items-center justify-center">
              <Presentation className="w-5 h-5 text-neutral-950" aria-hidden="true" />
            </div>
            <h3 className="text-base font-black text-neutral-950">وبینار و ارائه‌های گروهی</h3>
            <p className="text-xs text-neutral-700 leading-6">
              برگزاری رویدادها و دموهای محصول با چت زنده، نظرسنجی آنی و لینک دعوت اختصاصی برای همه شرکت‌کنندگان.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 6: INTERACTIVE END-USER FAQ ACCORDION */}
      <section className="space-y-5">
        <div className="max-w-2xl space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-black text-neutral-950 tracking-tight">
            سوالات متداول کاربران
          </h2>
          <p className="text-sm sm:text-base text-neutral-700">
            پاسخ کوتاه به رایج‌ترین پرسش‌ها درباره ورود، کیفیت و امنیت جلسات.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.q}
                className="nb-card-sm rounded-xl bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-right flex items-center justify-between gap-4 cursor-pointer hover:bg-[#FAF7F0] transition-colors"
                >
                  <span className="text-sm sm:text-base font-extrabold text-neutral-950">{item.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-neutral-950 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pt-1 text-sm text-neutral-700 leading-7 border-t-2 border-neutral-200 bg-[#FAF7F0]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 7: BOLD FINAL CTA BANNER */}
      <section className="nb-card rounded-xl p-7 sm:p-10 bg-[#FFE600] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-black text-neutral-950 tracking-tight">
            آماده برگزاری اولین جلسه شفاف و بی‌دردسر هستید؟
          </h2>
          <p className="text-sm sm:text-base font-semibold text-neutral-900 leading-7">
            همین حالا اتاق جلسه خود را بسازید یا حساب کاربری رایگان ایجاد کنید تا اتاق‌های دائمی و تقویم جلساتتان همیشه در دسترس باشد.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={scrollToLauncher}
            className="nb-btn bg-neutral-950 text-white px-6 py-3.5 rounded-lg text-sm font-extrabold whitespace-nowrap cursor-pointer"
          >
            شروع جلسه فوری
          </button>
          <button
            type="button"
            onClick={currentUser ? onOpenPanel : () => onOpenAuth('register')}
            className="nb-btn bg-white text-neutral-950 px-6 py-3.5 rounded-lg text-sm font-extrabold whitespace-nowrap cursor-pointer"
          >
            {currentUser ? 'باز کردن پنل من' : 'ساخت حساب رایگان'}
          </button>
        </div>
      </section>

      {/* CLEAN END-USER FOOTER */}
      <footer className="pt-6 border-t-2 border-[#111111] flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-700">
        <div className="flex items-center gap-2 font-black text-neutral-950">
          <span>{displayBrandName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-neutral-700">پلتفرم اختصاصی جلسات ویدیویی آنلاین</span>
        </div>
        <div className="flex flex-wrap items-center gap-5 font-bold text-neutral-900">
          <button type="button" onClick={scrollToLauncher} className="hover:underline cursor-pointer">
            شروع جلسه فوری
          </button>
          <button
            type="button"
            onClick={currentUser ? onOpenPanel : () => onOpenAuth('login')}
            className="hover:underline cursor-pointer"
          >
            {currentUser ? 'پنل جلسات من' : 'ورود به حساب'}
          </button>
          {!currentUser && (
            <button type="button" onClick={() => onOpenAuth('register')} className="hover:underline cursor-pointer">
              ثبت‌نام رایگان
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
