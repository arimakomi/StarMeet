#!/usr/bin/env bash
# ==============================================================================
# StarMeet Auto Logo Resizer
# Downloads a logo from URL (or reads local file), trims excess padding,
# preserves aspect ratio, and generates all exact Jitsi Meet asset sizes.
# ==============================================================================
set -euo pipefail

LOGO_SRC="${1:-}"
OUT_DIR="${2:-./branding/assets}"
PRIMARY_COLOR="${3:-#2563EB}"
APP_NAME="${4:-StarMeet}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FALLBACK_SVG="${SCRIPT_DIR}/../assets/default-logo.svg"

mkdir -p "${OUT_DIR}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

RAW_FILE="${TMP_DIR}/source_logo"

if [[ -z "${LOGO_SRC}" ]]; then
  cp "${FALLBACK_SVG}" "${RAW_FILE}.svg"
  RAW_FILE="${RAW_FILE}.svg"
elif [[ "${LOGO_SRC}" =~ ^https?:// ]]; then
  echo "[resize-logo] Downloading logo from ${LOGO_SRC}..."
  if ! curl -fsSL --max-time 20 "${LOGO_SRC}" -o "${RAW_FILE}"; then
    echo "[resize-logo] Download failed; falling back to built-in StarMeet vector logo."
    cp "${FALLBACK_SVG}" "${RAW_FILE}.svg"
    RAW_FILE="${RAW_FILE}.svg"
  fi
elif [[ -f "${LOGO_SRC}" ]]; then
  cp "${LOGO_SRC}" "${RAW_FILE}"
else
  echo "[resize-logo] Logo path not found; using built-in StarMeet vector logo."
  cp "${FALLBACK_SVG}" "${RAW_FILE}.svg"
  RAW_FILE="${RAW_FILE}.svg"
fi

IM_CMD=""
if command -v magick >/dev/null 2>&1; then
  IM_CMD="magick"
elif command -v convert >/dev/null 2>&1; then
  IM_CMD="convert"
fi

if [[ -n "${IM_CMD}" ]]; then
  echo "[resize-logo] Using ImageMagick (${IM_CMD}) to normalize logo dimensions..."

  # 1. Normalize to clean trimmed PNG master (512px max)
  ${IM_CMD} -background none "${RAW_FILE}" -trim +repage -resize "460x460>" "${TMP_DIR}/master.png"

  # 2. Jitsi Watermark (240x80 max, transparent background, crisp aspect-ratio fit)
  ${IM_CMD} -background none "${TMP_DIR}/master.png" -resize "220x68>" -gravity center -extent 240x80 "${OUT_DIR}/watermark.png"

  # 3. Multi-size Favicon (16x16, 32x32, 48x48)
  ${IM_CMD} -background none "${TMP_DIR}/master.png" -define icon:auto-resize=48,32,16 "${OUT_DIR}/favicon.ico"

  # 4. Apple Touch Icon (180x180 padded square on brand backdrop)
  ${IM_CMD} -size 180x180 xc:"${PRIMARY_COLOR}" \
    \( "${TMP_DIR}/master.png" -resize "124x124>" \) \
    -gravity center -composite "${OUT_DIR}/apple-touch-icon.png"

  # 5. PWA Icons (192x192 & 512x512)
  ${IM_CMD} -size 192x192 xc:"${PRIMARY_COLOR}" \
    \( "${TMP_DIR}/master.png" -resize "132x132>" \) \
    -gravity center -composite "${OUT_DIR}/logo-192.png"

  ${IM_CMD} -size 512x512 xc:"${PRIMARY_COLOR}" \
    \( "${TMP_DIR}/master.png" -resize "340x340>" \) \
    -gravity center -composite "${OUT_DIR}/logo-512.png"

  # 6. Social / OpenGraph Preview Card (1200x630)
  ${IM_CMD} -size 1200x630 xc:"${PRIMARY_COLOR}" \
    \( "${TMP_DIR}/master.png" -resize "280x280>" \) \
    -gravity center -geometry +0-40 -composite "${OUT_DIR}/og-preview.png"

  echo "[resize-logo] Generated 6 normalized logo assets in ${OUT_DIR}:"
  ls -lh "${OUT_DIR}/watermark.png" "${OUT_DIR}/favicon.ico" "${OUT_DIR}/apple-touch-icon.png" "${OUT_DIR}/logo-192.png" "${OUT_DIR}/logo-512.png" "${OUT_DIR}/og-preview.png"
elif command -v python3 >/dev/null 2>&1; then
  echo "[resize-logo] ImageMagick not found; using Python Pillow fallback..."
  python3 - "${RAW_FILE}" "${OUT_DIR}" "${PRIMARY_COLOR}" <<'PYEOF'
import sys, os
from PIL import Image, ImageOps

src, out_dir, bg = sys.argv[1], sys.argv[2], sys.argv[3]
img = Image.open(src).convert("RGBA")
bbox = img.getbbox()
if bbox:
    img = img.crop(bbox)

def fit_on_canvas(im, size, bg_color=None, pad_ratio=0.72):
    w, h = size
    canvas = Image.new("RGBA", (w, h), bg_color if bg_color else (0, 0, 0, 0))
    copy = im.copy()
    copy.thumbnail((int(w * pad_ratio), int(h * pad_ratio)), Image.Resampling.LANCZOS)
    x = (w - copy.width) // 2
    y = (h - copy.height) // 2
    canvas.alpha_composite(copy, (x, y))
    return canvas

fit_on_canvas(img, (240, 80), None, 0.88).save(os.path.join(out_dir, "watermark.png"))
fit_on_canvas(img, (48, 48), None, 0.90).save(os.path.join(out_dir, "favicon.ico"), sizes=[(16,16),(32,32),(48,48)])
fit_on_canvas(img, (180, 180), bg, 0.68).save(os.path.join(out_dir, "apple-touch-icon.png"))
fit_on_canvas(img, (192, 192), bg, 0.68).save(os.path.join(out_dir, "logo-192.png"))
fit_on_canvas(img, (512, 512), bg, 0.66).save(os.path.join(out_dir, "logo-512.png"))
fit_on_canvas(img, (1200, 630), bg, 0.45).save(os.path.join(out_dir, "og-preview.png"))
print("[resize-logo] Python Pillow successfully generated all 6 logo sizes.")
PYEOF
else
  echo "[resize-logo] Neither ImageMagick nor Python Pillow found; populating required asset filenames."
  for target in watermark.png favicon.ico apple-touch-icon.png logo-192.png logo-512.png og-preview.png; do
    cp "${RAW_FILE}" "${OUT_DIR}/${target}"
  done
fi
