import { useRef } from 'react';
import { Upload, RotateCcw, AlertCircle } from 'lucide-react';
import { deriveBrandPalette, normalizeHex } from '../lib/colorUtils';
import type { RenderedLogoAsset } from '../lib/logoResizer';
import {
  COLOR_PRESETS,
  type LogoFitMode,
  type SslMode,
  type StarMeetConfig,
  type StarMeetFeatures,
  type ValidationErrors,
} from '../lib/types';
import { JitsiLivePreview } from './JitsiLivePreview';

interface ConfiguratorViewProps {
  config: StarMeetConfig;
  errors: ValidationErrors;
  uploadedLogoName: string | null;
  logoAssets: RenderedLogoAsset[];
  logoWarning?: string;
  onChange: (patch: Partial<StarMeetConfig>) => void;
  onFeatureToggle: (key: keyof StarMeetFeatures) => void;
  onLogoUpload: (file: File) => void;
  onClearUploadedLogo: () => void;
  onResetDefaults: () => void;
}

const FEATURE_META: Array<{
  key: keyof StarMeetFeatures;
  label: string;
  desc: string;
}> = [
  {
    key: 'enableAuth',
    label: 'احراز هویت میزبان (Prosody Auth)',
    desc: 'فقط کاربران ثبت‌شده با دستور starmeet user add اجازه ساخت جلسه جدید دارند.',
  },
  {
    key: 'enableLobby',
    label: 'اتاق انتظار (Lobby)',
    desc: 'ورود مهمانان به جلسه منوط به تایید میزبان خواهد بود.',
  },
  {
    key: 'enableFirewallUfw',
    label: 'پیکربندی خودکار فایروال UFW',
    desc: 'پورت‌های انتخاب‌شده HTTP، HTTPS و JVB UDP هنگام نصب به صورت خودکار باز می‌شوند.',
  },
  {
    key: 'enableAutoBackup',
    label: 'پشتیبان‌گیری خودکار روزانه',
    desc: 'تنظیم Cron Job روزانه برای بکاپ از .env، لوگوها و کاربران Prosody با نگهداری ۱۴ روزه.',
  },
  {
    key: 'hideJitsiWatermark',
    label: 'حذف واترمارک پیش‌فرض Jitsi',
    desc: 'جایگزینی کامل لوگوی پیش‌فرض جیتسی با لوگوی ریسایزشده برند شما.',
  },
  {
    key: 'enablePersianRtl',
    label: 'پشتیبانی کامل فارسی و فونت Vazirmatn',
    desc: 'تزریق خودکار استایل راست‌به‌چپ و فونت استاندارد فارسی در صفحه ورود و ابزارها.',
  },
  {
    key: 'enablePrejoinPage',
    label: 'صفحه تست دوربین و میکروفون (Prejoin)',
    desc: 'کاربران پیش از ورود به اتاق صدا و تصویر خود را بررسی می‌کنند.',
  },
  {
    key: 'enableRecording',
    label: 'پروفایل ضبط جلسه (Jibri)',
    desc: 'افزودن سرویس اختیاری jibri به docker-compose برای ضبط ویدیویی جلسات.',
  },
];

export function ConfiguratorView({
  config,
  errors,
  uploadedLogoName,
  logoAssets,
  logoWarning,
  onChange,
  onFeatureToggle,
  onLogoUpload,
  onClearUploadedLogo,
  onResetDefaults,
}: ConfiguratorViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const palette = deriveBrandPalette(config.primaryColor);
  const watermarkAsset = logoAssets.find((a) => a.spec.id === 'watermark');

  const handlePortChange = (field: 'httpPort' | 'httpsPort' | 'jvbPort', raw: string) => {
    const parsed = raw === '' ? 0 : Number.parseInt(raw, 10);
    onChange({ [field]: Number.isNaN(parsed) ? 0 : parsed });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Configuration Form Column */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {/* Section 1: Identity & Brand Color */}
        <section className="p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">۰۱. نام میت و رنگ اصلی برند</h2>
              <p className="text-xs text-slate-500 mt-1">
                این مقادیر به عنوان پیش‌فرض در اسکریپت install.sh و فایل‌های برندینگ Jitsi قرار می‌گیرند.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              بازنشانی
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="meet-app-name" className="block text-xs font-medium text-slate-700">
                اسم میت (Meet Name)
              </label>
              <input
                id="meet-app-name"
                type="text"
                value={config.appName}
                onChange={(e) => onChange({ appName: e.target.value })}
                placeholder="مثلاً StarMeet"
                className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-white text-slate-900 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-600/20 ${
                  errors.appName
                    ? 'border-red-500 focus-visible:border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              {errors.appName && (
                <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {errors.appName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="meet-lang" className="block text-xs font-medium text-slate-700">
                زبان پیش‌فرض رابط Jitsi
              </label>
              <select
                id="meet-lang"
                value={config.defaultLanguage}
                onChange={(e) =>
                  onChange({ defaultLanguage: e.target.value as StarMeetConfig['defaultLanguage'] })
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 outline-none focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
              >
                <option value="fa">فارسی (Persian — RTL)</option>
                <option value="en">انگلیسی (English — LTR)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="meet-subtitle" className="block text-xs font-medium text-slate-700">
              متن زیرعنوان صفحه ورود
            </label>
            <input
              id="meet-subtitle"
              type="text"
              value={config.welcomeSubtitle}
              onChange={(e) => onChange({ welcomeSubtitle: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 outline-none focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20"
            />
          </div>

          {/* Primary Color Picker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="primary-color-hex" className="text-xs font-medium text-slate-700">
                رنگ اصلی برند (Primary Color)
              </label>
              <span className="text-xs text-slate-500 font-mono tabular-nums" dir="ltr">
                {palette.base} · Hover {palette.hover}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {COLOR_PRESETS.map((preset) => {
                const active = normalizeHex(config.primaryColor) === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-label={`انتخاب رنگ ${preset.name}`}
                    aria-pressed={active}
                    onClick={() => onChange({ primaryColor: preset.hex })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-black/15 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    {preset.name}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="انتخابگر بصری رنگ اصلی"
                  value={normalizeHex(config.primaryColor) ?? '#2563EB'}
                  onChange={(e) => onChange({ primaryColor: e.target.value.toUpperCase() })}
                  className="w-11 h-10 p-1 rounded-lg border border-slate-300 bg-white cursor-pointer shrink-0"
                />
                <input
                  id="primary-color-hex"
                  type="text"
                  dir="ltr"
                  value={config.primaryColor}
                  onChange={(e) => onChange({ primaryColor: e.target.value })}
                  placeholder="#2563EB"
                  className={`flex-1 px-3.5 py-2 text-sm font-mono rounded-lg border bg-white text-slate-900 outline-none ${
                    errors.primaryColor
                      ? 'border-red-500'
                      : 'border-slate-300 focus-visible:border-blue-600'
                  }`}
                />
              </div>

              {/* Theme Mode Segmented Control */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onChange({ themeMode: 'dark' })}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    config.themeMode === 'dark'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  تم تیره (پیشنهادی)
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ themeMode: 'light' })}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    config.themeMode === 'light'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  تم روشن
                </button>
              </div>
            </div>

            {errors.primaryColor && (
              <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {errors.primaryColor}
              </p>
            )}
          </div>
        </section>

        {/* Section 2: Logo URL & Auto-Resize */}
        <section className="p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">۰۲. آدرس لوگو و تنظیم خودکار ابعاد</h2>
            <p className="text-xs text-slate-500 mt-1">
              لینک مستقیم لوگو یا یک فایل محلی انتخاب کنید؛ اسکریپت resize-logo.sh به صورت خودکار ۶ سایز استاندارد Jitsi می‌سازد.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="logo-url-input" className="block text-xs font-medium text-slate-700">
              آدرس اینترنتی یا مسیر محلی لوگو
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="logo-url-input"
                type="text"
                dir="ltr"
                value={config.logoUrl}
                onChange={(e) => onChange({ logoUrl: e.target.value })}
                placeholder="https://example.com/logo.png"
                className={`flex-1 px-3.5 py-2.5 text-sm font-mono rounded-lg border bg-white text-slate-900 outline-none ${
                  errors.logoUrl
                    ? 'border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onLogoUpload(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                آپلود فایل لوگو
              </button>
            </div>
            {errors.logoUrl && (
              <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {errors.logoUrl}
              </p>
            )}
            {uploadedLogoName && (
              <div className="flex items-center justify-between text-xs text-emerald-700 pt-1">
                <span>فایل بارگذاری‌شده: {uploadedLogoName} (همراه با خروجی ZIP ذخیره می‌شود)</span>
                <button
                  type="button"
                  onClick={onClearUploadedLogo}
                  className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  حذف فایل
                </button>
              </div>
            )}
            {logoWarning && <p className="text-xs text-amber-700 pt-1">{logoWarning}</p>}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-slate-700">حالت تطبیق خودکار ابعاد:</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'contain', label: 'متناسب (Contain)' },
                  { id: 'padded-badge', label: 'کادر برنددار' },
                  { id: 'cover', label: 'پرکننده (Cover)' },
                ] as Array<{ id: LogoFitMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onChange({ logoFitMode: mode.id })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.logoFitMode === mode.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Custom Ports, Domain & SSL */}
        <section className="p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">۰۳. دامنه، پورت‌های سفارشی و SSL</h2>
            <p className="text-xs text-slate-500 mt-1">
              سرویس روی پورت دلخواه شما بالا می‌آید تا با وب‌سرورها یا سرویس‌های دیگر روی پورت ۸۰ و ۴۴۳ تداخل نداشته باشد.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="domain-input" className="block text-xs font-medium text-slate-700">
                دامنه یا آی‌پی عمومی سرور
              </label>
              <input
                id="domain-input"
                type="text"
                dir="ltr"
                value={config.domain}
                onChange={(e) => onChange({ domain: e.target.value })}
                placeholder="meet.example.com"
                className={`w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border bg-white text-slate-900 outline-none ${
                  errors.domain
                    ? 'border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              {errors.domain && (
                <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {errors.domain}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ssl-mode" className="block text-xs font-medium text-slate-700">
                حالت گواهی SSL
              </label>
              <select
                id="ssl-mode"
                value={config.sslMode}
                onChange={(e) => onChange({ sslMode: e.target.value as SslMode })}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 outline-none focus-visible:border-blue-600"
              >
                <option value="self-signed">Self-Signed (آماده روی پورت دلخواه بدون نیاز به پورت ۸۰)</option>
                <option value="letsencrypt">Let’s Encrypt خودکار (نیازمند دامنه متصل)</option>
                <option value="reverse-proxy">پشت Reverse Proxy (Nginx روی ۴۴۳)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="http-port" className="block text-xs font-medium text-slate-700">
                پورت HTTP
              </label>
              <input
                id="http-port"
                type="number"
                dir="ltr"
                min={1}
                max={65535}
                value={config.httpPort || ''}
                onChange={(e) => handlePortChange('httpPort', e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border bg-white text-slate-900 outline-none ${
                  errors.httpPort
                    ? 'border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              {errors.httpPort && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.httpPort}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="https-port" className="block text-xs font-medium text-slate-700">
                پورت HTTPS
              </label>
              <input
                id="https-port"
                type="number"
                dir="ltr"
                min={1}
                max={65535}
                value={config.httpsPort || ''}
                onChange={(e) => handlePortChange('httpsPort', e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border bg-white text-slate-900 outline-none ${
                  errors.httpsPort
                    ? 'border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              {errors.httpsPort && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.httpsPort}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="jvb-port" className="block text-xs font-medium text-slate-700">
                پورت مدیا JVB (UDP)
              </label>
              <input
                id="jvb-port"
                type="number"
                dir="ltr"
                min={1024}
                max={65535}
                value={config.jvbPort || ''}
                onChange={(e) => handlePortChange('jvbPort', e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border bg-white text-slate-900 outline-none ${
                  errors.jvbPort
                    ? 'border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              {errors.jvbPort && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.jvbPort}
                </p>
              )}
            </div>
          </div>

          {config.sslMode === 'letsencrypt' && (
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-xs font-medium text-slate-700">
                ایمیل مدیر برای صدور گواهی Let’s Encrypt
              </label>
              <input
                id="admin-email"
                type="email"
                dir="ltr"
                value={config.adminEmail}
                onChange={(e) => onChange({ adminEmail: e.target.value })}
                className={`w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border bg-white text-slate-900 outline-none ${
                  errors.adminEmail
                    ? 'border-red-500'
                    : 'border-slate-300 focus-visible:border-blue-600'
                }`}
              />
              {errors.adminEmail && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.adminEmail}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Section 4: Complementary Features */}
        <section className="p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">۰۴. قابلیت‌های مکمل سرور و امنیت</h2>
            <p className="text-xs text-slate-500 mt-1">
              هر قابلیت مستقیماً در فایل‌های docker-compose.yml، install.sh و تنظیمات Prosody اعمال می‌شود.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {FEATURE_META.map((item) => {
              const checked = config.features[item.key];
              return (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-0 cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <span className="block text-sm font-medium text-slate-900">{item.label}</span>
                    <span className="block text-xs text-slate-500 leading-relaxed">{item.desc}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onFeatureToggle(item.key)}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0 cursor-pointer"
                  />
                </label>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Live Preview Column */}
      <div className="lg:col-span-5 lg:sticky lg:top-6">
        <JitsiLivePreview
          config={config}
          watermarkDataUrl={watermarkAsset?.dataUrl ?? null}
          logoAssets={logoAssets}
        />
      </div>
    </div>
  );
}
