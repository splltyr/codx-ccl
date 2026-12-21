// Officer-only Cloudinary unsigned upload helper for /admin -> Event Frames.
// Must NEVER be imported by public routes (index, lite, pass).

import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';
import { firebaseData } from '../services/firebaseService';

export const DEFAULT_MEDIA_CONFIG = {
  cloudName: String(import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME || '').trim(),
  uploadPreset: String(import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim()
};

const MEDIA_STORAGE_KEY = 'codx_admin_media_cfg_v1';
const MAX_RAW_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB safe input limit
const NETWORK_TIMEOUT_MS = 15000;

export const IMAGE_PROFILES = {
  frame: {
    label: 'PFP Frame',
    maxDims: [600, 520, 440, 380],
    qualities: [0.9, 0.82, 0.74, 0.64, 0.54],
    targetBytes: 150 * 1024, // <= 150 KB
    centerCrop: false,
    keepAlpha: true,
    defaultFilename: 'codx-frame.webp'
  },
  article: {
    label: 'Article / Event Cover',
    maxDims: [960, 820, 680],
    qualities: [0.82, 0.78, 0.72, 0.64, 0.54],
    targetBytes: 130 * 1024, // <= 130 KB
    centerCrop: false,
    keepAlpha: false,
    defaultFilename: 'codx-cover.webp'
  },
  avatar: {
    label: 'Member Avatar',
    maxDims: [240, 200],
    qualities: [0.8, 0.78, 0.7, 0.6, 0.5],
    targetBytes: 25 * 1024, // <= 25 KB
    centerCrop: true,
    keepAlpha: true,
    defaultFilename: 'codx-avatar.webp'
  }
};

export function extractCloudName(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return '';
  let trimmed = rawInput.trim();
  if (!trimmed || trimmed.toUpperCase().includes('PASTE_YOUR_CLOUD_NAME')) {
    return '';
  }

  // Handle pasted Cloudinary URLs: https://res.cloudinary.com/<name>/... or api.cloudinary.com/v1_1/<name>/...
  const resMatch = trimmed.match(/res\.cloudinary\.com\/([a-zA-Z0-9_-]+)/i);
  if (resMatch && resMatch[1]) {
    trimmed = resMatch[1];
  } else {
    const apiMatch = trimmed.match(/api\.cloudinary\.com\/v1_1\/([a-zA-Z0-9_-]+)/i);
    if (apiMatch && apiMatch[1]) {
      trimmed = apiMatch[1];
    } else {
      // Handle pasted snippet like cloud_name: 'abc123' or CLOUDINARY_URL=cloudinary://key:secret@abc123
      const atMatch = trimmed.match(/@([a-zA-Z0-9_-]+)/);
      if (atMatch && atMatch[1]) {
        trimmed = atMatch[1];
      } else {
        const kvMatch = trimmed.match(/cloud_name\s*[:=]\s*['"]?([a-zA-Z0-9_-]+)['"]?/i);
        if (kvMatch && kvMatch[1]) {
          trimmed = kvMatch[1];
        }
      }
    }
  }

  const normalized = trimmed.replace(/^['"]|['"]$/g, '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,64}$/.test(normalized)) {
    return '';
  }
  return normalized;
}

function readLocalMediaConfig() {
  try {
    const raw = localStorage.getItem(MEDIA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      cloudName: extractCloudName(parsed.cloudName || ''),
      uploadPreset: String(parsed.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset).trim() || DEFAULT_MEDIA_CONFIG.uploadPreset
    };
  } catch {
    return null;
  }
}

function writeLocalMediaConfig(cfg) {
  try {
    localStorage.setItem(MEDIA_STORAGE_KEY, JSON.stringify({
      cloudName: extractCloudName(cfg?.cloudName || ''),
      uploadPreset: String(cfg?.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset).trim() || DEFAULT_MEDIA_CONFIG.uploadPreset,
      syncedAt: Date.now()
    }));
  } catch {
    // Ignore storage quota or iOS Private Mode errors
  }
}

export function getPreConfiguredMediaConfig() {
  const cleanDefaultName = extractCloudName(DEFAULT_MEDIA_CONFIG.cloudName);
  return {
    cloudName: cleanDefaultName,
    uploadPreset: DEFAULT_MEDIA_CONFIG.uploadPreset
  };
}

export async function fetchOrAutoInitMediaConfig({ onPermissionDiagnostic } = {}) {
  const fallbackPre = getPreConfiguredMediaConfig();
  const localCfg = readLocalMediaConfig();

  try {
    await firebaseData.ensureVerifiedAdminToken();
  } catch {
    return {
      ...(localCfg?.cloudName ? localCfg : fallbackPre),
      source: localCfg?.cloudName ? 'local' : 'default'
    };
  }

  const docRef = doc(firebaseData.db, 'site_config', 'media_config');

  try {
    let snap = null;
    try {
      snap = await getDocFromServer(docRef);
    } catch (serverErr) {
      const code = serverErr?.code || '';
      if (code === 'permission-denied' || code === 'unauthenticated') {
        const probe = await firebaseData.probeRecoverPermissionDenied({
          path: 'site_config/media_config',
          operation: 'getDocFromServer',
          error: serverErr
        });
        if (probe.recovered) {
          snap = await getDocFromServer(docRef);
        } else {
          if (typeof onPermissionDiagnostic === 'function') {
            onPermissionDiagnostic(serverErr, probe.diagnostics);
          }
          return {
            ...(localCfg?.cloudName ? localCfg : fallbackPre),
            source: localCfg?.cloudName ? 'local-fallback' : 'default-fallback',
            warning: serverErr?.message || ''
          };
        }
      } else if (code === 'unavailable' || code === 'timeout') {
        snap = await getDoc(docRef);
      } else {
        throw serverErr;
      }
    }

    if (snap && snap.exists()) {
      const data = snap.data() || {};
      const resolved = {
        cloudName: extractCloudName(data.cloudName || '') || fallbackPre.cloudName,
        uploadPreset: String(data.uploadPreset || fallbackPre.uploadPreset).trim() || fallbackPre.uploadPreset
      };
      writeLocalMediaConfig(resolved);
      return { ...resolved, source: 'firestore' };
    }

    // Doc does not exist yet: auto-initialize only when .env provides both Cloud Name and Upload Preset
    if (fallbackPre.cloudName && fallbackPre.uploadPreset && firebaseData.isAuthorizedAdmin()) {
      await setDoc(docRef, {
        cloudName: fallbackPre.cloudName,
        uploadPreset: fallbackPre.uploadPreset,
        updatedAt: serverTimestamp(),
        updatedBy: 'CODXADMIN'
      }, { merge: true });
      writeLocalMediaConfig(fallbackPre);
      return { ...fallbackPre, source: 'auto-initialized' };
    }

    return {
      ...(localCfg?.cloudName ? localCfg : fallbackPre),
      source: localCfg?.cloudName ? 'local' : 'unconfigured'
    };
  } catch (err) {
    console.warn('[CODX Cloudinary] Could not read site_config/media_config:', err);
    return {
      ...(localCfg?.cloudName ? localCfg : fallbackPre),
      source: localCfg?.cloudName ? 'local-fallback' : 'default-fallback',
      warning: err?.message || ''
    };
  }
}

export async function saveMediaConfig(rawConfig) {
  const cleanName = extractCloudName(rawConfig?.cloudName || '');
  const cleanPreset = String(rawConfig?.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset || '').trim();

  if (!cleanName) {
    throw new Error('Please enter a valid Cloudinary Cloud Name from your Cloudinary dashboard.');
  }
  if (!cleanPreset) {
    throw new Error('Please enter your unsigned Cloudinary Upload Preset name.');
  }

  const payload = {
    cloudName: cleanName,
    uploadPreset: cleanPreset
  };

  writeLocalMediaConfig(payload);

  if (firebaseData.isFirebaseReady && firebaseData.db) {
    await firebaseData.ensureVerifiedAdminToken();
    await setDoc(doc(firebaseData.db, 'site_config', 'media_config'), {
      cloudName: cleanName,
      uploadPreset: cleanPreset,
      updatedAt: serverTimestamp(),
      updatedBy: 'CODXADMIN'
    }, { merge: true });
  }

  return payload;
}

export function validateRawImageFile(file) {
  if (!file) {
    throw new Error('No image file selected.');
  }
  const nameLower = String(file.name || '').toLowerCase();
  const typeLower = String(file.type || '').toLowerCase();
  const isAllowedType =
    typeLower === 'image/jpeg' ||
    typeLower === 'image/jpg' ||
    typeLower === 'image/png' ||
    typeLower === 'image/webp' ||
    /\.(jpe?g|png|webp)$/.test(nameLower);

  if (!isAllowedType) {
    throw new Error('Please choose a JPG, JPEG, PNG, or WebP image file.');
  }
  if (typeof file.size === 'number' && file.size > MAX_RAW_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`File is ${mb} MB. Please choose an image under 8 MB.`);
  }
}

export function validateRawFrameFile(file) {
  return validateRawImageFile(file);
}

function canvasToBlobPromise(canvas, mime, quality) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob || null), mime, quality);
    } catch {
      resolve(null);
    }
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => resolve(String(ev.target?.result || ''));
    reader.onerror = () => reject(new Error('Failed to generate image preview.'));
    reader.readAsDataURL(blob);
  });
}

async function decodeImageSource(fileOrDataUrl) {
  if (typeof fileOrDataUrl === 'string') {
    if (!fileOrDataUrl.startsWith('data:image/')) {
      throw new Error('Unsupported image string input.');
    }
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode base64 image.'));
      el.src = fileOrDataUrl;
    });
    return { img, cleanup: () => {} };
  }

  validateRawImageFile(fileOrDataUrl);
  const objectUrl = URL.createObjectURL(fileOrDataUrl);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode that image file.'));
      el.src = objectUrl;
    });
    return {
      img,
      cleanup: () => {
        try { URL.revokeObjectURL(objectUrl); } catch { }
      }
    };
  } catch (err) {
    try { URL.revokeObjectURL(objectUrl); } catch { }
    throw err;
  }
}

export async function compressImageForCloudinary(fileOrDataUrl, kind = 'article') {
  const profile = IMAGE_PROFILES[kind] || IMAGE_PROFILES.article;
  const { img, cleanup } = await decodeImageSource(fileOrDataUrl);

  try {
    const origW = img.naturalWidth || img.width || profile.maxDims[0];
    const origH = img.naturalHeight || img.height || profile.maxDims[0];

    let bestBlob = null;
    let bestDims = { width: origW, height: origH };

    for (const targetDim of profile.maxDims) {
      let w;
      let h;
      let sx = 0;
      let sy = 0;
      let sw = origW;
      let sh = origH;

      if (profile.centerCrop) {
        const side = Math.min(origW, origH);
        sx = Math.max(0, Math.round((origW - side) / 2));
        sy = Math.max(0, Math.round((origH - side) / 2));
        sw = side;
        sh = side;
        w = targetDim;
        h = targetDim;
      } else if (kind === 'article') {
        // 960px max width while preserving aspect ratio (with a safe height guard for tall posters)
        const scale = Math.min(1, targetDim / Math.max(origW, 1), (targetDim * 1.65) / Math.max(origH, 1));
        w = Math.max(1, Math.round(origW * scale));
        h = Math.max(1, Math.round(origH * scale));
      } else {
        const scale = Math.min(1, targetDim / Math.max(origW, origH, 1));
        w = Math.max(1, Math.round(origW * scale));
        h = Math.max(1, Math.round(origH * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      if (profile.keepAlpha) {
        ctx.clearRect(0, 0, w, h);
      } else {
        ctx.fillStyle = '#0a0414';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

      for (const q of profile.qualities) {
        let candidate = await canvasToBlobPromise(canvas, 'image/webp', q);
        if (!candidate || !candidate.type || !candidate.type.includes('webp')) {
          candidate = await canvasToBlobPromise(canvas, 'image/png');
        }
        if (!candidate) continue;

        if (!bestBlob || candidate.size < bestBlob.size) {
          bestBlob = candidate;
          bestDims = { width: w, height: h };
        }
        if (candidate.size <= profile.targetBytes) {
          bestBlob = candidate;
          bestDims = { width: w, height: h };
          const previewDataUrl = await blobToDataUrl(bestBlob);
          return {
            blob: bestBlob,
            previewDataUrl,
            width: bestDims.width,
            height: bestDims.height,
            byteSize: bestBlob.size,
            mimeType: bestBlob.type || 'image/webp'
          };
        }
        if (candidate.type === 'image/png') {
          break;
        }
      }
    }

    if (!bestBlob) {
      throw new Error(`Could not optimize the ${profile.label.toLowerCase()} in this browser.`);
    }

    const previewDataUrl = await blobToDataUrl(bestBlob);
    return {
      blob: bestBlob,
      previewDataUrl,
      width: bestDims.width,
      height: bestDims.height,
      byteSize: bestBlob.size,
      mimeType: bestBlob.type || 'image/webp'
    };
  } finally {
    cleanup();
  }
}

export async function compressFrameFile(file) {
  return compressImageForCloudinary(file, 'frame');
}

export async function uploadBlobToCloudinary(blob, config, fileName = 'codx-frame.webp') {
  const cleanName = extractCloudName(config?.cloudName || '');
  const cleanPreset = String(config?.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset).trim();

  if (!cleanName) {
    throw new Error('Cloudinary Cloud Name is missing.');
  }
  if (!cleanPreset) {
    throw new Error('Cloudinary Upload Preset is missing.');
  }

  const formData = new FormData();
  formData.append('file', blob, fileName);
  formData.append('upload_preset', cleanPreset);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId = controller
    ? setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS)
    : null;

  try {
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cleanName)}/image/upload`;
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
      signal: controller ? controller.signal : undefined
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const apiMsg = payload?.error?.message || '';
      if (response.status === 401 || /unknown cloud|invalid cloud/i.test(apiMsg)) {
        throw new Error(`Cloud Name "${cleanName}" was not recognized by Cloudinary.`);
      }
      if (/upload preset/i.test(apiMsg)) {
        throw new Error(`Upload preset "${cleanPreset}" was rejected (${apiMsg}). Make sure it is set to Unsigned in Cloudinary.`);
      }
      throw new Error(apiMsg || `Cloudinary upload failed (HTTP ${response.status}).`);
    }

    const secureUrl = String(payload?.secure_url || '');
    if (!secureUrl.startsWith('https://')) {
      throw new Error('Cloudinary did not return a valid HTTPS secure_url.');
    }

    return {
      secureUrl,
      publicId: String(payload?.public_id || ''),
      bytes: typeof payload?.bytes === 'number' ? payload.bytes : blob.size
    };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Cloudinary upload timed out. Check your internet connection and retry.');
    }
    throw err;
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

export async function testCloudinaryConnection(config) {
  const cleanName = extractCloudName(config?.cloudName || '');
  const cleanPreset = String(config?.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset).trim();
  if (!cleanName) {
    throw new Error('Enter a valid Cloudinary Cloud Name before testing.');
  }

  // Generate a 2x2 transparent PNG pixel blob for a real unsigned upload check
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 2, 2);
  }
  const blob = await canvasToBlobPromise(canvas, 'image/png');
  if (!blob) {
    throw new Error('Could not generate local test image.');
  }

  return uploadBlobToCloudinary(blob, { cloudName: cleanName, uploadPreset: cleanPreset }, 'codx-preset-check.png');
}

export async function uploadAdminImage(fileOrDataUrl, kind, config, originalName = '') {
  const profile = IMAGE_PROFILES[kind] || IMAGE_PROFILES.article;
  const compressed = await compressImageForCloudinary(fileOrDataUrl, kind);
  const cleanName = extractCloudName(config?.cloudName || '');

  const uploadFilename = originalName
    ? originalName.replace(/\.[^.]+$/, '.webp')
    : profile.defaultFilename;

  if (!cleanName) {
    return {
      url: compressed.previewDataUrl,
      publicId: '',
      width: compressed.width,
      height: compressed.height,
      byteSize: compressed.byteSize,
      source: 'base64-fallback',
      warning: 'Cloudinary Cloud Name is unset. Saved compressed base64 fallback instead.'
    };
  }

  try {
    const uploaded = await uploadBlobToCloudinary(
      compressed.blob,
      { cloudName: cleanName, uploadPreset: config?.uploadPreset },
      uploadFilename
    );
    return {
      url: uploaded.secureUrl,
      publicId: uploaded.publicId,
      width: compressed.width,
      height: compressed.height,
      byteSize: compressed.byteSize,
      source: 'cloudinary',
      warning: ''
    };
  } catch (err) {
    return {
      url: compressed.previewDataUrl,
      publicId: '',
      width: compressed.width,
      height: compressed.height,
      byteSize: compressed.byteSize,
      source: 'base64-fallback',
      warning: `${err?.message || 'Cloudinary upload failed'}. Saved compressed base64 fallback.`
    };
  }
}

const LEGACY_MIGRATION_TARGETS = [
  {
    key: 'frames',
    colName: 'frames',
    field: 'overlayUrl',
    publicIdField: 'public_id',
    versionField: 'framesVersion',
    kind: 'frame',
    titleField: 'title'
  },
  {
    key: 'articles',
    colName: 'codx_articles',
    field: 'imageUrl',
    publicIdField: 'imagePublicId',
    versionField: 'articlesVersion',
    kind: 'article',
    titleField: 'title'
  },
  {
    key: 'officers',
    colName: 'codx_officers',
    field: 'avatar',
    publicIdField: 'avatarPublicId',
    versionField: 'officersVersion',
    kind: 'avatar',
    titleField: 'name'
  }
];

export async function migrateLegacyBase64Images(config, onProgress) {
  await firebaseData.ensureVerifiedAdminToken();

  const cleanName = extractCloudName(config?.cloudName || '');
  const cleanPreset = String(config?.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset).trim();
  if (!cleanName || !cleanPreset) {
    throw new Error('Configure your Cloudinary Cloud Name and Upload Preset before migrating.');
  }

  const queue = [];
  for (const target of LEGACY_MIGRATION_TARGETS) {
    const snap = await getDocs(collection(firebaseData.db, target.colName));
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const val = typeof data[target.field] === 'string' ? data[target.field].trim() : '';
      // Strictly migrate data:image/... strings; skip anything already on https:// or local asset paths
      if (val.startsWith('data:image/')) {
        queue.push({
          ...target,
          id: docSnap.id,
          dataUrl: val,
          label: String(data[target.titleField] || docSnap.id)
        });
      }
    });
  }

  if (queue.length === 0) {
    return {
      totalFound: 0,
      migrated: 0,
      failed: 0,
      freedBytes: 0,
      errors: [],
      bumpedVersions: []
    };
  }

  let migrated = 0;
  let failed = 0;
  let freedBytes = 0;
  const errors = [];
  const manifestPatch = {};
  const bumpedVersions = [];

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    if (typeof onProgress === 'function') {
      onProgress({
        current: i + 1,
        total: queue.length,
        label: item.label,
        collection: item.colName
      });
    }

    try {
      const compressed = await compressImageForCloudinary(item.dataUrl, item.kind);
      const uploaded = await uploadBlobToCloudinary(
        compressed.blob,
        { cloudName: cleanName, uploadPreset: cleanPreset },
        `codx-legacy-${item.key}-${item.id}.webp`
      );

      await setDoc(
        doc(firebaseData.db, item.colName, item.id),
        {
          [item.field]: uploaded.secureUrl,
          [item.publicIdField]: uploaded.publicId,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      migrated += 1;
      freedBytes += item.dataUrl.length;
      if (!manifestPatch[item.versionField]) {
        manifestPatch[item.versionField] = Date.now();
        bumpedVersions.push(item.versionField);
      }
    } catch (err) {
      failed += 1;
      errors.push(`${item.colName}/${item.id} (${item.label}): ${err?.message || 'Upload failed'}`);
    }
  }

  if (Object.keys(manifestPatch).length > 0) {
    await firebaseData._bumpManifest(manifestPatch);
  }

  return {
    totalFound: queue.length,
    migrated,
    failed,
    freedBytes,
    errors,
    bumpedVersions
  };
}
