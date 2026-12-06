import { useState } from 'react';
import {
  Check,
  Copy,
  Lock,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Shield,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { deriveBrandPalette } from '../lib/colorUtils';
import { getPublicMeetUrl } from '../lib/repoGenerator';
import type { RenderedLogoAsset } from '../lib/logoResizer';
import type { StarMeetConfig } from '../lib/types';

interface JitsiLivePreviewProps {
  config: StarMeetConfig;
  watermarkDataUrl: string | null;
  logoAssets: RenderedLogoAsset[];
}

export function JitsiLivePreview({ config, watermarkDataUrl, logoAssets }: JitsiLivePreviewProps) {
  const squareIconUrl =
    logoAssets.find((a) => a.spec.id === 'favicon')?.dataUrl || watermarkDataUrl;
  const [previewTab, setPreviewTab] = useState<'welcome' | 'meeting'>('welcome');
  const [roomInput, setRoomInput] = useState('weekly-design-sync');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const palette = deriveBrandPalette(config.primaryColor);
  const isDark = config.themeMode === 'dark';
  const publicUrl = getPublicMeetUrl(config);
  const installOneLiner = `curl -fsSL https://raw.githubusercontent.com/${config.repoOwner}/${config.repoName}/main/install.sh | sudo bash`;

  const handleCopyOneLiner = async () => {
    try {
      await navigator.clipboard.writeText(installOneLiner);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      setCopiedCmd(false);
    }
  };

  const handleJoinDemo = () => {
    setPreviewTab('meeting');
  };

  return (
    <div className="space-y-6">
      {/* Live Branded Jitsi Preview Container */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">پیش‌نمایش زنده Jitsi Meet</h2>
            <p className="text-xs text-slate-500 font-mono truncate mt-0.5" dir="ltr">
              {publicUrl}
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
            role="tablist"
            aria-label="حالت پیش‌نمایش جلسه"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'welcome'}
              onClick={() => setPreviewTab('welcome')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                previewTab === 'welcome'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              صفحه ورود
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'meeting'}
              onClick={() => setPreviewTab('meeting')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                previewTab === 'meeting'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              داخل جلسه
            </button>
          </div>
        </div>

        {/* Browser Frame Mockup */}
        <div className="p-4 bg-slate-100/70">
          <div className="rounded-lg border border-slate-300/80 overflow-hidden bg-slate-900">
            {/* Browser Tab Bar (Favicon + Page Title) */}
            <div
              className="flex items-center justify-between px-3 pt-2 bg-slate-900 border-b border-slate-800"
              dir="ltr"
            >
              <div className="flex items-center gap-1.5 pb-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" aria-hidden="true" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" aria-hidden="true" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" aria-hidden="true" />
              </div>

              <div
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-t-md text-[11px] font-medium text-slate-100 max-w-[65%] border-t border-x border-slate-700"
                data-testid="preview-browser-tab"
              >
                {squareIconUrl ? (
                  <img
                    src={squareIconUrl}
                    alt={`آیکن سایت ${config.appName || 'StarMeet'}`}
                    referrerPolicy="no-referrer"
                    data-testid="preview-tab-favicon"
                    className="w-3.5 h-3.5 object-contain rounded-xs shrink-0"
                  />
                ) : (
                  <span
                    className="w-3.5 h-3.5 rounded-xs shrink-0 inline-block"
                    style={{ backgroundColor: palette.base }}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate" data-testid="preview-tab-title">
                  {config.appName || 'StarMeet'}
                </span>
              </div>

              <span className="text-[11px] font-mono text-slate-400 pb-2">
                {config.defaultLanguage.toUpperCase()}
              </span>
            </div>

            {/* Browser Address Bar */}
            <div
              className="flex items-center justify-center px-3 py-1.5 bg-slate-800 border-b border-slate-700 text-xs text-slate-300"
              dir="ltr"
            >
              <div className="flex items-center gap-1.5 px-3 py-0.5 bg-slate-900/80 rounded text-[11px] font-mono text-slate-300 max-w-[90%] truncate">
                <Lock className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{publicUrl}</span>
              </div>
            </div>

            {/* Viewport Body */}
            {previewTab === 'welcome' ? (
              <div
                className="p-6 min-h-[310px] flex flex-col justify-between transition-colors"
                style={{
                  background: isDark
                    ? `linear-gradient(155deg, ${palette.darkSurface} 0%, #0B1120 75%)`
                    : `linear-gradient(155deg, ${palette.softTint} 0%, #FFFFFF 75%)`,
                  color: isDark ? '#F8FAFC' : '#0F172A',
                }}
                dir={config.defaultLanguage === 'fa' ? 'rtl' : 'ltr'}
              >
                {/* Header watermark */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {squareIconUrl ? (
                      <img
                        src={squareIconUrl}
                        alt={`لوگوی ${config.appName}`}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 object-contain shrink-0 rounded-md"
                      />
                    ) : (
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0"
                        style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                      >
                        {(config.appName || 'S').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <span className="font-semibold text-sm truncate">
                      {config.appName || 'StarMeet'}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'} font-mono tabular-nums`}
                    dir="ltr"
                  >
                    :{config.httpsPort}
                  </div>
                </div>

                {/* Center hero */}
                <div className="my-6 space-y-4">
                  <div>
                    <h3 className="text-xl font-bold tracking-tight">
                      {config.appName || 'StarMeet'}
                    </h3>
                    <p
                      className={`text-xs mt-1.5 leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {config.welcomeSubtitle || 'پلتفرم امن جلسات ویدیویی'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch gap-2">
                    <input
                      type="text"
                      aria-label="نام اتاق پیش‌نمایش"
                      value={roomInput}
                      onChange={(e) => setRoomInput(e.target.value)}
                      placeholder="نام اتاق جلسه..."
                      className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${
                        isDark
                          ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-400'
                          : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleJoinDemo}
                      className="px-4 py-2 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                      style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                    >
                      {config.defaultLanguage === 'fa' ? 'شروع جلسه' : 'Start meeting'}
                    </button>
                  </div>
                </div>

                {/* Footer feature summary (unboxed metadata) */}
                <div
                  className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] pt-3 border-t ${
                    isDark ? 'border-white/10 text-slate-300' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <span>{config.features.enableAuth ? 'احراز هویت میزبان فعال' : 'ورود آزاد'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{config.features.enableLobby ? 'اتاق انتظار (Lobby)' : 'بدون اتاق انتظار'}</span>
                  {config.features.hideJitsiWatermark && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>بدون واترمارک Jitsi</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              /* In-Meeting Stage Preview */
              <div
                className="p-4 min-h-[310px] flex flex-col justify-between"
                style={{ backgroundColor: isDark ? '#0B1120' : '#E2E8F0' }}
                dir="rtl"
              >
                {/* Top meeting info bar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {squareIconUrl && (
                      <img
                        src={squareIconUrl}
                        alt={`واترمارک ${config.appName}`}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 object-contain shrink-0 rounded"
                      />
                    )}
                    <span
                      className={`text-xs font-medium truncate ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      {roomInput || 'starmeet-room'}
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-2 text-[11px] tabular-nums ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    {config.features.enableLobby && (
                      <span className="inline-flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5" style={{ color: palette.base }} aria-hidden="true" />
                        لابی فعال
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      ۳ نفر
                    </span>
                  </div>
                </div>

                {/* Video Tiles */}
                <div className="grid grid-cols-2 gap-2.5 my-4">
                  <div
                    className="rounded-lg p-4 h-36 flex flex-col items-center justify-center border"
                    style={{
                      backgroundColor: isDark ? '#151F32' : '#FFFFFF',
                      borderColor: palette.base,
                    }}
                  >
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center font-semibold text-sm"
                      style={{ backgroundColor: palette.base, color: palette.textOnPrimary }}
                    >
                      {camOff ? 'خاموش' : 'میزبان'}
                    </div>
                    <span
                      className={`text-xs mt-2 font-medium ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      شما (میزبان)
                    </span>
                  </div>

                  <div
                    className="rounded-lg p-4 h-36 flex flex-col items-center justify-center border"
                    style={{
                      backgroundColor: isDark ? '#151F32' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                    }}
                  >
                    <div className="w-11 h-11 rounded-full bg-slate-700 text-white flex items-center justify-center font-semibold text-sm">
                      س
                    </div>
                    <span
                      className={`text-xs mt-2 font-medium ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      سارا محمدی
                    </span>
                  </div>
                </div>

                {/* Interactive Meeting Toolbar */}
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    aria-label={micMuted ? 'وصل کردن میکروفون پیش‌نمایش' : 'قطع کردن میکروفون پیش‌نمایش'}
                    onClick={() => setMicMuted((v) => !v)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor: micMuted ? '#DC2626' : palette.base,
                      color: '#FFFFFF',
                    }}
                  >
                    {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label={camOff ? 'روشن کردن دوربین پیش‌نمایش' : 'خاموش کردن دوربین پیش‌نمایش'}
                    onClick={() => setCamOff((v) => !v)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor: camOff ? '#DC2626' : palette.base,
                      color: '#FFFFFF',
                    }}
                  >
                    {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label="اشتراک‌گذاری صفحه پیش‌نمایش"
                    onClick={() => setPreviewTab('meeting')}
                    className="w-9 h-9 rounded-lg flex items-center justify-center bg-slate-700 text-white hover:bg-slate-600 transition-colors cursor-pointer"
                  >
                    <MonitorUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="خروج از جلسه پیش‌نمایش"
                    onClick={() => setPreviewTab('welcome')}
                    className="w-9 h-9 rounded-lg flex items-center justify-center bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* One-liner Server Install Command */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">دستور نصب سریع روی سرور لینوکس</h3>
          <button
            type="button"
            onClick={handleCopyOneLiner}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedCmd ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                کپی شد
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                کپی دستور
              </>
            )}
          </button>
        </div>

        <pre
          className="p-3.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono whitespace-pre-wrap break-all leading-relaxed"
          dir="ltr"
        >
          <code>{installOneLiner}</code>
        </pre>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
          <span>HTTP: {config.httpPort}</span>
          <span aria-hidden="true">·</span>
          <span>HTTPS: {config.httpsPort}</span>
          <span aria-hidden="true">·</span>
          <span>JVB UDP: {config.jvbPort}</span>
          <span aria-hidden="true">·</span>
          <span>کنتراست دکمه: {palette.contrastWithWhite}:1</span>
        </div>
      </section>
    </div>
  );
}
