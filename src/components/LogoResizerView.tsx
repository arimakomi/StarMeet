import { useRef } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type { RenderedLogoAsset } from '../lib/logoResizer';
import type { LogoFitMode, StarMeetConfig } from '../lib/types';

interface LogoResizerViewProps {
  config: StarMeetConfig;
  uploadedLogoName: string | null;
  logoAssets: RenderedLogoAsset[];
  logoWarning?: string;
  onChange: (patch: Partial<StarMeetConfig>) => void;
  onLogoUpload: (file: File) => void;
  onClearUploadedLogo: () => void;
  onDownloadZip: () => void;
}

export function LogoResizerView({
  config,
  uploadedLogoName,
  logoAssets,
  logoWarning,
  onChange,
  onLogoUpload,
  onClearUploadedLogo,
  onDownloadZip,
}: LogoResizerViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadAsset = (asset: RenderedLogoAsset) => {
    const link = document.createElement('a');
    link.href = asset.dataUrl;
    link.download = asset.spec.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold text-slate-900">
              موتور تنظیم خودکار ابعاد لوگو برای Jitsi Meet
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              هر لوگویی با هر اندازه یا نسبت تصویر وارد کنید؛ سیستم به صورت خودکار حاشیه‌ها را متعادل کرده و تمام ۶ سایز موردنیاز Jitsi را تولید می‌کند. همین فایل‌های ریسایزشده هم در خروجی ZIP و هم هنگام اجرا توسط اسکریپت{' '}
              <span className="font-mono text-slate-800" dir="ltr">
                scripts/resize-logo.sh
              </span>{' '}
              روی سرور ساخته می‌شوند.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              آپلود لوگوی دلخواه
            </button>
            {uploadedLogoName && (
              <button
                type="button"
                onClick={onClearUploadedLogo}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                لوگوی پیش‌فرض
              </button>
            )}
            <button
              type="button"
              onClick={onDownloadZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              بسته‌بندی در ZIP ریپو
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="text-xs text-slate-600">
            منبع فعال:{' '}
            <span className="font-mono text-slate-900" dir="ltr">
              {uploadedLogoName || config.logoUrl || 'assets/default-logo.svg'}
            </span>
          </div>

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

        {logoWarning && <p className="text-xs text-amber-700">{logoWarning}</p>}
      </section>

      {/* Generated 6-Asset Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {logoAssets.map((asset) => (
          <article
            key={asset.spec.id}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
            data-testid={`logo-variant-${asset.spec.id}`}
          >
            {/* Preview Canvas Stage */}
            <div
              className="h-44 flex items-center justify-center p-5 border-b border-slate-100"
              style={
                asset.spec.transparentBg
                  ? {
                      backgroundImage:
                        'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                      backgroundColor: '#f8fafc',
                    }
                  : { backgroundColor: '#f1f5f9' }
              }
            >
              {asset.dataUrl ? (
                <img
                  src={asset.dataUrl}
                  alt={asset.spec.label}
                  referrerPolicy="no-referrer"
                  className="max-h-32 max-w-full object-contain rounded shadow-xs"
                />
              ) : (
                <span className="text-xs text-slate-400">در حال رندر...</span>
              )}
            </div>

            {/* Metadata & Action */}
            <div className="p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{asset.spec.label}</h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{asset.spec.purpose}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="text-[11px] text-slate-500 font-mono tabular-nums" dir="ltr">
                  {asset.spec.width}×{asset.spec.height} · {asset.sizeKb} KB
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadAsset(asset)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  دانلود PNG
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
