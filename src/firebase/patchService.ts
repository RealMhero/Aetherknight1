import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes } from 'firebase/storage';
import {
  type AssetCdnMode,
  getRuntimeAssetConfig,
  type GitHubAssetConfig,
  updateRuntimeAssetConfig,
} from '../config/assetManifest';
import { auth, db, USE_REALTIME_DATABASE } from './client';
import { isAdminEmail } from '../game/mapData';

export const storage = getStorage();

export interface LivePatchManifest {
  owner: string;
  repo: string;
  branch: string;
  preferredCdn: AssetCdnMode;
  patchVersion: string;
  cacheBustToken: string;
  notes?: string;
  assetOverrides: Record<string, string>;
}

function parseManifestDoc(raw: Record<string, unknown> | undefined): Partial<GitHubAssetConfig> | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed: Partial<GitHubAssetConfig> = {};
  if (typeof raw.owner === 'string') parsed.owner = raw.owner;
  if (typeof raw.repo === 'string') parsed.repo = raw.repo;
  if (typeof raw.branch === 'string') parsed.branch = raw.branch;
  if (raw.preferredCdn === 'raw' || raw.preferredCdn === 'jsdelivr') {
    parsed.preferredCdn = raw.preferredCdn;
  }
  if (typeof raw.patchVersion === 'string') parsed.patchVersion = raw.patchVersion;
  if (typeof raw.cacheBustToken === 'string') parsed.cacheBustToken = raw.cacheBustToken;
  if (raw.assetOverrides && typeof raw.assetOverrides === 'object') {
    const cleanOverrides: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.assetOverrides as Record<string, unknown>)) {
      if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) {
        cleanOverrides[k] = v.trim();
      }
    }
    parsed.assetOverrides = cleanOverrides;
  }
  return parsed;
}

export async function syncLivePatchManifestFromCloud(): Promise<{
  applied: boolean;
  versionChanged: boolean;
  config: Readonly<GitHubAssetConfig>;
}> {
  if (USE_REALTIME_DATABASE) {
    return { applied: false, versionChanged: false, config: getRuntimeAssetConfig() };
  }
  try {
    const snap = await getDoc(doc(db, 'patchManifests', 'current'));
    if (!snap.exists()) {
      return { applied: false, versionChanged: false, config: getRuntimeAssetConfig() };
    }
    const parsed = parseManifestDoc(snap.data() as Record<string, unknown>);
    if (!parsed) {
      return { applied: false, versionChanged: false, config: getRuntimeAssetConfig() };
    }
    const { versionChanged } = updateRuntimeAssetConfig(parsed);
    return { applied: true, versionChanged, config: getRuntimeAssetConfig() };
  } catch {
    return { applied: false, versionChanged: false, config: getRuntimeAssetConfig() };
  }
}

export function subscribeToLivePatchManifest(
  onPatchVersionBump?: (cfg: Readonly<GitHubAssetConfig>) => void,
): Unsubscribe {
  if (USE_REALTIME_DATABASE) {
    return () => {};
  }
  return onSnapshot(
    doc(db, 'patchManifests', 'current'),
    (snap) => {
      if (!snap.exists()) return;
      const parsed = parseManifestDoc(snap.data() as Record<string, unknown>);
      if (!parsed) return;
      const { versionChanged } = updateRuntimeAssetConfig(parsed);
      if (versionChanged) {
        onPatchVersionBump?.(getRuntimeAssetConfig());
      }
    },
    () => {
      // Non-fatal: continue with cached/default GitHub manifest
    },
  );
}

export async function publishLivePatchManifest(manifest: LivePatchManifest): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email)) {
    throw new Error('เฉพาะบัญชีแอดมินที่ได้รับอนุญาตเท่านั้นจึงจะอัปเดตแพทช์กลางได้');
  }
  const cleanPayload = {
    owner: manifest.owner.trim().slice(0, 64),
    repo: manifest.repo.trim().slice(0, 64),
    branch: manifest.branch.trim().slice(0, 64),
    preferredCdn: (manifest.preferredCdn === 'jsdelivr' ? 'jsdelivr' : 'raw') as AssetCdnMode,
    patchVersion: manifest.patchVersion.trim().slice(0, 48),
    cacheBustToken: (manifest.cacheBustToken || String(Date.now())).trim().slice(0, 48),
    notes: (manifest.notes ?? '').trim().slice(0, 200),
    assetOverrides: manifest.assetOverrides ?? {},
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'patchManifests', 'current'), cleanPayload);
  updateRuntimeAssetConfig({
    owner: cleanPayload.owner,
    repo: cleanPayload.repo,
    branch: cleanPayload.branch,
    preferredCdn: cleanPayload.preferredCdn,
    patchVersion: cleanPayload.patchVersion,
    cacheBustToken: cleanPayload.cacheBustToken,
    assetOverrides: cleanPayload.assetOverrides,
  });
}

export async function uploadPatchAssetToStorage(
  logicalPath: string,
  file: Blob | File,
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email)) {
    throw new Error('เฉพาะบัญชีแอดมินเท่านั้นที่สามารถอัปโหลดไฟล์แพทช์ไปยัง Storage ได้');
  }
  const safePath = logicalPath.replace(/^\/+/, '').replace(/[^a-zA-Z0-9._/-]/g, '_');
  const fileRef = storageRef(storage, `patch-assets/${safePath}`);
  await uploadBytes(fileRef, file);
  return getDownloadURL(fileRef);
}
