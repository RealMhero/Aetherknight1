export type AssetCdnMode = 'raw' | 'jsdelivr';

export interface GitHubAssetConfig {
  owner: string;
  repo: string;
  branch: string;
  preferredCdn: AssetCdnMode;
  patchVersion: string;
  cacheBustToken: string;
  assetOverrides: Record<string, string>;
}

export interface AssetLoadErrorDetail {
  id: string;
  fileName: string;
  logicalPath: string;
  url: string;
  reason: string;
  isHtmlResponse: boolean;
  timestamp: number;
}

export const TRANSFORM_SCROLL_ICON_URL =
  'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEg3yJdDTk5ZzPogEnEIddBiGH_hiCNZ37UyoMx6cX7lXddMfPi3erp_-AQB1E8vhv4s41Cs553QJ-QTXd5WnN0T_cqFsLy656-0jrpGq0HCr4xg3W_y8JH1T9HOVEwKyhxrCUyZckmgOI6VsLt_ApCybRuo57rJf0PQwgcIgC9kdejxBwlZyHSs8Y-wh73T/s2304/3806.png';

export const DIVINE_ELIXIR_ICON_URL =
  'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhWg2D2L832MK6CXFuiVRdiuQeyX8CO84BqB_lEmA56biqGQgK-l7p5k4Ju7kUHLSqa5E_2uuUp_Ju9cEnekmrT056jpQNUZO59yb38yULCLbMJWJl5VmbPNTTrItU4zENPIoB90KRH6-WERTjH22GQVGps5JsFupTCuNYTMvr7LK9FfuaWMmtg_lMFeLb_/s2048/3804.png';

export const NAMEPLATE_FRAME_URL =
  'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEj5ENgyfILzcC2Hz6nNiWPCvZFwtYjuCfbNUuCe2TAct0wwSzRQx66Yqz6ov0LRQkLBs22To3Kwd06V82PJvj5RDAKSHZsopPIxBfrEfrzTbEtRg1QAN9RvPS6GMP4zrzreUel9vnpAK8R5Z_xBbD_odQczaQSPKNs12VNCoM7qC4pwPUjkwaP1k4zU64dF/s2688/3805.png';

export const DEFAULT_GITHUB_ASSET_CONFIG: Readonly<GitHubAssetConfig> = {
  owner: 'RealMhero',
  repo: 'atk-th-s1',
  branch: 'main',
  preferredCdn: 'raw',
  patchVersion: '2111ktA-v4',
  cacheBustToken: '',
  assetOverrides: {},
};

const RUNTIME_CONFIG_STORAGE_KEY = 'aetherknight_github_asset_config_v1';

const runtimeConfig: GitHubAssetConfig = {
  owner: DEFAULT_GITHUB_ASSET_CONFIG.owner,
  repo: DEFAULT_GITHUB_ASSET_CONFIG.repo,
  branch: DEFAULT_GITHUB_ASSET_CONFIG.branch,
  preferredCdn: DEFAULT_GITHUB_ASSET_CONFIG.preferredCdn,
  patchVersion: DEFAULT_GITHUB_ASSET_CONFIG.patchVersion,
  cacheBustToken: '',
  assetOverrides: {},
};

function sanitizeRepoToken(value: unknown, fallback: string, allowSlash = false): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const re = allowSlash ? /^[a-zA-Z0-9._/-]+$/ : /^[a-zA-Z0-9._-]+$/;
  if (!trimmed || !re.test(trimmed)) return fallback;
  return trimmed.slice(0, 80);
}

function hydrateRuntimeConfigFromStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<GitHubAssetConfig>;
    runtimeConfig.owner = sanitizeRepoToken(parsed.owner, DEFAULT_GITHUB_ASSET_CONFIG.owner);
    runtimeConfig.repo = sanitizeRepoToken(parsed.repo, DEFAULT_GITHUB_ASSET_CONFIG.repo);
    runtimeConfig.branch = sanitizeRepoToken(
      parsed.branch,
      DEFAULT_GITHUB_ASSET_CONFIG.branch,
      true,
    );
    runtimeConfig.preferredCdn =
      parsed.preferredCdn === 'jsdelivr' || parsed.preferredCdn === 'raw'
        ? parsed.preferredCdn
        : DEFAULT_GITHUB_ASSET_CONFIG.preferredCdn;
    runtimeConfig.patchVersion = sanitizeRepoToken(
      parsed.patchVersion,
      DEFAULT_GITHUB_ASSET_CONFIG.patchVersion,
    );
    runtimeConfig.cacheBustToken =
      typeof parsed.cacheBustToken === 'string' ? parsed.cacheBustToken.slice(0, 48) : '';
    if (parsed.assetOverrides && typeof parsed.assetOverrides === 'object') {
      const cleanOverrides: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.assetOverrides)) {
        if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) {
          cleanOverrides[k] = v.trim();
        }
      }
      runtimeConfig.assetOverrides = cleanOverrides;
    }
  } catch {
    // Ignore malformed stored asset config
  }
}

hydrateRuntimeConfigFromStorage();

function persistRuntimeConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(runtimeConfig));
  } catch {
    // Ignore storage quota issues
  }
}

const configListeners = new Set<(cfg: Readonly<GitHubAssetConfig>) => void>();

export function getRuntimeAssetConfig(): Readonly<GitHubAssetConfig> {
  return {
    ...runtimeConfig,
    assetOverrides: { ...runtimeConfig.assetOverrides },
  };
}

export function subscribeRuntimeAssetConfig(
  listener: (cfg: Readonly<GitHubAssetConfig>) => void,
): () => void {
  configListeners.add(listener);
  return () => {
    configListeners.delete(listener);
  };
}

export function updateRuntimeAssetConfig(
  patch: Partial<GitHubAssetConfig>,
): { configChanged: boolean; versionChanged: boolean } {
  const prevVersion = runtimeConfig.patchVersion;
  const prevKey = `${runtimeConfig.owner}/${runtimeConfig.repo}@${runtimeConfig.branch}:${runtimeConfig.preferredCdn}`;

  if (patch.owner !== undefined) {
    runtimeConfig.owner = sanitizeRepoToken(patch.owner, DEFAULT_GITHUB_ASSET_CONFIG.owner);
  }
  if (patch.repo !== undefined) {
    runtimeConfig.repo = sanitizeRepoToken(patch.repo, DEFAULT_GITHUB_ASSET_CONFIG.repo);
  }
  if (patch.branch !== undefined) {
    runtimeConfig.branch = sanitizeRepoToken(patch.branch, DEFAULT_GITHUB_ASSET_CONFIG.branch, true);
  }
  if (patch.preferredCdn === 'raw' || patch.preferredCdn === 'jsdelivr') {
    runtimeConfig.preferredCdn = patch.preferredCdn;
  }
  if (patch.patchVersion !== undefined) {
    runtimeConfig.patchVersion = sanitizeRepoToken(
      patch.patchVersion,
      DEFAULT_GITHUB_ASSET_CONFIG.patchVersion,
    );
  }
  if (patch.cacheBustToken !== undefined) {
    runtimeConfig.cacheBustToken = String(patch.cacheBustToken).trim().slice(0, 48);
  }
  if (patch.assetOverrides && typeof patch.assetOverrides === 'object') {
    const cleanOverrides: Record<string, string> = {};
    for (const [k, v] of Object.entries(patch.assetOverrides)) {
      if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) {
        cleanOverrides[k] = v.trim();
      }
    }
    runtimeConfig.assetOverrides = cleanOverrides;
  }

  const nextKey = `${runtimeConfig.owner}/${runtimeConfig.repo}@${runtimeConfig.branch}:${runtimeConfig.preferredCdn}`;
  const versionChanged = prevVersion !== runtimeConfig.patchVersion;
  const configChanged = versionChanged || prevKey !== nextKey;

  if (versionChanged && !patch.cacheBustToken) {
    runtimeConfig.cacheBustToken = String(Date.now());
  }

  persistRuntimeConfig();
  const snap = getRuntimeAssetConfig();
  configListeners.forEach((cb) => cb(snap));
  return { configChanged, versionChanged };
}

export function bumpCacheBustToken(): string {
  const next = String(Date.now());
  runtimeConfig.cacheBustToken = next;
  persistRuntimeConfig();
  const snap = getRuntimeAssetConfig();
  configListeners.forEach((cb) => cb(snap));
  return next;
}

export function resetRuntimeAssetConfig(): void {
  runtimeConfig.owner = DEFAULT_GITHUB_ASSET_CONFIG.owner;
  runtimeConfig.repo = DEFAULT_GITHUB_ASSET_CONFIG.repo;
  runtimeConfig.branch = DEFAULT_GITHUB_ASSET_CONFIG.branch;
  runtimeConfig.preferredCdn = DEFAULT_GITHUB_ASSET_CONFIG.preferredCdn;
  runtimeConfig.patchVersion = DEFAULT_GITHUB_ASSET_CONFIG.patchVersion;
  runtimeConfig.cacheBustToken = '';
  runtimeConfig.assetOverrides = {};
  persistRuntimeConfig();
  const snap = getRuntimeAssetConfig();
  configListeners.forEach((cb) => cb(snap));
}

export function mapLogicalPathToRepoPath(logicalPath: string): string {
  const cleaned = logicalPath.trim().replace(/^\/+/, '');
  if (
    cleaned.startsWith('models/') ||
    cleaned.startsWith('ui/') ||
    cleaned === 'favicon.ico' ||
    cleaned === 'manifest.webmanifest'
  ) {
    return `public/${cleaned}`;
  }
  return cleaned;
}

export function buildGitHubRawUrl(
  repoRelPath: string,
  cfg: Readonly<GitHubAssetConfig> = runtimeConfig,
): string {
  const cleanRel = repoRelPath.replace(/^\/+/, '');
  return `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}/${cleanRel}`;
}

export function buildJsDelivrUrl(
  repoRelPath: string,
  cfg: Readonly<GitHubAssetConfig> = runtimeConfig,
): string {
  const cleanRel = repoRelPath.replace(/^\/+/, '');
  return `https://cdn.jsdelivr.net/gh/${cfg.owner}/${cfg.repo}@${cfg.branch}/${cleanRel}`;
}

function appendCacheQuery(
  rawUrl: string,
  cfg: Readonly<GitHubAssetConfig>,
  opts?: { forceFresh?: boolean; cacheBustKey?: string | number; noQuery?: boolean },
): string {
  if (opts?.noQuery) return rawUrl;
  const params = new URLSearchParams();
  if (cfg.patchVersion) {
    params.set('v', cfg.patchVersion);
  }
  const cb = opts?.cacheBustKey ?? (opts?.forceFresh ? Date.now() : cfg.cacheBustToken);
  if (cb) {
    params.set('cb', String(cb));
  }
  const qs = params.toString();
  if (!qs) return rawUrl;
  return rawUrl.includes('?') ? `${rawUrl}&${qs}` : `${rawUrl}?${qs}`;
}

export function resolveAssetUrl(
  logicalPath: string,
  opts?: {
    cdn?: AssetCdnMode;
    forceFresh?: boolean;
    cacheBustKey?: string | number;
    noQuery?: boolean;
  },
): string {
  const trimmed = logicalPath.trim();
  if (!trimmed) return trimmed;
  if (/^(https?:|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }

  const override = runtimeConfig.assetOverrides[trimmed];
  if (override) {
    return appendCacheQuery(override, runtimeConfig, opts);
  }

  const repoRel = mapLogicalPathToRepoPath(trimmed);
  const cdn = opts?.cdn ?? runtimeConfig.preferredCdn;
  const base =
    cdn === 'jsdelivr'
      ? buildJsDelivrUrl(repoRel, runtimeConfig)
      : buildGitHubRawUrl(repoRel, runtimeConfig);
  return appendCacheQuery(base, runtimeConfig, opts);
}

export function resolveAssetCandidates(
  logicalPath: string,
  opts?: { forceFresh?: boolean; cacheBustKey?: string | number },
): string[] {
  const trimmed = logicalPath.trim();
  if (!trimmed) return [];
  if (/^(https?:|data:|blob:)/i.test(trimmed)) {
    return [trimmed];
  }

  const candidates: string[] = [];
  const override = runtimeConfig.assetOverrides[trimmed];
  if (override) {
    candidates.push(appendCacheQuery(override, runtimeConfig, opts));
  }

  const repoRel = mapLogicalPathToRepoPath(trimmed);
  const rawUrl = appendCacheQuery(buildGitHubRawUrl(repoRel, runtimeConfig), runtimeConfig, opts);
  const jsdelivrUrl = appendCacheQuery(
    buildJsDelivrUrl(repoRel, runtimeConfig),
    runtimeConfig,
    opts,
  );

  if (runtimeConfig.preferredCdn === 'jsdelivr') {
    candidates.push(jsdelivrUrl, rawUrl);
  } else {
    candidates.push(rawUrl, jsdelivrUrl);
  }

  return Array.from(new Set(candidates));
}

export function extractAssetFileName(pathOrUrl: string): string {
  const withoutQuery = pathOrUrl.split('?')[0].split('#')[0];
  return withoutQuery.split('/').pop() || pathOrUrl;
}

export function isHtmlContentSample(sampleText: string): boolean {
  const trimmed = sampleText.trimStart().slice(0, 160).toLowerCase();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body') ||
    trimmed.startsWith('<script') ||
    trimmed.startsWith('<!--')
  );
}

export function assertValidBinaryOrImageResponse(
  res: Response,
  sample: ArrayBuffer | Uint8Array | string,
  logicalPathOrFileName: string,
  resolvedUrl: string,
): void {
  const fileName = extractAssetFileName(logicalPathOrFileName);
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (
    contentType.includes('text/html') ||
    contentType.includes('application/xhtml+xml')
  ) {
    throw new Error(
      `ไฟล์ ${fileName} โหลดไม่สำเร็จ (${resolvedUrl}): เซิร์ฟเวอร์ส่งหน้า HTML กลับมาแทนไฟล์จริง (${contentType}) อาจเป็น 404 หรือ Path/Branch ไม่ถูกต้อง`,
    );
  }

  let sampleStr = '';
  if (typeof sample === 'string') {
    sampleStr = sample;
  } else {
    const view = sample instanceof Uint8Array ? sample : new Uint8Array(sample);
    const slice = view.subarray(0, Math.min(256, view.byteLength));
    sampleStr = new TextDecoder('utf-8', { fatal: false }).decode(slice);
  }

  if (isHtmlContentSample(sampleStr)) {
    throw new Error(
      `ไฟล์ ${fileName} โหลดไม่สำเร็จ (${resolvedUrl}): เนื้อหาตอบกลับเป็น HTML แทนไฟล์ไบนารี (ตรวจพบแท็ก HTML — อาจเป็นหน้า 404 หรือ Path ผิด)`,
    );
  }
}

export function assertValidGlbMagic(
  buffer: ArrayBuffer,
  logicalPathOrFileName: string,
  resolvedUrl: string,
): void {
  const fileName = extractAssetFileName(logicalPathOrFileName);
  if (buffer.byteLength < 12) {
    throw new Error(
      `ไฟล์ ${fileName} โหลดไม่สำเร็จ (${resolvedUrl}): ขนาดไฟล์เล็กผิดปกติ (${buffer.byteLength} bytes)`,
    );
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) {
    const headText = new TextDecoder('utf-8', { fatal: false }).decode(
      new Uint8Array(buffer, 0, Math.min(180, buffer.byteLength)),
    );
    if (isHtmlContentSample(headText)) {
      throw new Error(
        `ไฟล์ ${fileName} โหลดไม่สำเร็จ (${resolvedUrl}): เซิร์ฟเวอร์ส่งหน้า HTML กลับมาแทนไฟล์โมเดล .glb`,
      );
    }
    throw new Error(
      `ไฟล์ ${fileName} ไม่ใช่รูปแบบ .glb ที่ถูกต้อง (${resolvedUrl})`,
    );
  }
}

const assetLoadFailures = new Map<string, AssetLoadErrorDetail>();
const errorListeners = new Set<(errors: AssetLoadErrorDetail[]) => void>();

export function getAssetLoadFailures(): AssetLoadErrorDetail[] {
  return Array.from(assetLoadFailures.values());
}

export function subscribeAssetLoadFailures(
  listener: (errors: AssetLoadErrorDetail[]) => void,
): () => void {
  errorListeners.add(listener);
  listener(getAssetLoadFailures());
  return () => {
    errorListeners.delete(listener);
  };
}

function notifyErrorListeners(): void {
  const list = getAssetLoadFailures();
  errorListeners.forEach((cb) => cb(list));
}

export function clearAssetLoadFailures(logicalPath?: string): void {
  if (logicalPath) {
    if (assetLoadFailures.delete(logicalPath)) {
      notifyErrorListeners();
    }
    return;
  }
  if (assetLoadFailures.size > 0) {
    assetLoadFailures.clear();
    notifyErrorListeners();
  }
}

export function recordAssetLoadFailure(
  logicalPath: string,
  resolvedUrl: string,
  reason: string,
): AssetLoadErrorDetail {
  const detail: AssetLoadErrorDetail = {
    id: `${logicalPath}_${Date.now()}`,
    fileName: extractAssetFileName(logicalPath),
    logicalPath,
    url: resolvedUrl,
    reason,
    isHtmlResponse: reason.includes('HTML') || reason.includes('text/html'),
    timestamp: Date.now(),
  };
  assetLoadFailures.set(logicalPath, detail);
  notifyErrorListeners();
  return detail;
}

export const KNOWN_MODEL_BYTES: Record<string, number> = {
  '/models/hero-v2.glb': 13427472,
  '/models/setlv1-v1.glb': 13016756,
  '/models/setlv10-v1.glb': 16506852,
  '/models/setlv20-v1.glb': 16679692,
  '/models/setlv30-v1.glb': 15785916,
  '/models/setlv40-v1.glb': 20668852,
  '/models/aura-v1.glb': 3672184,
  '/models/flyaura-v1.glb': 3134428,
  '/models/swordaura.glb': 15322404,
  '/models/bowaura.glb': 21838412,
  '/models/npc1-v1.glb': 15165852,
  '/models/npc2-v1.glb': 20545812,
  '/models/npc3-v1.glb': 18438940,
  '/models/npc4-v1.glb': 17455508,
  '/models/npcyam-v1.glb': 13892124,
  '/models/tonmai1-v1.glb': 1975948,
  '/models/mon3.glb': 23672476,
  '/models/mon6-v1.glb': 7291416,
  '/models/mon11-v1.glb': 7883880,
  '/models/boss15.glb': 22156860,
  '/models/mon20-v1.glb': 18389588,
  '/models/mon24-v1.glb': 12628756,
  '/models/mon27-v1.glb': 14362116,
  '/models/boss31-v1.glb': 18518188,
  '/models/mon33-v1.glb': 18002972,
  '/models/mon44-v1.glb': 19823940,
  '/models/boss50-v1.glb': 20817364,
};

export const KNOWN_MODEL_LABELS: Record<string, string> = {
  '/models/hero-v2.glb': 'ตัวละครหลัก (hero-v2.glb)',
  '/models/setlv1-v1.glb': 'ชุดเกราะ Lv.1 (setlv1-v1.glb)',
  '/models/setlv10-v1.glb': 'ชุดเกราะ Lv.10 (setlv10-v1.glb)',
  '/models/setlv20-v1.glb': 'ชุดเกราะ Lv.20 (setlv20-v1.glb)',
  '/models/setlv30-v1.glb': 'ชุดเกราะ Lv.30 (setlv30-v1.glb)',
  '/models/setlv40-v1.glb': 'ชุดเกราะ Lv.40 (setlv40-v1.glb)',
  '/models/setlv50-v1.glb': 'ชุดเกราะ Lv.50 (setlv50-v1.glb)',
  '/models/aura-v1.glb': 'ร่างแปลงเทพเซราฟิม (aura-v1.glb)',
  '/models/flyaura-v1.glb': 'ปีกเทพเซราฟิม (flyaura-v1.glb)',
  '/models/swordaura.glb': 'ดาบออร่าแปลงร่าง (swordaura.glb)',
  '/models/bowaura.glb': 'ธนูออร่าแปลงร่าง (bowaura.glb)',
  '/models/npc1-v1.glb': 'NPC ช่างตีเหล็ก (npc1-v1.glb)',
  '/models/npc2-v1.glb': 'NPC ร้านขายของ (npc2-v1.glb)',
  '/models/npc3-v1.glb': 'NPC มาสเตอร์สกิล (npc3-v1.glb)',
  '/models/npc4-v1.glb': 'NPC หัวหน้าหมู่บ้าน (npc4-v1.glb)',
  '/models/npcyam-v1.glb': 'ทหารยามประจำหมู่บ้าน (npcyam-v1.glb)',
  '/models/tonmai1-v1.glb': 'ต้นไม้ 3 มิติ (tonmai1-v1.glb)',
  '/models/mon3.glb': 'กวางป่า Lv.3 (mon3.glb)',
  '/models/mon6-v1.glb': 'หมาป่าทมิฬ Lv.6 (mon6-v1.glb)',
  '/models/mon11-v1.glb': 'หมีเกราะเหล็ก Lv.11 (mon11-v1.glb)',
  '/models/boss15.glb': 'บอสเสือดำปีศาจ Lv.18 (boss15.glb)',
  '/models/mon20-v1.glb': 'ค้างคาวปีศาจ Lv.20 (mon20-v1.glb)',
  '/models/mon24-v1.glb': 'แมงมุมยักษ์ Lv.24 (mon24-v1.glb)',
  '/models/mon27-v1.glb': 'อสรพิษปีศาจ Lv.27 (mon27-v1.glb)',
  '/models/boss31-v1.glb': 'บอสหนอนยักษ์ปีศาจ Lv.31 (boss31-v1.glb)',
  '/models/mon33-v1.glb': 'นักรบโครงกระดูก Lv.33 (mon33-v1.glb)',
  '/models/mon44-v1.glb': 'ภูตวิญญาณแค้น Lv.44 (mon44-v1.glb)',
  '/models/boss50-v1.glb': 'บอสปีศาจยักษ์แดง Lv.50 (boss50-v1.glb)',
};

export const ALL_PRELOAD_MODEL_URLS = Object.keys(KNOWN_MODEL_BYTES);

export const PRELOAD_IMAGE_ASSETS: readonly string[] = [
  '/src/assets/images/aetherknight_hero_bg_1796748597484.jpg',
  '/ui/home-logo.webp',
  '/src/assets/images/map_scene_village_1796758157907.jpg',
  '/src/assets/images/map_scene_heaven_forest_1796758157903.jpg',
  '/src/assets/images/map_scene_demon_cave_1796758158653.jpg',
  '/src/assets/images/map_scene_ghost_wasteland_1796758157629.jpg',
  '/ui/player-frame.webp',
  '/ui/boss-frame.webp',
  '/ui/btn-attack.webp',
  '/ui/btn-bow-attack.webp',
  '/ui/btn-jump.webp',
  '/ui/btn-slide.webp',
  '/ui/btn-transform.webp',
  '/ui/btn-dual-sword.webp',
  '/ui/btn-bow.webp',
  '/ui/btn-sword-shield.webp',
  '/ui/btn-potion.webp',
  '/ui/drops/chest-open.webp',
  '/ui/drops/chest-closed.webp',
  '/ui/drops/gold-pile-large.webp',
  '/ui/drops/gold-stack.webp',
  '/ui/drops/gold-pile-small.webp',
  '/ui/drops/gold-coin.webp',
  '/ui/drops/hp-potion.webp',
  '/ui/drops/exp-potion.webp',
  '/ui/drops/warp-scroll.webp',
  '/ui/drops/ancient-key.webp',
  '/ui/drops/magic-gem.webp',
  '/ui/drops/magic-scroll.webp',
  '/ui/drops/crystal-seal-ore.webp',
  '/ui/drops/upgrade-stone-normal.webp',
  '/ui/drops/upgrade-stone-high.webp',
  '/ui/drops/upgrade-stone-super.webp',
  '/ui/drops/mining-gloves.webp',
  '/ui/gear-btn.webp',
  '/ui/menu-bag.webp',
  '/ui/menu-knight.webp',
  '/ui/menu-skills.webp',
  '/ui/menu-quests.webp',
  '/ui/menu-shop.webp',
  '/ui/menu-rank.webp',
  '/ui/bag-window.webp',
  '/ui/joystick-base.webp',
  '/ui/joystick-knob.webp',
  '/ui/skills-rack.webp',
  '/ui/scroll-tab.webp',
  '/ui/modal-top.webp',
  '/ui/modal-mid.webp',
  '/ui/modal-bot.webp',
  '/ui/skills/normal_sword_1.webp',
  '/ui/skills/normal_sword_2.webp',
  '/ui/skills/normal_sword_3.webp',
  '/ui/skills/normal_sword_4.webp',
  '/ui/skills/normal_bow_1.webp',
  '/ui/skills/normal_bow_2.webp',
  '/ui/skills/normal_bow_3.webp',
  '/ui/skills/normal_bow_4.webp',
  '/ui/skills/seraph_sword_1.webp',
  '/ui/skills/seraph_sword_2.webp',
  '/ui/skills/seraph_sword_3.webp',
  '/ui/skills/seraph_sword_4.webp',
  '/ui/skills/seraph_bow_1.webp',
  '/ui/skills/seraph_bow_2.webp',
  '/ui/skills/seraph_bow_3.webp',
  '/ui/skills/seraph_bow_4.webp',
  '/ui/sets/lv1_helm.webp',
  '/ui/sets/lv1_armor.webp',
  '/ui/sets/lv1_arms.webp',
  '/ui/sets/lv1_boots.webp',
  '/ui/sets/lv10_helm.webp',
  '/ui/sets/lv10_armor.webp',
  '/ui/sets/lv10_arms.webp',
  '/ui/sets/lv10_boots.webp',
  '/ui/sets/lv20_helm.webp',
  '/ui/sets/lv20_armor.webp',
  '/ui/sets/lv20_arms.webp',
  '/ui/sets/lv20_boots.webp',
  '/ui/sets/lv30_helm.webp',
  '/ui/sets/lv30_armor.webp',
  '/ui/sets/lv30_arms.webp',
  '/ui/sets/lv30_boots.webp',
  '/ui/sets/lv40_helm.webp',
  '/ui/sets/lv40_armor.webp',
  '/ui/sets/lv40_arms.webp',
  '/ui/sets/lv40_boots.webp',
  '/ui/sets/lv50_helm.webp',
  '/ui/sets/lv50_armor.webp',
  '/ui/sets/lv50_arms.webp',
  '/ui/sets/lv50_boots.webp',
  '/ui/sets/starter_ring.webp',
  '/ui/sets/starter_neck.webp',
  '/ui/sets/starter_sword.webp',
  '/ui/sets/starter_bow.webp',
  '/ui/sets/kings1_ring.webp',
  '/ui/sets/kings1_neck.webp',
  '/ui/sets/kings1_sword.webp',
  '/ui/sets/kings1_bow.webp',
  '/ui/sets/kings2_ring.webp',
  '/ui/sets/kings2_neck.webp',
  '/ui/sets/kings2_sword.webp',
  '/ui/sets/kings2_bow.webp',
  TRANSFORM_SCROLL_ICON_URL,
  DIVINE_ELIXIR_ICON_URL,
  NAMEPLATE_FRAME_URL,
];
