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

function getBitmapSize(bmp: ImageBitmap | HTMLImageElement): { w: number; h: number } {
  if ('naturalWidth' in bmp) {
    return { w: bmp.naturalWidth || bmp.width, h: bmp.naturalHeight || bmp.height };
  }
  return { w: bmp.width, h: bmp.height };
}

function drawThreeSliceImage(
  ctx: CanvasRenderingContext2D,
  bmp: ImageBitmap | HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const { w: sw, h: sh } = getBitmapSize(bmp);
  if (sw <= 8 || sh <= 8) return;

  // Keep left/right ornamental caps unstretched and tile/stretch center section to fit name tightly
  const capSrcW = Math.floor(sw * 0.24);
  const midSrcW = Math.max(4, sw - capSrcW * 2);
  const capDstW = Math.min(dw * 0.32, dh * (capSrcW / sh) * 1.05);
  const midDstW = Math.max(4, dw - capDstW * 2);

  // Left cap
  ctx.drawImage(bmp, 0, 0, capSrcW, sh, dx, dy, capDstW, dh);
  // Center stretch
  ctx.drawImage(bmp, capSrcW, 0, midSrcW, sh, dx + capDstW - 1, dy, midDstW + 2, dh);
  // Right cap
  ctx.drawImage(bmp, sw - capSrcW, 0, capSrcW, sh, dx + dw - capDstW, dy, capDstW, dh);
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

  // Center jewel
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
    bg.addColorStop(0, 'rgba(15, 20, 32, 0.92)');
    bg.addColorStop(1, 'rgba(8, 11, 20, 0.92)');
  }

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.lineWidth = isMaxLevel ? 4.5 : 3.2;
  ctx.strokeStyle = isMaxLevel ? '#fcd34d' : borderHex;
  ctx.stroke();

  // Inner metallic hairline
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

  const titleFont = isMaxLevel
    ? 'bold 28px "Noto Sans Thai", "Kanit", sans-serif'
    : 'bold 26px "Noto Sans Thai", "Kanit", sans-serif';
  const subFont = 'bold 18px "Noto Sans Thai", "Kanit", sans-serif';

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.font = titleFont;
  const titleMetrics = ctx.measureText(opts.title);
  let subW = 0;
  if (hasSubtitle && opts.subtitle) {
    ctx.font = subFont;
    subW = ctx.measureText(opts.subtitle).width;
  }

  const crownReserve = isMaxLevel ? 34 : 0;
  const contentWidth = Math.max(titleMetrics.width + crownReserve, subW);
  const padX = isMaxLevel ? 56 : 44;
  const targetWidth = Math.min(760, Math.max(188, Math.ceil(contentWidth + padX * 2)));
  const targetHeight = hasSubtitle ? 106 : isMaxLevel ? 90 : 78;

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
          : opts.variant === 'portal'
            ? '#38bdf8'
            : '#38bdf8');

  const padBoxX = 8;
  const padBoxY = isMaxLevel ? 10 : 8;
  const boxW = targetWidth - padBoxX * 2;
  const boxH = targetHeight - padBoxY * 2;

  if (isMaxLevel) {
    ctx.save();
    ctx.shadowColor = 'rgba(251, 191, 36, 0.85)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.beginPath();
    ctx.roundRect(padBoxX - 2, padBoxY - 2, boxW + 4, boxH + 4, 20);
    ctx.fill();
    ctx.restore();
  }

  // Dark backing inside center area for crisp contrast regardless of sky/cave lighting
  drawFallbackOrnateBackdrop(ctx, padBoxX, padBoxY, boxW, boxH, defaultBorder, isMaxLevel, isBoss);

  if (frameBitmap) {
    ctx.save();
    if (isMaxLevel) {
      ctx.filter = 'sepia(0.35) saturate(1.85) brightness(1.18)';
    } else if (isBoss) {
      ctx.filter = 'saturate(1.35) hue-rotate(-14deg) brightness(1.06)';
    }
    drawThreeSliceImage(ctx, frameBitmap, 2, 2, targetWidth - 4, targetHeight - 4);
    ctx.restore();

    // Subtle dark readability scrim in center so text stays razor sharp over ornate image texture
    const scrimGrad = ctx.createLinearGradient(padBoxX + 18, 0, targetWidth - padBoxX - 18, 0);
    scrimGrad.addColorStop(0, 'rgba(6, 9, 16, 0.12)');
    scrimGrad.addColorStop(0.18, isMaxLevel ? 'rgba(34, 16, 4, 0.72)' : 'rgba(8, 12, 22, 0.72)');
    scrimGrad.addColorStop(0.82, isMaxLevel ? 'rgba(34, 16, 4, 0.72)' : 'rgba(8, 12, 22, 0.72)');
    scrimGrad.addColorStop(1, 'rgba(6, 9, 16, 0.12)');
    ctx.fillStyle = scrimGrad;
    ctx.beginPath();
    ctx.roundRect(padBoxX + 14, padBoxY + 8, boxW - 28, boxH - 16, 12);
    ctx.fill();

    if (isMaxLevel) {
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(padBoxX + 2, padBoxY + 2, boxW - 4, boxH - 4, 16);
      ctx.stroke();
    }
  }

  // Render Title (and optional Max-Level Crown crest)
  ctx.textBaseline = 'middle';
  ctx.font = titleFont;
  const titleY = hasSubtitle ? Math.round(targetHeight * 0.37) : Math.round(targetHeight * 0.51);

  if (isMaxLevel) {
    const measuredW = ctx.measureText(opts.title).width;
    const crownSize = 22;
    const totalSpan = measuredW + crownSize + 8;
    const startX = targetWidth * 0.5 - totalSpan * 0.5;
    drawCrownEmblem(ctx, startX + crownSize * 0.5, titleY - 1, crownSize);

    ctx.textAlign = 'left';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.strokeText(opts.title, startX + crownSize + 8, titleY);

    const textGrad = ctx.createLinearGradient(0, titleY - 14, 0, titleY + 14);
    textGrad.addColorStop(0, '#ffffff');
    textGrad.addColorStop(0.45, '#fef08a');
    textGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = textGrad;
    ctx.fillText(opts.title, startX + crownSize + 8, titleY);
  } else {
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.strokeText(opts.title, targetWidth * 0.5, titleY);

    ctx.fillStyle =
      isBoss
        ? '#fde68a'
        : opts.variant === 'player'
          ? '#f0f9ff'
          : '#fef3c7';
    ctx.fillText(opts.title, targetWidth * 0.5, titleY);
  }

  if (hasSubtitle && opts.subtitle) {
    const subY = Math.round(targetHeight * 0.69);
    ctx.font = subFont;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.strokeText(opts.subtitle, targetWidth * 0.5, subY);
    ctx.fillStyle = opts.subtitleColor ?? opts.accentColor ?? '#fbbf24';
    ctx.fillText(opts.subtitle, targetWidth * 0.5, subY);
  }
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
    (opts.subtitle
      ? 0.52
      : opts.isMaxLevel
        ? 0.42
        : 0.36);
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
