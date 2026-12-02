import { deriveBrandPalette } from './colorUtils';
import { buildDefaultLogoSvg } from './repoGenerator';
import { LOGO_VARIANTS, type LogoFitMode, type LogoVariantSpec } from './types';

export interface RenderedLogoAsset {
  spec: LogoVariantSpec;
  dataUrl: string;
  sizeKb: number;
}

export interface LogoRenderResult {
  assets: RenderedLogoAsset[];
  sourceMode: 'custom-upload' | 'custom-url' | 'default-svg';
  warning?: string;
}

function loadImageElement(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function renderVariantToCanvas(
  img: HTMLImageElement,
  spec: LogoVariantSpec,
  primaryColor: string,
  appName: string,
  fitMode: LogoFitMode,
): RenderedLogoAsset {
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { spec, dataUrl: '', sizeKb: 0 };
  }

  const palette = deriveBrandPalette(primaryColor);

  if (!spec.transparentBg && spec.useBrandBackdrop) {
    const grad = ctx.createLinearGradient(0, 0, spec.width, spec.height);
    grad.addColorStop(0, palette.darkSurface);
    grad.addColorStop(1, palette.active);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, spec.width, spec.height);
  } else {
    ctx.clearRect(0, 0, spec.width, spec.height);
  }

  const srcW = img.naturalWidth || img.width || 128;
  const srcH = img.naturalHeight || img.height || 128;

  if (spec.id === 'og-preview') {
    const iconBox = Math.round(spec.height * 0.36);
    const scale = Math.min(iconBox / srcW, iconBox / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const x = (spec.width - drawW) / 2;
    const y = spec.height * 0.2;

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    drawRoundedRect(ctx, x - 16, y - 16, drawW + 32, drawH + 32, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.drawImage(img, x, y, drawW, drawH);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '700 30px "Vazirmatn", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(appName || 'StarMeet', spec.width / 2, y + drawH + 54);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillText('Jitsi Meet · Custom Branded Instance', spec.width / 2, y + drawH + 82);
  } else {
    const padRatio =
      fitMode === 'cover' ? 0.94 : fitMode === 'padded-badge' ? 0.62 : spec.transparentBg ? 0.86 : 0.68;
    const maxW = spec.width * padRatio;
    const maxH = spec.height * padRatio;
    const scale =
      fitMode === 'cover'
        ? Math.max(maxW / srcW, maxH / srcH)
        : Math.min(maxW / srcW, maxH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const x = (spec.width - drawW) / 2;
    const y = (spec.height - drawH) / 2;

    if (!spec.transparentBg) {
      const box = Math.min(spec.width, spec.height) * (fitMode === 'padded-badge' ? 0.78 : 0.82);
      const bx = (spec.width - box) / 2;
      const by = (spec.height - box) / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      drawRoundedRect(ctx, bx, by, box, box, Math.round(box * 0.24));
      ctx.fill();
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, drawW, drawH);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const approxBytes = Math.round(((dataUrl.length - 'data:image/png;base64,'.length) * 3) / 4);
  return {
    spec,
    dataUrl,
    sizeKb: Math.max(1, Number((approxBytes / 1024).toFixed(1))),
  };
}

export async function generateResizedLogoAssets(options: {
  uploadedDataUrl: string | null;
  logoUrl: string;
  primaryColor: string;
  appName: string;
  fitMode: LogoFitMode;
}): Promise<LogoRenderResult> {
  const defaultSvg = buildDefaultLogoSvg(options.appName, options.primaryColor);
  const defaultSvgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(defaultSvg)}`;

  let img: HTMLImageElement;
  let sourceMode: LogoRenderResult['sourceMode'] = 'default-svg';
  let warning: string | undefined;

  if (options.uploadedDataUrl) {
    try {
      img = await loadImageElement(options.uploadedDataUrl);
      sourceMode = 'custom-upload';
    } catch {
      img = await loadImageElement(defaultSvgUrl);
      sourceMode = 'default-svg';
      warning = 'فایل آپلودشده قابل پردازش نبود؛ از لوگوی برداری پیش‌فرض استفاده شد.';
    }
  } else if (
    options.logoUrl.trim() &&
    !options.logoUrl.includes('arimakomi/starmeet/main/assets/default-logo.svg') &&
    /^(https?:\/\/|data:image\/)/i.test(options.logoUrl.trim())
  ) {
    try {
      img = await loadImageElement(options.logoUrl.trim(), 'anonymous');
      sourceMode = 'custom-url';
    } catch {
      img = await loadImageElement(defaultSvgUrl);
      sourceMode = 'default-svg';
      warning =
        'پیش‌نمایش مستقیم این لینک به دلیل محدودیت CORS مرورگر مسدود شد؛ هنگام نصب روی سرور توسط curl و ImageMagick بدون مشکل دانلود و ریسایز می‌شود.';
    }
  } else {
    img = await loadImageElement(defaultSvgUrl);
    sourceMode = 'default-svg';
  }

  const assets = LOGO_VARIANTS.map((spec) =>
    renderVariantToCanvas(img, spec, options.primaryColor, options.appName, options.fitMode),
  );

  return { assets, sourceMode, warning };
}
