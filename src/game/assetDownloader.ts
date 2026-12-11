import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ALL_PRELOAD_MODEL_URLS,
  type AssetLoadErrorDetail,
  assertValidBinaryOrImageResponse,
  assertValidGlbMagic,
  bumpCacheBustToken,
  clearAssetLoadFailures,
  extractAssetFileName,
  getAssetLoadFailures,
  getRuntimeAssetConfig,
  KNOWN_MODEL_BYTES,
  KNOWN_MODEL_LABELS,
  recordAssetLoadFailure,
  resolveAssetCandidates,
  resolveAssetUrl,
  subscribeAssetLoadFailures,
} from '../config/assetManifest';

export {
  ALL_PRELOAD_MODEL_URLS,
  type AssetLoadErrorDetail,
  clearAssetLoadFailures,
  getAssetLoadFailures,
  KNOWN_MODEL_BYTES,
  KNOWN_MODEL_LABELS,
  subscribeAssetLoadFailures,
};

export const PATCH_CACHE_NAME = 'aetherknight-patch-cache-v4';
const PATCH_MARKER_PREFIX = 'aetherknight_patch_ready_';
const LEGACY_PATCH_MARKER_KEYS = [
  'aetherknight_patch_v1_ready',
  'aetherknight_patch_v2_ready',
  'aetherknight_patch_v3_ready',
];

export function getPatchVersion(): string {
  return getRuntimeAssetConfig().patchVersion;
}

function getPatchMarkerKey(): string {
  const cfg = getRuntimeAssetConfig();
  return `${PATCH_MARKER_PREFIX}${cfg.owner}_${cfg.repo}_${cfg.branch}_${cfg.patchVersion}`;
}

function getPatchRefSignature(): string {
  const cfg = getRuntimeAssetConfig();
  return `${cfg.owner}/${cfg.repo}@${cfg.branch}:${cfg.patchVersion}:${cfg.cacheBustToken || 'base'}`;
}

let forceReloadNextPass = false;

export const TOTAL_KNOWN_MODEL_BYTES = Object.values(KNOWN_MODEL_BYTES).reduce(
  (sum, bytes) => sum + bytes,
  0,
);

export const BYTES_PER_MB = 1024 * 1024;

export function bytesToMb(bytes: number): number {
  return Math.max(0, bytes) / BYTES_PER_MB;
}

export function getKnownModelBytes(url: string): number {
  return KNOWN_MODEL_BYTES[url] ?? 4 * BYTES_PER_MB;
}

export function getModelDisplayLabel(url: string): string {
  return KNOWN_MODEL_LABELS[url] ?? extractAssetFileName(url);
}

export function hasPatchFirstDownloadCompleted(): boolean {
  try {
    return window.localStorage.getItem(getPatchMarkerKey()) === '1';
  } catch {
    return false;
  }
}

export function markPatchFirstDownloadCompleted(): void {
  forceReloadNextPass = false;
  try {
    window.localStorage.setItem(getPatchMarkerKey(), '1');
  } catch {
    // Ignore storage restriction
  }
}

export function clearPatchReadyMarker(): void {
  forceReloadNextPass = true;
  try {
    window.localStorage.removeItem(getPatchMarkerKey());
  } catch {
    // Ignore storage restriction
  }
}

export function isPatchOverwriteActive(): boolean {
  return forceReloadNextPass || !hasPatchFirstDownloadCompleted();
}

export async function preparePatchCacheForVersion(
  forceOverwrite = false,
): Promise<{ isOverwriteUpdate: boolean }> {
  if (typeof window === 'undefined') {
    return { isOverwriteUpdate: false };
  }
  clearAssetLoadFailures();
  for (const oldKey of LEGACY_PATCH_MARKER_KEYS) {
    try {
      window.localStorage.removeItem(oldKey);
    } catch {
      // Ignore storage restriction
    }
  }
  const needsFreshPatch = forceOverwrite || !hasPatchFirstDownloadCompleted();
  forceReloadNextPass = needsFreshPatch;
  if (forceOverwrite) {
    clearPatchReadyMarker();
    bumpCacheBustToken();
  }
  if ('caches' in window) {
    try {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name !== PATCH_CACHE_NAME && name.startsWith('aetherknight-patch-cache'))
          .map((oldName) => window.caches.delete(oldName)),
      );
      if (needsFreshPatch) {
        await window.caches.delete(PATCH_CACHE_NAME);
      }
    } catch {
      // Ignore cache API restriction
    }
  }
  return { isOverwriteUpdate: needsFreshPatch };
}

function makePatchCacheKey(logicalPath: string): string {
  const clean = logicalPath.startsWith('/') ? logicalPath : `/${logicalPath}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${clean}`;
  }
  return clean;
}

export async function inspectPatchCacheSummary(): Promise<{
  cachedCount: number;
  totalCount: number;
  allCached: boolean;
}> {
  const totalCount = ALL_PRELOAD_MODEL_URLS.length;
  if (forceReloadNextPass || !hasPatchFirstDownloadCompleted()) {
    return { cachedCount: 0, totalCount, allCached: false };
  }
  if (typeof window === 'undefined' || !('caches' in window)) {
    return {
      cachedCount: hasPatchFirstDownloadCompleted() ? totalCount : 0,
      totalCount,
      allCached: hasPatchFirstDownloadCompleted(),
    };
  }
  try {
    const cache = await window.caches.open(PATCH_CACHE_NAME);
    const keys = await cache.keys();
    const cachedPaths = new Set(
      keys.map((req) => {
        try {
          return new URL(req.url).pathname;
        } catch {
          return req.url;
        }
      }),
    );
    let cachedCount = 0;
    for (const url of ALL_PRELOAD_MODEL_URLS) {
      if (cachedPaths.has(url)) cachedCount++;
    }
    return {
      cachedCount,
      totalCount,
      allCached: cachedCount >= totalCount,
    };
  } catch {
    return {
      cachedCount: 0,
      totalCount,
      allCached: false,
    };
  }
}

export interface AssetFetchMeta {
  fromCache: boolean;
}

export interface ByteDownloadSnapshot {
  loadedBytes: number;
  totalBytes: number;
  loadedMb: number;
  totalMb: number;
  fraction: number;
  completedFiles: number;
  totalFiles: number;
  speedMbps: number;
  activeUrl: string | null;
  activeFileLabel: string | null;
  cacheHits: number;
  networkFiles: number;
}

export class ModelByteProgressTracker {
  private readonly loadedByUrl = new Map<string, number>();
  private readonly totalByUrl = new Map<string, number>();
  private readonly completedUrls = new Set<string>();
  private readonly cacheUrls = new Set<string>();
  private readonly networkUrls = new Set<string>();
  private readonly speedSamples: Array<{ timeMs: number; networkBytes: number }> = [];
  private networkLoadedBytes = 0;
  private activeUrl: string | null = null;

  constructor(urls: readonly string[] = ALL_PRELOAD_MODEL_URLS) {
    for (const url of urls) {
      this.loadedByUrl.set(url, 0);
      this.totalByUrl.set(url, getKnownModelBytes(url));
    }
  }

  public update(
    url: string,
    loaded: number,
    total?: number,
    meta?: AssetFetchMeta,
  ): ByteDownloadSnapshot {
    const prevTotal = this.totalByUrl.get(url) ?? getKnownModelBytes(url);
    const resolvedTotal = Math.max(prevTotal, total ?? 0, loaded);
    this.totalByUrl.set(url, resolvedTotal);

    const prevLoaded = this.loadedByUrl.get(url) ?? 0;
    const clampedLoaded = Math.max(prevLoaded, Math.min(resolvedTotal, loaded));
    const delta = Math.max(0, clampedLoaded - prevLoaded);
    this.loadedByUrl.set(url, clampedLoaded);

    if (meta?.fromCache) {
      this.cacheUrls.add(url);
    } else if (delta > 0 || meta?.fromCache === false) {
      this.networkUrls.add(url);
      this.networkLoadedBytes += delta;
      const now = performance.now();
      this.speedSamples.push({ timeMs: now, networkBytes: this.networkLoadedBytes });
      const cutoff = now - 1400;
      while (this.speedSamples.length > 2 && this.speedSamples[0].timeMs < cutoff) {
        this.speedSamples.shift();
      }
    }

    if (clampedLoaded >= resolvedTotal && resolvedTotal > 0) {
      this.completedUrls.add(url);
      if (this.activeUrl === url) {
        this.activeUrl = null;
      }
    } else {
      this.activeUrl = url;
    }

    return this.getSnapshot();
  }

  public complete(url: string, meta?: AssetFetchMeta): ByteDownloadSnapshot {
    const total = this.totalByUrl.get(url) ?? getKnownModelBytes(url);
    return this.update(url, total, total, meta);
  }

  private computeSpeedMbps(): number {
    if (this.speedSamples.length < 2) return 0;
    const first = this.speedSamples[0];
    const last = this.speedSamples[this.speedSamples.length - 1];
    const dtSec = (last.timeMs - first.timeMs) / 1000;
    if (dtSec < 0.08) return 0;
    const dBytes = Math.max(0, last.networkBytes - first.networkBytes);
    return bytesToMb(dBytes) / dtSec;
  }

  public getSnapshot(): ByteDownloadSnapshot {
    let loadedBytes = 0;
    let totalBytes = 0;
    for (const [url, total] of this.totalByUrl.entries()) {
      totalBytes += total;
      loadedBytes += Math.min(total, this.loadedByUrl.get(url) ?? 0);
    }
    const safeTotal = Math.max(1, totalBytes);
    return {
      loadedBytes,
      totalBytes: safeTotal,
      loadedMb: bytesToMb(loadedBytes),
      totalMb: bytesToMb(safeTotal),
      fraction: Math.min(1, Math.max(0, loadedBytes / safeTotal)),
      completedFiles: this.completedUrls.size,
      totalFiles: this.totalByUrl.size,
      speedMbps: this.computeSpeedMbps(),
      activeUrl: this.activeUrl,
      activeFileLabel: this.activeUrl ? getModelDisplayLabel(this.activeUrl) : null,
      cacheHits: this.cacheUrls.size,
      networkFiles: this.networkUrls.size,
    };
  }
}

async function openPatchCacheSafe(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    return await window.caches.open(PATCH_CACHE_NAME);
  } catch {
    return null;
  }
}

const MAX_CONCURRENT_NETWORK_DOWNLOADS = 3;
const MAX_DOWNLOAD_ATTEMPTS = 4;
const CHUNK_STALL_TIMEOUT_MS = 25_000;

let activeNetworkDownloads = 0;
const networkDownloadQueue: Array<() => void> = [];
const inFlightNetworkFetches = new Map<string, Promise<ArrayBuffer>>();

function acquireNetworkDownloadSlot(): Promise<void> {
  if (activeNetworkDownloads < MAX_CONCURRENT_NETWORK_DOWNLOADS) {
    activeNetworkDownloads += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    networkDownloadQueue.push(() => {
      activeNetworkDownloads += 1;
      resolve();
    });
  });
}

function releaseNetworkDownloadSlot(): void {
  activeNetworkDownloads = Math.max(0, activeNetworkDownloads - 1);
  const next = networkDownloadQueue.shift();
  if (next) next();
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readResponseBufferWithProgress(
  res: Response,
  expectedTotal: number,
  logicalPath: string,
  resolvedUrl: string,
  abortController: AbortController,
  onBytes?: (loaded: number, total: number, meta?: AssetFetchMeta) => void,
): Promise<ArrayBuffer> {
  if (!res.body) {
    const buf = await res.arrayBuffer();
    assertValidBinaryOrImageResponse(res, buf, logicalPath, resolvedUrl);
    const finalTotal = Math.max(expectedTotal, buf.byteLength);
    onBytes?.(finalTotal, finalTotal, { fromCache: false });
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let headChecked = false;
  let lastEmitAt = 0;
  let stallTimer: ReturnType<typeof setTimeout> | null = null;

  const resetStallTimer = () => {
    if (stallTimer !== null) clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      abortController.abort(new Error(`หมดเวลาเชื่อมต่อขณะโหลด ${extractAssetFileName(logicalPath)}`));
    }, CHUNK_STALL_TIMEOUT_MS);
  };

  onBytes?.(0, expectedTotal, { fromCache: false });
  resetStallTimer();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      resetStallTimer();
      if (!value) continue;
      if (!headChecked && value.byteLength > 0) {
        headChecked = true;
        assertValidBinaryOrImageResponse(res, value, logicalPath, resolvedUrl);
      }
      chunks.push(value);
      loaded += value.byteLength;

      const now = performance.now();
      if (now - lastEmitAt >= 45) {
        lastEmitAt = now;
        const reportedTotal = Math.max(expectedTotal, loaded);
        onBytes?.(loaded, reportedTotal, { fromCache: false });
      }
    }
  } finally {
    if (stallTimer !== null) clearTimeout(stallTimer);
    try {
      reader.releaseLock();
    } catch {
      // Ignore lock release errors
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  assertValidBinaryOrImageResponse(res, merged, logicalPath, resolvedUrl);
  const finalTotal = Math.max(expectedTotal, loaded);
  onBytes?.(finalTotal, finalTotal, { fromCache: false });
  return merged.buffer;
}

async function fetchSingleAttempt(
  logicalPath: string,
  resolvedUrl: string,
  fallbackBytes: number,
  attempt: number,
  onBytes?: (loaded: number, total: number, meta?: AssetFetchMeta) => void,
): Promise<ArrayBuffer> {
  const fileName = extractAssetFileName(logicalPath);
  const abortController = new AbortController();
  const connectTimer = setTimeout(() => {
    abortController.abort(new Error(`Timeout fetching ${fileName} (${resolvedUrl})`));
  }, CHUNK_STALL_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(resolvedUrl, {
      signal: abortController.signal,
      mode: 'cors',
      cache: forceReloadNextPass || attempt > 0 ? 'reload' : 'default',
    });
  } finally {
    clearTimeout(connectTimer);
  }

  if (!res.ok) {
    throw new Error(
      `ไฟล์ ${fileName} โหลดไม่สำเร็จ (${resolvedUrl}): HTTP ${res.status} ${res.statusText || ''}`.trim(),
    );
  }

  // Catch HTML Content-Type upfront before reading body
  assertValidBinaryOrImageResponse(res, new Uint8Array(0), logicalPath, resolvedUrl);

  const headerLen = Number(res.headers.get('content-length') ?? '0');
  const isCompressed = Boolean(res.headers.get('content-encoding'));
  const expectedTotal =
    !isCompressed && Number.isFinite(headerLen) && headerLen > 0
      ? headerLen
      : fallbackBytes;

  try {
    let buffer: ArrayBuffer;
    if (attempt >= MAX_DOWNLOAD_ATTEMPTS - 1) {
      buffer = await res.arrayBuffer();
      assertValidBinaryOrImageResponse(res, buffer, logicalPath, resolvedUrl);
      const finalTotal = Math.max(expectedTotal, buffer.byteLength);
      onBytes?.(finalTotal, finalTotal, { fromCache: false });
    } else {
      buffer = await readResponseBufferWithProgress(
        res,
        expectedTotal,
        logicalPath,
        resolvedUrl,
        abortController,
        onBytes,
      );
    }

    if (logicalPath.toLowerCase().endsWith('.glb')) {
      assertValidGlbMagic(buffer, logicalPath, resolvedUrl);
    }
    return buffer;
  } catch (err) {
    abortController.abort();
    throw err;
  }
}

export async function fetchArrayBufferWithProgress(
  logicalPath: string,
  onBytes?: (loaded: number, total: number, meta?: AssetFetchMeta) => void,
): Promise<ArrayBuffer> {
  const fallbackBytes = getKnownModelBytes(logicalPath);
  const fileName = extractAssetFileName(logicalPath);
  const patchRefSig = getPatchRefSignature();
  const cacheKey = makePatchCacheKey(logicalPath);
  const cache = await openPatchCacheSafe();

  if (cache && !forceReloadNextPass) {
    try {
      const cachedRes = await cache.match(cacheKey);
      if (cachedRes && cachedRes.ok) {
        const cachedSig = cachedRes.headers.get('X-Patch-Ref');
        const cachedBuf = await cachedRes.arrayBuffer();
        const isGlbValid =
          !logicalPath.toLowerCase().endsWith('.glb') ||
          (cachedBuf.byteLength >= 12 && new DataView(cachedBuf).getUint32(0, true) === 0x46546c67);
        if (cachedBuf.byteLength > 0 && cachedSig === patchRefSig && isGlbValid) {
          clearAssetLoadFailures(logicalPath);
          const finalTotal = Math.max(fallbackBytes, cachedBuf.byteLength);
          onBytes?.(finalTotal, finalTotal, { fromCache: true });
          return cachedBuf;
        }
        await cache.delete(cacheKey).catch(() => {});
      }
    } catch {
      // Fall through to network fetch if Cache match fails
    }
  }

  const existingInFlight = inFlightNetworkFetches.get(logicalPath);
  if (existingInFlight) {
    const buf = await existingInFlight;
    const finalTotal = Math.max(fallbackBytes, buf.byteLength);
    onBytes?.(finalTotal, finalTotal, { fromCache: true });
    return buf;
  }

  const transferPromise = (async (): Promise<ArrayBuffer> => {
    await acquireNetworkDownloadSlot();
    try {
      let lastError: unknown = null;
      let lastTriedUrl = resolveAssetUrl(logicalPath);
      const forceFreshQuery = forceReloadNextPass;

      for (let attempt = 0; attempt < MAX_DOWNLOAD_ATTEMPTS; attempt++) {
        const candidates = resolveAssetCandidates(logicalPath, {
          forceFresh: forceFreshQuery || attempt > 0,
          cacheBustKey: attempt > 0 ? `${Date.now()}_${attempt}` : undefined,
        });
        const candidateUrl = candidates[attempt % Math.max(1, candidates.length)] || lastTriedUrl;
        lastTriedUrl = candidateUrl;

        try {
          const buffer = await fetchSingleAttempt(
            logicalPath,
            candidateUrl,
            fallbackBytes,
            attempt,
            onBytes,
          );
          clearAssetLoadFailures(logicalPath);
          if (cache && buffer.byteLength > 0) {
            try {
              await cache.put(
                cacheKey,
                new Response(buffer.slice(0), {
                  status: 200,
                  headers: {
                    'Content-Type': 'model/gltf-binary',
                    'Content-Length': String(buffer.byteLength),
                    'X-Patch-Ref': patchRefSig,
                    'X-Resolved-Url': candidateUrl,
                  },
                }),
              );
            } catch {
              // Ignore cache storage quota errors so gameplay continues
            }
          }
          return buffer;
        } catch (err) {
          lastError = err;
          if (attempt < MAX_DOWNLOAD_ATTEMPTS - 1) {
            await waitMs(320 * Math.pow(2, attempt));
          }
        }
      }

      const reason =
        lastError instanceof Error
          ? lastError.message
          : `ไม่สามารถดาวน์โหลดไฟล์ "${fileName}" จาก ${lastTriedUrl} ได้`;
      recordAssetLoadFailure(logicalPath, lastTriedUrl, reason);
      throw new Error(reason);
    } finally {
      releaseNetworkDownloadSlot();
      inFlightNetworkFetches.delete(logicalPath);
    }
  })();

  inFlightNetworkFetches.set(logicalPath, transferPromise);
  return transferPromise;
}

export async function fetchOptionalArrayBuffer(
  logicalPath: string,
  onBytes?: (loaded: number, total: number, meta?: AssetFetchMeta) => void,
): Promise<ArrayBuffer | null> {
  const fallbackBytes = getKnownModelBytes(logicalPath);
  const patchRefSig = getPatchRefSignature();
  const cacheKey = makePatchCacheKey(logicalPath);
  const cache = await openPatchCacheSafe();

  if (cache && !forceReloadNextPass) {
    try {
      const cachedRes = await cache.match(cacheKey);
      if (cachedRes && cachedRes.ok) {
        const cachedSig = cachedRes.headers.get('X-Patch-Ref');
        const cachedBuf = await cachedRes.arrayBuffer();
        const isGlbValid =
          !logicalPath.toLowerCase().endsWith('.glb') ||
          (cachedBuf.byteLength >= 12 && new DataView(cachedBuf).getUint32(0, true) === 0x46546c67);
        if (cachedBuf.byteLength > 0 && cachedSig === patchRefSig && isGlbValid) {
          clearAssetLoadFailures(logicalPath);
          const finalTotal = Math.max(fallbackBytes, cachedBuf.byteLength);
          onBytes?.(finalTotal, finalTotal, { fromCache: true });
          return cachedBuf;
        }
      }
    } catch {
      // Fall through to optional remote check
    }
  }

  const candidates = resolveAssetCandidates(logicalPath, {
    forceFresh: forceReloadNextPass,
  });

  for (let i = 0; i < candidates.length; i++) {
    const candidateUrl = candidates[i];
    try {
      const buffer = await fetchSingleAttempt(
        logicalPath,
        candidateUrl,
        fallbackBytes,
        i,
        onBytes,
      );
      clearAssetLoadFailures(logicalPath);
      if (cache && buffer.byteLength > 0) {
        try {
          await cache.put(
            cacheKey,
            new Response(buffer.slice(0), {
              status: 200,
              headers: {
                'Content-Type': 'model/gltf-binary',
                'Content-Length': String(buffer.byteLength),
                'X-Patch-Ref': patchRefSig,
                'X-Resolved-Url': candidateUrl,
              },
            }),
          );
        } catch {
          // Ignore cache quota errors
        }
      }
      return buffer;
    } catch {
      // Optional asset missing or unavailable (e.g., 404 before pushed to GitHub) — allow fallback
    }
  }

  return null;
}

export async function fetchAndValidateImageAsset(
  logicalPath: string,
  forceReload = false,
): Promise<{ ok: boolean; url: string; error?: string }> {
  const candidates = resolveAssetCandidates(logicalPath, {
    forceFresh: forceReload || forceReloadNextPass,
  });
  let lastUrl = candidates[0] ?? resolveAssetUrl(logicalPath);
  let lastReason = 'โหลดรูปภาพไม่สำเร็จ';

  for (const candidateUrl of candidates) {
    lastUrl = candidateUrl;
    try {
      const res = await fetch(candidateUrl, {
        mode: 'cors',
        cache: forceReload || forceReloadNextPass ? 'reload' : 'default',
      });
      if (!res.ok) {
        lastReason = `ไฟล์ ${extractAssetFileName(logicalPath)} โหลดไม่สำเร็จ (${candidateUrl}): HTTP ${res.status}`;
        continue;
      }
      const headBuf = await res.arrayBuffer();
      assertValidBinaryOrImageResponse(res, headBuf, logicalPath, candidateUrl);
      if (headBuf.byteLength === 0) {
        lastReason = `ไฟล์ ${extractAssetFileName(logicalPath)} ว่างเปล่า (0 bytes) (${candidateUrl})`;
        continue;
      }
      clearAssetLoadFailures(logicalPath);
      return { ok: true, url: candidateUrl };
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
    }
  }

  recordAssetLoadFailure(logicalPath, lastUrl, lastReason);
  return { ok: false, url: lastUrl, error: lastReason };
}

export function parseGlbArrayBuffer(
  loader: GLTFLoader,
  buffer: ArrayBuffer,
  resourcePath = '',
): Promise<GLTF> {
  return new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, resourcePath, resolve, reject);
  });
}
