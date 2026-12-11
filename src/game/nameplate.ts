import * as THREE from 'three';
import { NAMEPLATE_FRAME_URL } from '../config/assetManifest';

export type NameplateVariant = 'player' | 'npc' | 'monster' | 'boss' | 'portal';

export interface NameplateOptions {
  title: string;
  subtitle?: string;
  variant: NameplateVariant;
  isMaxLevel?: boolean;
  accentColor?: string;
  subtitleColor?: string;
  worldHeight?: number;
}

export interface CreatedNameplate {
  texture: THREE.CanvasTexture;
  worldWidth: number;
  worldHeight: number;
  dispose: () => void;
}

let frameBitmap: ImageBitmap | HTMLImageElement | null = null;
let frameLoadAttempted = false;
const frameListeners = new Set<() => void>();

function ensureFrameBitmapLoading(): void {
  if (frameLoadAttempted || typeof window === 'undefined') return;
  frameLoadAttempted = true;

  void (async () => {
    try {
      const res = await fetch(NAMEPLATE_FRAME_URL, {
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      if (typeof createImageBitmap === 'function') {
        frameBitmap = await createImageBitmap(blob);
      } else {
        const objUrl = URL.createObjectURL(blob);
        frameBitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(objUrl);
            resolve(img);
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            reject(new Error('Image decode failed'));
          };
          img.src = objUrl;
        });
      }
      for (const cb of [...frameListeners]) {
        cb();
      }
    } catch {
      // Try anonymous CORS Image element as secondary path; never draw untainted-unsafe images
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
        img.onload = () => {
          frameBitmap = img;
          for (const cb of [...frameListeners]) {
            cb();
          }
        };
        img.src = NAMEPLATE_FRAME_URL;
      } catch {
        // Fallback procedural ornate frame remains crisp and CORS-safe
      }
    }
  })();
}

interface FrameCropSpec {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  capRatio: number;
  innerStartRatio: number;
  canvasHeightSingle: number;
  canvasHeightSub: number;
  titleFontSingle: string;
  titleFontSub: string;
  subFont: string;
  singleTitleYRatio: number;
  subTitleYRatio: number;
  subTextYRatio: number;
}

// Verified pixel bounds from NAMEPLATE_FRAME_URL (2688x1512 RGBA sprite sheet)
const FRAME_CROPS: Record<'standard' | 'maxLevel' | 'boss', FrameCropSpec> = {
  // Top-Left slate/bronze ornate plaque (dark interior y: 0.22..0.76)
  standard: {
    sx: 124,
    sy: 331,
    sw: 1146,
    sh: 264,
    capRatio: 0.21,
    innerStartRatio: 0.185,
    canvasHeightSingle: 84,
    canvasHeightSub: 116,
    titleFontSingle: 'bold 25px "Noto Sans Thai", "Kanit", sans-serif',
    titleFontSub: 'bold 23px "Noto Sans Thai", "Kanit", sans-serif',
    subFont: 'bold 16px "Noto Sans Thai", "Kanit", sans-serif',
    singleTitleYRatio: 0.49,
    subTitleYRatio: 0.37,
    subTextYRatio: 0.635,
  },
  // Top-Right winged golden Lv.50 crest (dark interior y: 0.38..0.71)
  maxLevel: {
    sx: 1396,
    sy: 267,
    sw: 1184,
    sh: 348,
    capRatio: 0.215,
    innerStartRatio: 0.19,
    canvasHeightSingle: 122,
    canvasHeightSub: 156,
    titleFontSingle: 'bold 23px "Noto Sans Thai", "Kanit", sans-serif',
    titleFontSub: 'bold 20px "Noto Sans Thai", "Kanit", sans-serif',
    subFont: 'bold 14.5px "Noto Sans Thai", "Kanit", sans-serif',
    singleTitleYRatio: 0.545,
    subTitleYRatio: 0.47,
    subTextYRatio: 0.635,
  },
  // Bottom-Right royal obsidian/gold Boss banner (dark interior y: 0.45..0.715)
  boss: {
    sx: 1402,
    sy: 933,
    sw: 1173,
    sh: 361,
    capRatio: 0.215,
    innerStartRatio: 0.19,
    canvasHeightSingle: 138,
    canvasHeightSub: 168,
    titleFontSingle: 'bold 22px "Noto Sans Thai", "Kanit", sans-serif',
    titleFontSub: 'bold 19px "Noto Sans Thai", "Kanit", sans-serif',
    subFont: 'bold 14px "Noto Sans Thai", "Kanit", sans-serif',
    singleTitleYRatio: 0.58,
    subTitleYRatio: 0.52,
    subTextYRatio: 0.66,
  },
};

function getBitmapSize(bmp: ImageBitmap | HTMLImageElement): { w: number; h: number } {
  if ('naturalWidth' in bmp) {
    return { w: bmp.naturalWidth || bmp.width, h: bmp.naturalHeight || bmp.height };
  }
  return { w: bmp.width, h: bmp.height };
}

function drawThreeSliceCroppedFrame(
  ctx: CanvasRenderingContext2D,
  bmp: ImageBitmap | HTMLImageElement,
  crop: FrameCropSpec,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const { w: bmpW, h: bmpH } = getBitmapSize(bmp);
  if (bmpW <= 32 || bmpH <= 32) return;

  // Scale crop coordinates if CDN delivers a slightly resized variant of the sheet
  const scaleX = bmpW / 2688;
  const scaleY = bmpH / 1512;
  const sx = Math.round(crop.sx * scaleX);
  const sy = Math.round(crop.sy * scaleY);
  const sw = Math.min(bmpW - sx, Math.round(crop.sw * scaleX));
  const sh = Math.min(bmpH - sy, Math.round(crop.sh * scaleY));
  if (sw <= 16 || sh <= 16) return;

  const capSrcW = Math.floor(sw * crop.capRatio);
  const midSrcW = Math.max(4, sw - capSrcW * 2);
  const capDstW = Math.min(dw * 0.42, dh * (capSrcW / sh));
  const midDstW = Math.max(2, dw - capDstW * 2);

  // Left ornamental cap (1:1 aspect ratio)
  ctx.drawImage(bmp, sx, sy, capSrcW, sh, dx, dy, capDstW, dh);
  // Center flat plaque stretched horizontally to fit text width tightly
  ctx.drawImage(
    bmp,
    sx + capSrcW,
    sy,
    midSrcW,
    sh,
    dx + capDstW - 0.75,
    dy,
    midDstW + 1.5,
    dh,
  );
  // Right ornamental cap (1:1 aspect ratio)
  ctx.drawImage(
    bmp,
    sx + sw - capSrcW,
    sy,
    capSrcW,
    sh,
    dx + dw - capDstW,
    dy,
    capDstW,
    dh,
  );
}

function drawCrownEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const hw = size * 0.6;
  const hh = size * 0.45;
  ctx.beginPath();
  ctx.moveTo(-hw, hh);
  ctx.lineTo(-hw * 1.08, -hh * 0.45);
  ctx.lineTo(-hw * 0.42, hh * 0.08);
  ctx.lineTo(0, -hh * 1.02);
  ctx.lineTo(hw * 0.42, hh * 0.08);
  ctx.lineTo(hw * 1.08, -hh * 0.45);
  ctx.lineTo(hw, hh);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -hh, 0, hh);
  grad.addColorStop(0, '#fef9c3');
  grad.addColorStop(0.5, '#fbbf24');
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#78350f';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, hh * 0.2, size * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();
  ctx.restore();
}

function drawFallbackOrnateBackdrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  borderHex: string,
  isMaxLevel: boolean,
  isBoss: boolean,
): void {
  const r = Math.min(18, h * 0.24);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  if (isMaxLevel) {
    bg.addColorStop(0, 'rgba(69, 26, 3, 0.94)');
    bg.addColorStop(0.5, 'rgba(28, 18, 8, 0.94)');
    bg.addColorStop(1, 'rgba(56, 24, 4, 0.94)');
  } else if (isBoss) {
    bg.addColorStop(0, 'rgba(69, 10, 10, 0.94)');
    bg.addColorStop(1, 'rgba(24, 6, 12, 0.94)');
  } else {
    bg.addColorStop(0, 'rgba(24, 21, 18, 0.92)');
    bg.addColorStop(1, 'rgba(12, 11, 10, 0.92)');
  }

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.lineWidth = isMaxLevel ? 4 : 3;
  ctx.strokeStyle = isMaxLevel ? '#fcd34d' : borderHex;
  ctx.stroke();

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = isMaxLevel ? 'rgba(254, 243, 199, 0.65)' : 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, Math.max(6, r - 4));
  ctx.stroke();
}

function paintNameplateCanvas(
  canvas: HTMLCanvasElement,
  opts: NameplateOptions,
): void {
  const hasSubtitle = Boolean(opts.subtitle && opts.subtitle.trim().length > 0);
  const isMaxLevel = Boolean(opts.isMaxLevel);
  const isBoss = opts.variant === 'boss';
  const styleKey: keyof typeof FRAME_CROPS = isMaxLevel
    ? 'maxLevel'
    : isBoss
      ? 'boss'
      : 'standard';
  const crop = FRAME_CROPS[styleKey];

  const titleFont = hasSubtitle ? crop.titleFontSub : crop.titleFontSingle;
  const subFont = crop.subFont;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.font = titleFont;
  const titleMetrics = ctx.measureText(opts.title);
  let subW = 0;
  if (hasSubtitle && opts.subtitle) {
    ctx.font = subFont;
    subW = ctx.measureText(opts.subtitle).width;
  }

  const targetHeight = hasSubtitle ? crop.canvasHeightSub : crop.canvasHeightSingle;
  const capDstW = targetHeight * ((crop.sw * crop.capRatio) / crop.sh);
  const innerCapPad = targetHeight * ((crop.sw * crop.innerStartRatio) / crop.sh);
  const padX = Math.ceil(innerCapPad) + 12;

  const crownReserve = isMaxLevel ? 28 : 0;
  const contentWidth = Math.max(titleMetrics.width + crownReserve, subW);
  const minWidthForCaps = Math.ceil(capDstW * 2.24);
  const targetWidth = Math.min(820, Math.max(minWidthForCaps, Math.ceil(contentWidth + padX * 2)));

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);

  const defaultBorder =
    opts.accentColor ??
    (opts.variant === 'boss'
      ? '#f59e0b'
      : opts.variant === 'monster'
        ? '#f87171'
        : opts.variant === 'npc'
          ? '#fbbf24'
          : '#38bdf8');

  if (frameBitmap) {
    drawThreeSliceCroppedFrame(ctx, frameBitmap, crop, 0, 0, targetWidth, targetHeight);
  } else {
    const padBoxX = 8;
    const padBoxY = Math.round(targetHeight * (styleKey === 'standard' ? 0.14 : 0.24));
    drawFallbackOrnateBackdrop(
      ctx,
      padBoxX,
      padBoxY,
      targetWidth - padBoxX * 2,
      targetHeight - padBoxY * 2,
      defaultBorder,
      isMaxLevel,
      isBoss,
    );
  }

  // Render Title (and optional Max-Level Crown crest) strictly inside the plaque interior
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = titleFont;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;

  const titleY = Math.round(
    targetHeight * (hasSubtitle ? crop.subTitleYRatio : crop.singleTitleYRatio),
  );

  if (isMaxLevel) {
    const measuredW = ctx.measureText(opts.title).width;
    const crownSize = 19;
    const totalSpan = measuredW + crownSize + 7;
    const startX = targetWidth * 0.5 - totalSpan * 0.5;
    drawCrownEmblem(ctx, startX + crownSize * 0.5, titleY - 1, crownSize);

    ctx.textAlign = 'left';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
    ctx.strokeText(opts.title, startX + crownSize + 7, titleY);

    const textGrad = ctx.createLinearGradient(0, titleY - 12, 0, titleY + 12);
    textGrad.addColorStop(0, '#ffffff');
    textGrad.addColorStop(0.45, '#fef08a');
    textGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = textGrad;
    ctx.fillText(opts.title, startX + crownSize + 7, titleY);
  } else {
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
    ctx.strokeText(opts.title, targetWidth * 0.5, titleY);

    ctx.fillStyle = isBoss
      ? '#fef08a'
      : opts.variant === 'player'
        ? '#f8fafc'
        : opts.variant === 'portal'
          ? '#e0f2fe'
          : '#fef3c7';
    ctx.fillText(opts.title, targetWidth * 0.5, titleY);
  }

  if (hasSubtitle && opts.subtitle) {
    const subY = Math.round(targetHeight * crop.subTextYRatio);
    ctx.font = subFont;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.strokeText(opts.subtitle, targetWidth * 0.5, subY);
    ctx.fillStyle = opts.subtitleColor ?? opts.accentColor ?? '#fbbf24';
    ctx.fillText(opts.subtitle, targetWidth * 0.5, subY);
  }
  ctx.restore();
}

export function createNameplateTexture(opts: NameplateOptions): CreatedNameplate {
  ensureFrameBitmapLoading();

  const canvas = document.createElement('canvas');
  paintNameplateCanvas(canvas, opts);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  const worldHeight =
    opts.worldHeight ??
    (opts.isMaxLevel
      ? opts.subtitle
        ? 0.64
        : 0.56
      : opts.variant === 'boss'
        ? opts.subtitle
          ? 0.74
          : 0.68
        : opts.subtitle
          ? 0.56
          : 0.38);
  const worldWidth = worldHeight * (canvas.width / Math.max(1, canvas.height));

  let disposed = false;
  const repaintListener = () => {
    if (disposed) return;
    paintNameplateCanvas(canvas, opts);
    tex.needsUpdate = true;
  };

  if (!frameBitmap) {
    frameListeners.add(repaintListener);
  }

  return {
    texture: tex,
    worldWidth,
    worldHeight,
    dispose: () => {
      disposed = true;
      frameListeners.delete(repaintListener);
      tex.dispose();
    },
  };
}
