// Single-source-of-truth Firebase service with versioned public_manifest caching,
// zero hardcoded public seeds, IndexedDB check-in persistence, and offline WAL safety nets.
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  collection,
  onSnapshot,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  setDoc,
  deleteDoc,
  deleteField,
  doc,
  enableNetwork,
  serverTimestamp,
  waitForPendingWrites
} from 'firebase/firestore';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from 'firebase/auth';
import { readFramesFromIdb, writeFramesToIdb } from '../utils/frameCacheIdb';
import {
  DEX_QA_CACHE_KEY,
  DEFAULT_DEX_GREETING,
  DEFAULT_DEX_QA_ITEMS,
  normalizeDexQaDoc
} from '../utils/dexQa';

export const ADMIN_EMAIL = 'codxadmin@codx-fb513.web.app';
export const ADMIN_UID = 'NvFkQjnn7MPEJT5rXUjUvpF9Fhb2';
const CACHE_SCHEMA_VERSION = 3;
const NETWORK_TIMEOUT_MS = 8500;

const LEGACY_STORAGE_KEYS = [
  'codx_official_v2_articles',
  'codx_official_v1_officers',
  'codx_official_v1_frames',
  'codx_official_v1_committees',
  'codx_official_v1_applications',
  'codx_cache_v3_applications',
  'codx_official_v1_active_event'
];

const STORAGE_KEYS = {
  ARTICLES: 'codx_cache_v3_articles',
  TEAM: 'codx_cache_v3_officers',
  FRAMES: 'codx_cache_v3_frames',
  TRACKS: 'codx_cache_v3_committees',
  ACTIVE_EVENT: 'codx_cache_v3_active_event',
  EVENTS_LIST: 'codx_cache_v3_events_list',
  CHECKIN_OPTIONS: 'codx_cache_v3_checkin_options',
  CHECKIN_WAL: 'codx_checkin_wal_v1',
  SHEETS_CFG: 'codx_sheets_mirror_v1',
  CONFIG: 'codx_firebase_config_v2',
  ADMIN_SESSION: 'codx_official_v1_admin_session'
};

const DEFAULT_CHECKIN_OPTIONS = {
  courses: ['BSCS-SE', 'BSIT-CST', 'BSIT-AGD', 'BSIT-WMA', 'BSIT-CS'],
  blocks: ['CS21', 'CS22', 'IT21', 'IT22', 'IT31', 'IT32']
};

const DEFAULT_ACTIVE_EVENT = {
  id: 'codx-campus-event-2026',
  title: 'CODX General Assembly & Tech Fair 2026',
  dateLabel: 'FEU DILIMAN CAMPUS',
  venue: 'Student Activity Center',
  active: false
};

const DEFAULT_FIREBASE_CONFIG = {
  projectId: 'codx-fb513',
  appId: '1:275514758589:web:6769112d89941d02a46ed4',
  storageBucket: 'codx-fb513.firebasestorage.app',
  apiKey: 'AIzaSyDX8qX0VdT1U8Y0fUgCy4kQDJ1npsvUYa8',
  authDomain: 'codx-fb513.firebaseapp.com',
  messagingSenderId: '275514758589',
  measurementId: 'G-1B9Y3597F6'
};

const PUBLIC_COLLECTION_META = {
  articles: {
    colName: 'codx_articles',
    storageKey: STORAGE_KEYS.ARTICLES,
    versionField: 'articlesVersion'
  },
  team: {
    colName: 'codx_officers',
    storageKey: STORAGE_KEYS.TEAM,
    versionField: 'officersVersion'
  },
  frames: {
    colName: 'frames',
    storageKey: STORAGE_KEYS.FRAMES,
    versionField: 'framesVersion'
  },
  tracks: {
    colName: 'codx_committees',
    storageKey: STORAGE_KEYS.TRACKS,
    versionField: 'committeesVersion'
  }
};

function withTimeout(promise, ms = NETWORK_TIMEOUT_MS, label = 'Network request') {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label} timed out. Check your connection and try again.`);
      err.code = 'timeout';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

const LEGACY_STATIC_ASSET_MAP = {
  '/assets/codx banner.png': '/assets/codx-banner.webp',
  '/assets/codx%20banner.png': '/assets/codx-banner.webp',
  '/assets/codx main.png': '/assets/codx-main.webp',
  '/assets/codx%20main.png': '/assets/codx-main.webp',
  '/assets/codx plain.png': '/assets/CODX.png',
  '/assets/codx%20plain.png': '/assets/CODX.png',
  '/assets/mascot-default.png': '/assets/mascot-default.webp',
  '/lite/src/assets/background.jpg': '/lite/src/assets/background.webp'
};

function normalizeLegacyAssetUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('/')) return url;
  const mapped = LEGACY_STATIC_ASSET_MAP[url.trim().toLowerCase()];
  return mapped || url;
}

function normalizeDocMediaUrls(item) {
  if (!item || typeof item !== 'object') return item;
  const next = { ...item };
  if (typeof next.imageUrl === 'string') next.imageUrl = normalizeLegacyAssetUrl(next.imageUrl);
  if (typeof next.avatar === 'string') next.avatar = normalizeLegacyAssetUrl(next.avatar);
  if (typeof next.overlayUrl === 'string') next.overlayUrl = normalizeLegacyAssetUrl(next.overlayUrl);
  return next;
}

function normalizeTimestamp(ts) {
  if (!ts) return '';
  if (typeof ts.toDate === 'function') {
    try {
      return ts.toDate().toISOString();
    } catch {
      return '';
    }
  }
  return String(ts);
}

class FirebaseDataService {
  constructor() {
    this.app = null;
    this.db = null;
    this.auth = null;
    this.isFirebaseReady = false;
    this.listeners = {
      articles: [],
      team: [],
      frames: [],
      tracks: [],
      activeEvent: []
    };
    this.publicListeners = {
      articles: new Set(),
      team: new Set(),
      frames: new Set(),
      tracks: new Set(),
      activeEvent: new Set()
    };
    this._publicState = {
      articles: { items: [], loading: true, isCachedFallback: false, error: null, syncedAt: null },
      team: { items: [], loading: true, isCachedFallback: false, error: null, syncedAt: null },
      frames: { items: [], loading: false, isCachedFallback: false, error: null, syncedAt: null, requested: false },
      tracks: { items: [], loading: true, isCachedFallback: false, error: null, syncedAt: null },
      activeEvent: { data: DEFAULT_ACTIVE_EVENT, loading: true, isCachedFallback: false, error: null }
    };
    this._manifestCache = null;
    this._manifestPromise = null;
    this._collectionPromises = {};
    this._memCache = {};
    this._authReadyPromise = Promise.resolve();
    this._isSigningOut = false;
    this._lastPermRecoveryAt = 0;
    this.init();
  }

  init() {
    this._purgeLegacyCaches();

    const savedConfig = this.getFirebaseConfig();
    if (savedConfig && savedConfig.apiKey && savedConfig.projectId) {
      try {
        if (!getApps().length) {
          this.app = initializeApp(savedConfig);
        } else {
          this.app = getApp();
        }
        this.auth = getAuth(this.app);
        // Cross-tab persistence so /admin tabs and reloads share the authenticated officer session
        this._authReadyPromise = setPersistence(this.auth, browserLocalPersistence)
          .catch(() => { })
          .then(() => (typeof this.auth.authStateReady === 'function' ? this.auth.authStateReady() : Promise.resolve()))
          .catch(() => { });
        const isAdminRoute =
          typeof window !== 'undefined' && /^\/admin(?:\/|$)/.test(window.location.pathname || '');
        try {
          if (isAdminRoute) {
            this.db = initializeFirestore(this.app, {
              experimentalAutoDetectLongPolling: true,
              localCache: persistentLocalCache({
                tabManager: persistentMultipleTabManager()
              })
            });
          } else {
            // Keep public / and /lite routes on memory cache so unauthenticated tabs
            // never acquire or hijack /admin's IndexedDB Primary Network Lease.
            this.db = initializeFirestore(this.app, {
              experimentalAutoDetectLongPolling: true
            });
          }
        } catch {
          this.db = getFirestore(this.app);
        }
        this.isFirebaseReady = true;
      } catch (err) {
        console.warn('[CODX Firebase] Cloud initialization fallback:', err);
        this.isFirebaseReady = false;
      }
    }
  }

  isAuthorizedAdminUser(user) {
    if (!user) return false;
    if (user.uid === ADMIN_UID) return true;
    if (!user.email) return false;
    return String(user.email).trim().toLowerCase() === ADMIN_EMAIL;
  }

  isAuthorizedAdmin() {
    return this.isAuthorizedAdminUser(this.auth?.currentUser);
  }

  async ensureVerifiedAdminToken({ forceRefresh = false } = {}) {
    if (this._isSigningOut) {
      const err = new Error('Signing out...');
      err.code = 'signing-out';
      throw err;
    }
    await this._authReadyPromise;
    if (this._isSigningOut) {
      const err = new Error('Signing out...');
      err.code = 'signing-out';
      throw err;
    }
    const user = this.auth?.currentUser;
    if (!this.isFirebaseReady || !this.db || !this.isAuthorizedAdminUser(user)) {
      const err = new Error('Officer authentication required.');
      err.code = 'unauthenticated';
      throw err;
    }
    await user.getIdToken(Boolean(forceRefresh));
    return user;
  }

  async buildSafeAuthDiagnostics({ path = 'unknown', operation = 'read', error = null } = {}) {
    const user = this.auth?.currentUser || null;
    let claims = null;
    if (user) {
      try {
        const res = await user.getIdTokenResult();
        claims = res?.claims || null;
      } catch { }
    }
    return {
      path: String(path || 'unknown'),
      operation: String(operation || 'read'),
      code: String(error?.code || 'unknown'),
      message: String(error?.message || 'Permission or sync error'),
      uid: user?.uid || 'null',
      claimEmail: String(claims?.email ?? user?.email ?? 'null'),
      emailVerified: Boolean(claims?.email_verified ?? user?.emailVerified ?? false),
      projectId: String(this.app?.options?.projectId || 'unknown'),
      timestamp: new Date().toISOString()
    };
  }

  async probeRecoverPermissionDenied({ path = 'unknown', operation = 'read', error = null } = {}) {
    if (this._isSigningOut || !this.isAuthorizedAdmin()) {
      return {
        recovered: false,
        diagnostics: await this.buildSafeAuthDiagnostics({ path, operation, error })
      };
    }
    if (Date.now() - this._lastPermRecoveryAt < 8000) {
      return {
        recovered: false,
        diagnostics: await this.buildSafeAuthDiagnostics({ path, operation, error })
      };
    }
    this._lastPermRecoveryAt = Date.now();
    try {
      await this.ensureVerifiedAdminToken({ forceRefresh: true });
      try {
        await withTimeout(enableNetwork(this.db), 3000, 'Enable network');
      } catch { }
      await withTimeout(
        getDocFromServer(doc(this.db, 'site_config', 'checkin_options')),
        6000,
        'Permission probe'
      );
      return { recovered: true, diagnostics: null };
    } catch (probeErr) {
      return {
        recovered: false,
        diagnostics: await this.buildSafeAuthDiagnostics({ path, operation, error: probeErr || error })
      };
    }
  }

  _purgeLegacyCaches() {
    try {
      LEGACY_STORAGE_KEYS.forEach((key) => {
        localStorage.removeItem(key);
      });
      // Frames moved to IndexedDB; remove any legacy localStorage copy so quota stays clean
      localStorage.removeItem(STORAGE_KEYS.FRAMES);
      // Also purge any v3 cache entries whose schemaVersion doesn't match
      Object.values(STORAGE_KEYS).forEach((key) => {
        if (!key.startsWith('codx_cache_v3_') || key === STORAGE_KEYS.FRAMES) return;
        const raw = localStorage.getItem(key);
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (!parsed || parsed.schemaVersion !== CACHE_SCHEMA_VERSION) {
            localStorage.removeItem(key);
          }
        } catch {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // ignore storage access issues (e.g., iOS Private Mode)
    }
  }

  _readVersionedCache(storageKey) {
    if (this._memCache[storageKey]?.schemaVersion === CACHE_SCHEMA_VERSION) {
      return this._memCache[storageKey];
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schemaVersion !== CACHE_SCHEMA_VERSION) {
        localStorage.removeItem(storageKey);
        return null;
      }
      this._memCache[storageKey] = parsed;
      return parsed;
    } catch {
      return null;
    }
  }

  _writeVersionedCache(storageKey, payload) {
    const entry = {
      schemaVersion: CACHE_SCHEMA_VERSION,
      syncedAt: Date.now(),
      ...payload
    };
    this._memCache[storageKey] = entry;
    try {
      localStorage.setItem(storageKey, JSON.stringify(entry));
    } catch (err) {
      console.warn(`Cache save warning for ${storageKey}:`, err);
    }
    return entry;
  }

  _sortDocs(items) {
    return items.slice().sort((a, b) => {
      const oa = typeof a._order === 'number' ? a._order : 999999;
      const ob = typeof b._order === 'number' ? b._order : 999999;
      return oa - ob;
    });
  }

  async _readCollectionCache(colKey, storageKey) {
    if (colKey === 'frames') {
      return readFramesFromIdb(CACHE_SCHEMA_VERSION);
    }
    return this._readVersionedCache(storageKey);
  }

  async _writeCollectionCache(colKey, storageKey, payload) {
    if (colKey === 'frames') {
      return writeFramesToIdb(CACHE_SCHEMA_VERSION, payload);
    }
    return this._writeVersionedCache(storageKey, payload);
  }

  _safeGetLocalAdminList(key) {
    if (Array.isArray(this._memCache[key])) {
      return this._memCache[key];
    }
    if (key === STORAGE_KEYS.FRAMES) {
      return [];
    }
    const cached = this._readVersionedCache(key);
    return cached && Array.isArray(cached.items) ? cached.items : [];
  }

  _safeSetLocalAdminList(key, items, version = null) {
    this._memCache[key] = items;
    if (key === STORAGE_KEYS.FRAMES) {
      writeFramesToIdb(CACHE_SCHEMA_VERSION, {
        version: version != null ? version : null,
        items
      }).catch(() => { });
      return;
    }
    const prev = this._readVersionedCache(key);
    this._writeVersionedCache(key, {
      version: version != null ? version : (prev?.version ?? null),
      items
    });
  }

  _cleanDoc(obj) {
    const out = {};
    Object.keys(obj || {}).forEach((k) => {
      if (obj[k] !== undefined) out[k] = obj[k];
    });
    return out;
  }

  _emitPublicState(key) {
    const snap = this._publicState[key];
    const listeners = this.publicListeners[key];
    if (!listeners) return;
    listeners.forEach((cb) => {
      try {
        cb({ ...snap });
      } catch (err) {
        console.warn(`[CODX listener error] ${key}:`, err);
      }
    });
  }

  // Fetches site_config/public_manifest (1 read shared across all public collections & active event banner)
  async ensurePublicManifest(forceRefresh = false) {
    if (!forceRefresh && this._manifestCache) {
      return this._manifestCache;
    }
    if (!forceRefresh && this._manifestPromise) {
      return this._manifestPromise;
    }

    const runner = (async () => {
      if (!this.isFirebaseReady || !this.db) {
        const err = new Error('Database unavailable.');
        this._manifestCache = { ok: false, exists: false, error: err };
        return this._manifestCache;
      }

      try {
        let snap = null;
        try {
          snap = await withTimeout(
            getDocFromServer(doc(this.db, 'site_config', 'public_manifest')),
            NETWORK_TIMEOUT_MS,
            'Sync check'
          );
        } catch (manifestErr) {
          // If updated firestore.rules haven't been deployed yet, fall through cleanly to direct reads
          if (!manifestErr || manifestErr.code !== 'permission-denied') {
            throw manifestErr;
          }
        }

        if (snap && snap.exists()) {
          const data = snap.data() || {};
          const activeEvent = {
            ...DEFAULT_ACTIVE_EVENT,
            ...(data.activeEvent || {}),
            updatedAt: normalizeTimestamp(data.updatedAt)
          };
          this._writeVersionedCache(STORAGE_KEYS.ACTIVE_EVENT, { activeEvent });
          this._manifestCache = {
            ok: true,
            exists: true,
            articlesVersion: typeof data.articlesVersion === 'number' ? data.articlesVersion : 0,
            officersVersion: typeof data.officersVersion === 'number' ? data.officersVersion : 0,
            framesVersion: typeof data.framesVersion === 'number' ? data.framesVersion : 0,
            committeesVersion: typeof data.committeesVersion === 'number' ? data.committeesVersion : 0,
            dexQaVersion: typeof data.dexQaVersion === 'number' ? data.dexQaVersion : 0,
            activeEvent,
            error: null
          };
          return this._manifestCache;
        }

        // Fallback if public_manifest has not been created or rules are not deployed yet: read active_event once
        let fallbackEvent = DEFAULT_ACTIVE_EVENT;
        try {
          const evSnap = await withTimeout(
            getDocFromServer(doc(this.db, 'site_config', 'active_event')),
            NETWORK_TIMEOUT_MS,
            'Event config check'
          );
          if (evSnap.exists()) {
            const evData = evSnap.data() || {};
            fallbackEvent = {
              ...DEFAULT_ACTIVE_EVENT,
              ...evData,
              updatedAt: normalizeTimestamp(evData.updatedAt)
            };
            this._writeVersionedCache(STORAGE_KEYS.ACTIVE_EVENT, { activeEvent: fallbackEvent });
          }
        } catch {
          // ignore if active_event missing or denied
        }

        this._manifestCache = {
          ok: true,
          exists: false,
          articlesVersion: null,
          officersVersion: null,
          framesVersion: null,
          committeesVersion: null,
          dexQaVersion: null,
          activeEvent: fallbackEvent,
          error: null
        };
        return this._manifestCache;
      } catch (err) {
        this._manifestCache = {
          ok: false,
          exists: false,
          error: err
        };
        return this._manifestCache;
      } finally {
        this._manifestPromise = null;
      }
    })();

    this._manifestPromise = runner;
    return runner;
  }

  /**
   * Public one-time collection loader gated by site_config/public_manifest.
   * Zero extra Firestore reads when cached schemaVersion + collection version match manifest.
   * Never returns hardcoded seeds; empty Firestore collections return [].
   */
  async loadPublicCollection(colKey, { forceRefresh = false } = {}) {
    const meta = PUBLIC_COLLECTION_META[colKey];
    if (!meta) return { items: [], loading: false, isCachedFallback: false, error: 'Unknown collection' };

    if (!forceRefresh && this._collectionPromises[colKey]) {
      return this._collectionPromises[colKey];
    }

    this._publicState[colKey] = {
      ...this._publicState[colKey],
      loading: true,
      error: null,
      requested: true
    };
    this._emitPublicState(colKey);

    const run = (async () => {
      try {
        const manifest = await this.ensurePublicManifest(forceRefresh);
        const cached = await this._readCollectionCache(colKey, meta.storageKey);

        if (!manifest.ok) {
          if (cached && Array.isArray(cached.items)) {
            this._publicState[colKey] = {
              items: cached.items.map(normalizeDocMediaUrls),
              loading: false,
              isCachedFallback: true,
              error: null,
              syncedAt: cached.syncedAt,
              requested: true
            };
          } else {
            this._publicState[colKey] = {
              items: [],
              loading: false,
              isCachedFallback: false,
              error: manifest.error?.message || 'Unable to connect to the server. Please retry.',
              syncedAt: null,
              requested: true
            };
          }
          this._emitPublicState(colKey);
          return this._publicState[colKey];
        }

        const manifestVersion = manifest[meta.versionField];
        if (
          !forceRefresh &&
          manifest.exists &&
          typeof manifestVersion === 'number' &&
          cached &&
          cached.version === manifestVersion &&
          Array.isArray(cached.items)
        ) {
          this._publicState[colKey] = {
            items: cached.items.map(normalizeDocMediaUrls),
            loading: false,
            isCachedFallback: false,
            error: null,
            syncedAt: cached.syncedAt,
            requested: true
          };
          this._emitPublicState(colKey);
          return this._publicState[colKey];
        }

        // Manifest version changed or first load: fetch directly from server
        const snap = await withTimeout(
          getDocsFromServer(collection(this.db, meta.colName)),
          NETWORK_TIMEOUT_MS,
          `Loading ${colKey}`
        );

        const items = this._sortDocs(
          snap.docs.map((d) =>
            normalizeDocMediaUrls({
              ...d.data(),
              id: d.id,
              createdAt: normalizeTimestamp(d.data()?.createdAt)
            })
          )
        );

        const written = await this._writeCollectionCache(colKey, meta.storageKey, {
          version: manifest.exists && typeof manifestVersion === 'number' ? manifestVersion : null,
          items
        });

        this._publicState[colKey] = {
          items,
          loading: false,
          isCachedFallback: false,
          error: null,
          syncedAt: written.syncedAt,
          requested: true
        };
        this._emitPublicState(colKey);
        return this._publicState[colKey];
      } catch (err) {
        const cached = await this._readCollectionCache(colKey, meta.storageKey);
        if (cached && Array.isArray(cached.items)) {
          this._publicState[colKey] = {
            items: cached.items.map(normalizeDocMediaUrls),
            loading: false,
            isCachedFallback: true,
            error: null,
            syncedAt: cached.syncedAt,
            requested: true
          };
        } else {
          this._publicState[colKey] = {
            items: [],
            loading: false,
            isCachedFallback: false,
            error: err?.message || 'Could not load data from server. Tap Retry.',
            syncedAt: null,
            requested: true
          };
        }
        this._emitPublicState(colKey);
        return this._publicState[colKey];
      } finally {
        delete this._collectionPromises[colKey];
      }
    })();

    this._collectionPromises[colKey] = run;
    return run;
  }

  subscribePublicCollection(colKey, callback, { autoFetch = true } = {}) {
    if (!this.publicListeners[colKey]) {
      this.publicListeners[colKey] = new Set();
    }
    this.publicListeners[colKey].add(callback);
    callback({ ...this._publicState[colKey] });

    if (autoFetch) {
      this.loadPublicCollection(colKey);
    }

    return () => {
      this.publicListeners[colKey].delete(callback);
    };
  }

  async loadPublicActiveEvent(forceRefresh = false) {
    try {
      const manifest = await this.ensurePublicManifest(forceRefresh);
      if (manifest.ok) {
        this._publicState.activeEvent = {
          data: manifest.activeEvent || DEFAULT_ACTIVE_EVENT,
          loading: false,
          isCachedFallback: false,
          error: null
        };
      } else {
        const cached = this._readVersionedCache(STORAGE_KEYS.ACTIVE_EVENT);
        this._publicState.activeEvent = {
          data: cached?.activeEvent || DEFAULT_ACTIVE_EVENT,
          loading: false,
          isCachedFallback: Boolean(cached?.activeEvent),
          error: manifest.error?.message || null
        };
      }
    } catch {
      const cached = this._readVersionedCache(STORAGE_KEYS.ACTIVE_EVENT);
      this._publicState.activeEvent = {
        data: cached?.activeEvent || DEFAULT_ACTIVE_EVENT,
        loading: false,
        isCachedFallback: Boolean(cached?.activeEvent),
        error: null
      };
    }
    this._emitPublicState('activeEvent');
    return this._publicState.activeEvent;
  }

  subscribePublicActiveEvent(callback) {
    this.publicListeners.activeEvent.add(callback);
    callback({ ...this._publicState.activeEvent });
    this.loadPublicActiveEvent();
    return () => {
      this.publicListeners.activeEvent.delete(callback);
    };
  }

  async retryPublicSync() {
    this._manifestCache = null;
    await this.loadPublicActiveEvent(true);
    const activeKeys = ['articles', 'team', 'tracks'];
    if (this._publicState.frames.requested) activeKeys.push('frames');
    await Promise.all(activeKeys.map((k) => this.loadPublicCollection(k, { forceRefresh: true })));
  }

  // Transparent-safe image optimizer. Defaults tuned for lean Firestore egress;
  // Admin frame overlays use 600x600 maxDim and ~210k chars (~155 KB binary transparent WebP).
  async optimizeImageDataUrl(fileOrDataUrl, options = {}) {
    if (!fileOrDataUrl) return '';
    const maxDimStart = options.maxDim || 600;
    const maxChars = options.maxChars || 210000;
    const keepAlpha = options.keepAlpha !== false;

    if (typeof fileOrDataUrl === 'string') {
      if (!fileOrDataUrl.startsWith('data:image/')) return fileOrDataUrl;
      if (fileOrDataUrl.length <= maxChars) return fileOrDataUrl;
    }

    return new Promise((resolve) => {
      let objectUrl = null;
      const cleanup = () => {
        if (objectUrl) {
          try { URL.revokeObjectURL(objectUrl); } catch { }
          objectUrl = null;
        }
      };

      const img = new Image();
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width || 600;
          const origH = img.naturalHeight || img.height || 600;
          const dims = [maxDimStart, 540, 480, 400].filter(
            (v, idx, arr) => v <= maxDimStart && arr.indexOf(v) === idx
          );
          if (dims.length === 0) dims.push(maxDimStart);
          const qualities = [0.92, 0.85, 0.78, 0.7, 0.62];
          let best = '';

          for (const targetDim of dims) {
            const scale = Math.min(1, targetDim / Math.max(origW, origH, 1));
            const w = Math.max(1, Math.round(origW * scale));
            const h = Math.max(1, Math.round(origH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) break;
            ctx.clearRect(0, 0, w, h);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);

            for (const q of qualities) {
              let candidate = canvas.toDataURL('image/webp', q);
              if (!candidate.startsWith('data:image/webp')) {
                candidate = keepAlpha
                  ? canvas.toDataURL('image/png')
                  : canvas.toDataURL('image/jpeg', q);
              }
              best = candidate;
              if (candidate.length <= maxChars) {
                cleanup();
                resolve(candidate);
                return;
              }
              if (candidate.startsWith('data:image/png')) {
                break;
              }
            }
          }

          cleanup();
          resolve(best || (typeof fileOrDataUrl === 'string' ? fileOrDataUrl : ''));
        } catch {
          cleanup();
          resolve(typeof fileOrDataUrl === 'string' ? fileOrDataUrl : '');
        }
      };

      img.onerror = () => {
        cleanup();
        if (typeof fileOrDataUrl === 'string') {
          resolve(fileOrDataUrl);
        } else {
          const fallbackReader = new FileReader();
          fallbackReader.onload = (ev) => resolve(String(ev.target?.result || ''));
          fallbackReader.onerror = () => resolve('');
          fallbackReader.readAsDataURL(fileOrDataUrl);
        }
      };

      if (typeof fileOrDataUrl === 'string') {
        img.src = fileOrDataUrl;
      } else {
        objectUrl = URL.createObjectURL(fileOrDataUrl);
        img.src = objectUrl;
      }
    });
  }

  _reportSyncError(label, err) {
    console.warn(`[CODX sync] ${label} failed:`, err);
    if (String(label).startsWith('Submit')) return;
    const denied = err && (err.code === 'permission-denied' || err.code === 'unauthenticated');
    const message = denied
      ? 'Action requires active admin sign-in. Please log out and sign back in.'
      : 'Could not reach the database. Please check your connection and try again.';
    try {
      window.dispatchEvent(new CustomEvent('codx:sync-error', { detail: { message } }));
    } catch { }
  }

  // Bumps version stamps in site_config/public_manifest so returning devices refresh changed collections automatically
  async _bumpManifest(patchFields) {
    if (!this.isFirebaseReady || !this.db || !this.auth?.currentUser) return;
    try {
      const ref = doc(this.db, 'site_config', 'public_manifest');
      let existing = {};
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) existing = snap.data() || {};
      } catch { }

      const next = {
        framesVersion: existing.framesVersion || 1,
        articlesVersion: existing.articlesVersion || 1,
        officersVersion: existing.officersVersion || 1,
        committeesVersion: existing.committeesVersion || 1,
        dexQaVersion: existing.dexQaVersion || 1,
        activeEvent: existing.activeEvent || DEFAULT_ACTIVE_EVENT,
        ...patchFields,
        updatedAt: serverTimestamp()
      };
      await setDoc(ref, next, { merge: true });
    } catch (err) {
      console.warn('[CODX manifest] Could not update public_manifest:', err);
    }
  }

  // Admin-only real-time listener (public pages use one-time version-gated reads via subscribePublicCollection)
  _subscribeAdminCollection(listenerKey, colName, storageKey, callback, onError) {
    this.listeners[listenerKey].push(callback);
    let firestoreUnsub = null;
    let disposed = false;
    let retriedOnce = false;

    const detach = () => {
      if (typeof firestoreUnsub === 'function') firestoreUnsub();
      firestoreUnsub = null;
    };

    const attach = async () => {
      try {
        await this.ensureVerifiedAdminToken();
      } catch {
        if (!disposed) callback([]);
        return;
      }
      if (disposed || this._isSigningOut) return;
      try {
        const colRef = collection(this.db, colName);
        firestoreUnsub = onSnapshot(
          colRef,
          (snap) => {
            if (disposed) return;
            const items = this._sortDocs(
              snap.docs.map((d) =>
                normalizeDocMediaUrls({
                  ...d.data(),
                  id: d.id,
                  createdAt: normalizeTimestamp(d.data()?.createdAt)
                })
              )
            );
            this._safeSetLocalAdminList(storageKey, items);
            callback(items);
          },
          async (err) => {
            if (disposed || this._isSigningOut) return;
            console.warn(`${colName} admin snapshot error:`, err);
            const isPerm = err && (err.code === 'permission-denied' || err.code === 'unauthenticated');
            if (isPerm && !retriedOnce) {
              retriedOnce = true;
              const probe = await this.probeRecoverPermissionDenied({
                path: colName,
                operation: 'onSnapshot (collection)',
                error: err
              });
              if (disposed || this._isSigningOut) return;
              if (probe.recovered) {
                detach();
                attach();
                return;
              }
              if (onError) onError(err, probe.diagnostics);
              callback([]);
              return;
            }
            const diag = await this.buildSafeAuthDiagnostics({
              path: colName,
              operation: 'onSnapshot (collection)',
              error: err
            });
            if (disposed || this._isSigningOut) return;
            if (onError) onError(err, diag);
            if (isPerm) {
              callback([]);
            } else {
              callback(this._safeGetLocalAdminList(storageKey));
            }
          }
        );
      } catch (e) {
        if (disposed || this._isSigningOut) return;
        console.warn(`${colName} snapshot attach fallback:`, e);
        const diag = await this.buildSafeAuthDiagnostics({
          path: colName,
          operation: 'onSnapshot attach',
          error: e
        });
        if (onError) onError(e, diag);
        callback([]);
      }
    };

    let authUnsub = null;
    if (this.auth) {
      this._authReadyPromise.then(() => {
        if (disposed) return;
        authUnsub = onAuthStateChanged(this.auth, () => {
          retriedOnce = false;
          detach();
          attach();
        });
      });
    } else {
      callback([]);
    }

    return () => {
      disposed = true;
      detach();
      if (typeof authUnsub === 'function') authUnsub();
      this.listeners[listenerKey] = this.listeners[listenerKey].filter((cb) => cb !== callback);
    };
  }

  // --- ADMIN CRUD: FRAMES ---
  subscribeFrames(callback, onError) {
    return this._subscribeAdminCollection('frames', 'frames', STORAGE_KEYS.FRAMES, callback, onError);
  }

  getLocalFrames() {
    return this._safeGetLocalAdminList(STORAGE_KEYS.FRAMES);
  }

  async addFrame(frameData) {
    let overlayUrl = frameData.overlayUrl || '';
    if (overlayUrl && overlayUrl.startsWith('data:image/')) {
      overlayUrl = await this.optimizeImageDataUrl(overlayUrl, {
        maxDim: 600,
        maxChars: 200000,
        keepAlpha: true
      });
    }

    const newFrame = this._cleanDoc({
      ...frameData,
      overlayUrl,
      styleType: overlayUrl ? 'custom-png' : (frameData.styleType || 'neon-apex'),
      id: 'frame-' + Date.now(),
      _order: -Date.now()
    });

    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'frames', newFrame.id), newFrame, { merge: true });
        await this._bumpManifest({ framesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Add frame', err);
        throw err;
      }
    }

    const current = this.getLocalFrames();
    const updated = [newFrame, ...current];
    this._safeSetLocalAdminList(STORAGE_KEYS.FRAMES, updated);
    this.listeners.frames.forEach((cb) => cb(updated));
    return newFrame;
  }

  async updateFrame(id, data) {
    const current = this.getLocalFrames();
    const patch = { ...data };
    if (patch.overlayUrl && String(patch.overlayUrl).startsWith('data:image/')) {
      patch.overlayUrl = await this.optimizeImageDataUrl(patch.overlayUrl, {
        maxDim: 600,
        maxChars: 200000,
        keepAlpha: true
      });
    }
    const updated = current.map((f) => (f.id === id ? this._cleanDoc({ ...f, ...patch }) : f));
    if (this.isFirebaseReady && this.db) {
      try {
        const target = updated.find((f) => f.id === id) || this._cleanDoc(patch);
        await setDoc(doc(this.db, 'frames', id), target, { merge: true });
        await this._bumpManifest({ framesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Update frame', err);
        throw err;
      }
    }
    this._safeSetLocalAdminList(STORAGE_KEYS.FRAMES, updated);
    this.listeners.frames.forEach((cb) => cb(updated));
    return true;
  }

  async deleteFrame(id) {
    if (this.isFirebaseReady && this.db) {
      try {
        await deleteDoc(doc(this.db, 'frames', id));
        await this._bumpManifest({ framesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Delete frame', err);
        throw err;
      }
    }

    const current = this.getLocalFrames();
    const updated = current.filter((f) => f.id !== id);
    this._safeSetLocalAdminList(STORAGE_KEYS.FRAMES, updated);
    this.listeners.frames.forEach((cb) => cb(updated));
    return true;
  }

  // --- ADMIN CRUD: ARTICLES & EVENTS ---
  subscribeArticles(callback, onError) {
    return this._subscribeAdminCollection('articles', 'codx_articles', STORAGE_KEYS.ARTICLES, callback, onError);
  }

  getLocalArticles() {
    return this._safeGetLocalAdminList(STORAGE_KEYS.ARTICLES);
  }

  async addArticle(data, { skipBump = false } = {}) {
    const nowTs = Date.now();
    let imageUrl = data.imageUrl || '';
    if (imageUrl && imageUrl.startsWith('data:image/')) {
      imageUrl = await this.optimizeImageDataUrl(imageUrl, {
        maxDim: 900,
        maxChars: 340000,
        keepAlpha: false
      });
    }
    const newArt = this._cleanDoc({
      author: 'CODX FEU Diliman',
      category: 'Announcement',
      badge: '@FEUD.CODX',
      readTime: '2 min read',
      facebookUrl: 'https://www.facebook.com/FEUD.CODX',
      ...data,
      imageUrl,
      id: data.id || 'art-' + nowTs + '-' + Math.floor(Math.random() * 1000),
      _order: typeof data._order === 'number' ? data._order : -nowTs
    });

    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'codx_articles', newArt.id), {
          ...newArt,
          createdAt: serverTimestamp()
        }, { merge: true });
        if (!skipBump) await this._bumpManifest({ articlesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Add article', err);
        throw err;
      }
    }

    const current = this.getLocalArticles();
    const updated = [newArt, ...current];
    this._safeSetLocalAdminList(STORAGE_KEYS.ARTICLES, updated);
    this.listeners.articles.forEach((cb) => cb(updated));
    return newArt;
  }

  parseFacebookPostsText(rawInput, defaultFbUrl = 'https://www.facebook.com/FEUD.CODX') {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return [];

    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) {
          return arr
            .filter((item) => item && (item.title || item.content || item.caption))
            .map((item) => {
              const body = String(item.content || item.caption || item.excerpt || '').trim();
              const firstLine = body.split('\n').map((l) => l.trim()).find(Boolean) || 'CODX Update';
              const autoTags = (body.match(/#[A-Za-z0-9_]+/g) || []).map((t) => t.slice(1)).slice(0, 6);
              return {
                title: String(item.title || firstLine.slice(0, 96)).trim(),
                category: item.category || 'Facebook Post',
                badge: item.badge || '@FEUD.CODX',
                date: item.date || 'DEC 2026',
                location: item.location || '',
                author: item.author || 'CODX FEU Diliman',
                readTime: item.readTime || '2 min read',
                excerpt: item.excerpt || (body.length > 180 ? body.slice(0, 177) + '...' : body || firstLine),
                content: body || item.title,
                imageUrl: item.imageUrl || '',
                tags: Array.isArray(item.tags) && item.tags.length > 0 ? item.tags : (autoTags.length > 0 ? autoTags : ['CODX', 'FEUDiliman']),
                linkUrl: item.linkUrl || '',
                linkLabel: item.linkLabel || 'VIEW DETAILS',
                facebookUrl: item.facebookUrl || item.url || defaultFbUrl
              };
            });
        }
      } catch {
        // fall through to plain-text multi-post parser
      }
    }

    const blocks = trimmed
      .split(/\n\s*(?:---+|=+)\s*\n/g)
      .map((b) => b.trim())
      .filter(Boolean);

    return blocks.map((block) => {
      const lines = block.split('\n').map((l) => l.trim());
      const nonEmpty = lines.filter(Boolean);

      let explicitTitle = '';
      let explicitDate = '';
      let explicitUrl = '';
      let explicitImage = '';
      let explicitCategory = '';
      let explicitLocation = '';
      const bodyLines = [];

      for (const line of lines) {
        const mTitle = line.match(/^Title\s*:\s*(.+)$/i);
        const mDate = line.match(/^Date\s*:\s*(.+)$/i);
        const mUrl = line.match(/^(?:Facebook\s*URL|Post\s*URL|URL|Link)\s*:\s*(https?:\/\/\S+)$/i);
        const mImg = line.match(/^Image(?:\s*URL)?\s*:\s*(\S+)$/i);
        const mCat = line.match(/^Category\s*:\s*(.+)$/i);
        const mLoc = line.match(/^(?:Location|Venue)\s*:\s*(.+)$/i);

        if (mTitle) explicitTitle = mTitle[1].trim();
        else if (mDate) explicitDate = mDate[1].trim();
        else if (mUrl) explicitUrl = mUrl[1].trim();
        else if (mImg) explicitImage = mImg[1].trim();
        else if (mCat) explicitCategory = mCat[1].trim();
        else if (mLoc) explicitLocation = mLoc[1].trim();
        else bodyLines.push(line);
      }

      const fullText = bodyLines.join('\n').trim() || block;
      const cleanFirstLine = (bodyLines.find((l) => l && !l.startsWith('#')) || nonEmpty[0] || 'CODX Dispatch')
        .replace(/^[[\]*•\s]+/, '')
        .trim();

      const title =
        explicitTitle ||
        (cleanFirstLine.length > 92 ? cleanFirstLine.slice(0, 89) + '...' : cleanFirstLine);

      const inlineFbMatch = fullText.match(/https?:\/\/(?:www\.|m\.)?facebook\.com\/\S+/i);
      const fbUrl = explicitUrl || (inlineFbMatch ? inlineFbMatch[0] : defaultFbUrl);

      const lower = fullText.toLowerCase();
      let category = explicitCategory || 'Facebook Post';
      if (!explicitCategory) {
        if (lower.includes('hackathon') || lower.includes('competition')) category = 'Hackathon';
        else if (lower.includes('workshop') || lower.includes('seminar') || lower.includes('webinar')) category = 'Workshop';
        else if (lower.includes('assembly') || lower.includes('event') || lower.includes('venue') || lower.includes('register')) category = 'Event';
        else if (lower.includes('recruit') || lower.includes('application') || lower.includes('join')) category = 'Announcement';
      }

      const hashtags = (fullText.match(/#[A-Za-z0-9_]+/g) || []).map((t) => t.slice(1));
      const uniqueTags = Array.from(new Set(hashtags)).slice(0, 6);
      if (uniqueTags.length === 0) uniqueTags.push('CODX', 'FEUDiliman');

      const summarySource = bodyLines
        .filter((l) => l && !/^#[A-Za-z0-9_\s#]+$/.test(l))
        .slice(explicitTitle ? 0 : 1)
        .join(' ')
        .trim() || fullText;
      const excerpt =
        summarySource.length > 190 ? summarySource.slice(0, 187) + '...' : summarySource;

      const wordCount = fullText.split(/\s+/).filter(Boolean).length;
      const readMins = Math.max(1, Math.round(wordCount / 160));

      return {
        title,
        category,
        badge: '@FEUD.CODX',
        date: explicitDate || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase(),
        location: explicitLocation,
        author: 'CODX FEU Diliman',
        readTime: `${readMins} min read`,
        excerpt,
        content: fullText,
        imageUrl: explicitImage,
        tags: uniqueTags,
        linkUrl: '',
        linkLabel: 'VIEW DETAILS',
        facebookUrl: fbUrl
      };
    });
  }

  async importArticlesBatch(postsArray) {
    if (!Array.isArray(postsArray) || postsArray.length === 0) return [];
    const inserted = [];
    const orderedInput = postsArray.slice().reverse();
    let tick = Date.now();
    for (const post of orderedInput) {
      tick += 1;
      const saved = await this.addArticle(
        {
          ...post,
          id: post.id || `codx-fb-${tick}`,
          _order: -tick
        },
        { skipBump: true }
      );
      inserted.push(saved);
    }
    await this._bumpManifest({ articlesVersion: Date.now() });
    return inserted;
  }

  async updateArticle(id, data) {
    const current = this.getLocalArticles();
    const patch = { ...data };
    if (patch.imageUrl && String(patch.imageUrl).startsWith('data:image/')) {
      patch.imageUrl = await this.optimizeImageDataUrl(patch.imageUrl, {
        maxDim: 900,
        maxChars: 340000,
        keepAlpha: false
      });
    }
    const updated = current.map((a) => (a.id === id ? this._cleanDoc({ ...a, ...patch }) : a));
    if (this.isFirebaseReady && this.db) {
      try {
        const target = updated.find((a) => a.id === id) || this._cleanDoc(patch);
        await setDoc(doc(this.db, 'codx_articles', id), target, { merge: true });
        await this._bumpManifest({ articlesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Update article', err);
        throw err;
      }
    }
    this._safeSetLocalAdminList(STORAGE_KEYS.ARTICLES, updated);
    this.listeners.articles.forEach((cb) => cb(updated));
    return true;
  }

  async deleteArticle(id) {
    if (this.isFirebaseReady && this.db) {
      try {
        await deleteDoc(doc(this.db, 'codx_articles', id));
        await this._bumpManifest({ articlesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Delete article', err);
        throw err;
      }
    }
    const current = this.getLocalArticles();
    const updated = current.filter((a) => a.id !== id);
    this._safeSetLocalAdminList(STORAGE_KEYS.ARTICLES, updated);
    this.listeners.articles.forEach((cb) => cb(updated));
    return true;
  }

  // --- ADMIN CRUD: TEAM / MEMBERS ---
  subscribeTeam(callback, onError) {
    return this._subscribeAdminCollection('team', 'codx_officers', STORAGE_KEYS.TEAM, callback, onError);
  }

  getLocalTeam() {
    return this._safeGetLocalAdminList(STORAGE_KEYS.TEAM);
  }

  async addTeamMember(data) {
    const current = this.getLocalTeam();
    let avatar = data.avatar || null;
    if (avatar && String(avatar).startsWith('data:image/')) {
      avatar = await this.optimizeImageDataUrl(avatar, {
        maxDim: 480,
        maxChars: 180000,
        keepAlpha: true
      });
    }
    const newMember = this._cleanDoc({
      ...data,
      avatar,
      id: 'team-' + Date.now(),
      _order: current.length + 1
    });
    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'codx_officers', newMember.id), newMember, { merge: true });
        await this._bumpManifest({ officersVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Add member', err);
        throw err;
      }
    }
    const updated = [...current, newMember];
    this._safeSetLocalAdminList(STORAGE_KEYS.TEAM, updated);
    this.listeners.team.forEach((cb) => cb(updated));
    return newMember;
  }

  async updateTeamMember(id, data) {
    const current = this.getLocalTeam();
    const patch = { ...data };
    if (patch.avatar && String(patch.avatar).startsWith('data:image/')) {
      patch.avatar = await this.optimizeImageDataUrl(patch.avatar, {
        maxDim: 480,
        maxChars: 180000,
        keepAlpha: true
      });
    }
    const updated = current.map((m) => (m.id === id ? this._cleanDoc({ ...m, ...patch }) : m));
    if (this.isFirebaseReady && this.db) {
      try {
        const target = updated.find((m) => m.id === id) || this._cleanDoc(patch);
        await setDoc(doc(this.db, 'codx_officers', id), target, { merge: true });
        await this._bumpManifest({ officersVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Update member', err);
        throw err;
      }
    }
    this._safeSetLocalAdminList(STORAGE_KEYS.TEAM, updated);
    this.listeners.team.forEach((cb) => cb(updated));
    return true;
  }

  async deleteTeamMember(id) {
    if (this.isFirebaseReady && this.db) {
      try {
        await deleteDoc(doc(this.db, 'codx_officers', id));
        await this._bumpManifest({ officersVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Delete member', err);
        throw err;
      }
    }
    const current = this.getLocalTeam();
    const updated = current.filter((m) => m.id !== id);
    this._safeSetLocalAdminList(STORAGE_KEYS.TEAM, updated);
    this.listeners.team.forEach((cb) => cb(updated));
    return true;
  }

  // --- ADMIN CRUD: COMMITTEES & TRACKS ---
  subscribeTracks(callback, onError) {
    return this._subscribeAdminCollection('tracks', 'codx_committees', STORAGE_KEYS.TRACKS, callback, onError);
  }

  getLocalTracks() {
    return this._safeGetLocalAdminList(STORAGE_KEYS.TRACKS);
  }

  async addTrack(trackData) {
    const current = this.getLocalTracks();
    const newTrack = this._cleanDoc({
      ...trackData,
      id: 'track-' + Date.now(),
      _order: current.length + 1
    });
    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'codx_committees', newTrack.id), newTrack, { merge: true });
        await this._bumpManifest({ committeesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Add committee track', err);
        throw err;
      }
    }
    const updated = [...current, newTrack];
    this._safeSetLocalAdminList(STORAGE_KEYS.TRACKS, updated);
    this.listeners.tracks.forEach((cb) => cb(updated));
    return newTrack;
  }

  async updateTrack(id, data) {
    const current = this.getLocalTracks();
    const updated = current.map((t) => (t.id === id ? this._cleanDoc({ ...t, ...data }) : t));
    if (this.isFirebaseReady && this.db) {
      try {
        const target = updated.find((t) => t.id === id) || this._cleanDoc(data);
        await setDoc(doc(this.db, 'codx_committees', id), target, { merge: true });
        await this._bumpManifest({ committeesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Update committee track', err);
        throw err;
      }
    }
    this._safeSetLocalAdminList(STORAGE_KEYS.TRACKS, updated);
    this.listeners.tracks.forEach((cb) => cb(updated));
    return true;
  }

  async deleteTrack(id) {
    if (this.isFirebaseReady && this.db) {
      try {
        await deleteDoc(doc(this.db, 'codx_committees', id));
        await this._bumpManifest({ committeesVersion: Date.now() });
      } catch (err) {
        this._reportSyncError('Delete committee track', err);
        throw err;
      }
    }
    const current = this.getLocalTracks();
    const updated = current.filter((t) => t.id !== id);
    this._safeSetLocalAdminList(STORAGE_KEYS.TRACKS, updated);
    this.listeners.tracks.forEach((cb) => cb(updated));
    return true;
  }

  // Legacy membership applications retired in favor of Google Forms.
  // Collection is locked (allow read, write: if false) in firestore.rules.

  // --- DEX Q&A CONFIG (single doc: site_config/dex_qa, lazy-loaded only when Dex opens) ---
  getCachedDexQa() {
    try {
      const raw = localStorage.getItem(DEX_QA_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const normalized = normalizeDexQaDoc({
        greeting: parsed.greeting,
        items: parsed.items
      });
      return {
        version: typeof parsed.version === 'number' ? parsed.version : null,
        greeting: normalized.greeting,
        items: normalized.items,
        exists: true
      };
    } catch {
      return null;
    }
  }

  _writeDexQaCache({ version = null, greeting, items }) {
    try {
      localStorage.setItem(
        DEX_QA_CACHE_KEY,
        JSON.stringify({
          version,
          syncedAt: Date.now(),
          greeting,
          items
        })
      );
    } catch {
      // ignore quota / private mode
    }
  }

  async fetchDexQaIfNeeded() {
    const cached = this.getCachedDexQa();
    const fallback = cached || {
      version: null,
      greeting: DEFAULT_DEX_GREETING,
      items: DEFAULT_DEX_QA_ITEMS.map((it) => ({ ...it })),
      exists: false
    };

    if (!this.isFirebaseReady || !this.db) {
      return fallback;
    }

    try {
      const manifest = await this.ensurePublicManifest(false);
      const remoteVersion =
        manifest && manifest.exists && typeof manifest.dexQaVersion === 'number'
          ? manifest.dexQaVersion
          : null;

      if (cached && remoteVersion !== null && remoteVersion > 0 && cached.version === remoteVersion) {
        return cached;
      }

      const snap = await withTimeout(
        getDoc(doc(this.db, 'site_config', 'dex_qa')),
        NETWORK_TIMEOUT_MS,
        'Dex Q&A fetch'
      );

      if (!snap.exists()) {
        return {
          version: remoteVersion,
          greeting: DEFAULT_DEX_GREETING,
          items: DEFAULT_DEX_QA_ITEMS.map((it) => ({ ...it })),
          exists: false
        };
      }

      const normalized = normalizeDexQaDoc(snap.data() || {});
      this._writeDexQaCache({
        version: remoteVersion,
        greeting: normalized.greeting,
        items: normalized.items
      });
      return { ...normalized, version: remoteVersion };
    } catch {
      return fallback;
    }
  }

  async fetchDexQaForAdmin() {
    if (!this.isFirebaseReady || !this.db) {
      return normalizeDexQaDoc(null);
    }
    const snap = await withTimeout(
      getDocFromServer(doc(this.db, 'site_config', 'dex_qa')),
      NETWORK_TIMEOUT_MS,
      'Loading Dex Q&A'
    );
    if (!snap.exists()) {
      return normalizeDexQaDoc(null);
    }
    return normalizeDexQaDoc(snap.data() || {});
  }

  async saveDexQaConfig({ greeting, items }) {
    await this.ensureVerifiedAdminToken();
    const normalized = normalizeDexQaDoc({ greeting, items });
    const nextVersion = Date.now();
    const ref = doc(this.db, 'site_config', 'dex_qa');

    await withTimeout(
      setDoc(
        ref,
        {
          greeting: normalized.greeting,
          items: normalized.items,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      ),
      NETWORK_TIMEOUT_MS,
      'Saving Dex Q&A'
    );

    await this._bumpManifest({ dexQaVersion: nextVersion });
    this._writeDexQaCache({
      version: nextVersion,
      greeting: normalized.greeting,
      items: normalized.items
    });
    return { ...normalized, version: nextVersion };
  }

  // --- ADMIN ACTIVE EVENT BANNER & PUBLIC MANIFEST SYNC ---
  getLocalActiveEvent() {
    const cached = this._readVersionedCache(STORAGE_KEYS.ACTIVE_EVENT);
    return cached?.activeEvent ? { ...DEFAULT_ACTIVE_EVENT, ...cached.activeEvent } : DEFAULT_ACTIVE_EVENT;
  }

  subscribeActiveEvent(callback) {
    this.listeners.activeEvent.push(callback);
    callback(this.getLocalActiveEvent());

    let firestoreUnsub = null;
    const detach = () => {
      if (typeof firestoreUnsub === 'function') firestoreUnsub();
      firestoreUnsub = null;
    };

    const attach = () => {
      if (!this.isFirebaseReady || !this.db || !this.isAuthorizedAdmin()) return;
      try {
        const ref = doc(this.db, 'site_config', 'active_event');
        firestoreUnsub = onSnapshot(
          ref,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() || {};
              const next = {
                ...DEFAULT_ACTIVE_EVENT,
                ...data,
                updatedAt: normalizeTimestamp(data.updatedAt)
              };
              this._writeVersionedCache(STORAGE_KEYS.ACTIVE_EVENT, { activeEvent: next });
              callback(next);
            }
          },
          () => callback(this.getLocalActiveEvent())
        );
      } catch (err) {
        console.warn('Admin active event snapshot fallback:', err);
      }
    };

    let authUnsub = null;
    if (this.auth) {
      authUnsub = onAuthStateChanged(this.auth, () => {
        detach();
        attach();
      });
    }

    return () => {
      detach();
      if (typeof authUnsub === 'function') authUnsub();
      this.listeners.activeEvent = this.listeners.activeEvent.filter((cb) => cb !== callback);
    };
  }

  async saveActiveEvent(eventData) {
    const cleanId = String(eventData.id || DEFAULT_ACTIVE_EVENT.id)
      .trim()
      .replace(/[^A-Za-z0-9_-]/g, '-')
      .replace(/^-+|-+$/g, '') || DEFAULT_ACTIVE_EVENT.id;

    const next = this._cleanDoc({
      ...this.getLocalActiveEvent(),
      ...eventData,
      id: cleanId,
      active: Boolean(eventData.active)
    });

    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(
          doc(this.db, 'site_config', 'active_event'),
          { ...next, updatedAt: serverTimestamp() },
          { merge: true }
        );
        await this._bumpManifest({ activeEvent: next });
      } catch (err) {
        this._reportSyncError('Save active event', err);
        throw err;
      }
    }

    this._writeVersionedCache(STORAGE_KEYS.ACTIVE_EVENT, { activeEvent: next });
    this.listeners.activeEvent.forEach((cb) => cb(next));
    return next;
  }

  // --- MULTI-EVENT METADATA MANAGER (events/{eventId}) ---
  sanitizeEventSlug(rawSlug, fallbackTitle = '') {
    const src = String(rawSlug || fallbackTitle || DEFAULT_ACTIVE_EVENT.id)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    return src || 'event-' + Date.now();
  }

  getLocalEventsList() {
    const cached = this._readVersionedCache(STORAGE_KEYS.EVENTS_LIST);
    return cached && Array.isArray(cached.items) ? cached.items : [];
  }

  async fetchEventsAndActiveBannerFromServer() {
    try {
      await this.ensureVerifiedAdminToken();
    } catch {
      return { events: [], activeEvent: this.getLocalActiveEvent(), fromCache: true };
    }

    let liveBanner = this.getLocalActiveEvent();
    let bannerSnapExists = false;
    try {
      const evSnap = await withTimeout(
        getDocFromServer(doc(this.db, 'site_config', 'active_event')),
        NETWORK_TIMEOUT_MS,
        'Loading active banner'
      );
      if (evSnap.exists()) {
        bannerSnapExists = true;
        const d = evSnap.data() || {};
        liveBanner = {
          ...DEFAULT_ACTIVE_EVENT,
          ...d,
          updatedAt: normalizeTimestamp(d.updatedAt)
        };
        this._writeVersionedCache(STORAGE_KEYS.ACTIVE_EVENT, { activeEvent: liveBanner });
        this.listeners.activeEvent.forEach((cb) => cb(liveBanner));
      }
    } catch (err) {
      // If offline or error, try default cached banner
      if (err && err.code !== 'unavailable') {
        console.warn('Active banner server read issue:', err);
      }
    }

    const loadEventsSnap = async () => {
      const snap = await withTimeout(
        getDocsFromServer(collection(this.db, 'events')),
        NETWORK_TIMEOUT_MS,
        'Loading events list'
      );
      let loaded = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          ...data,
          id: d.id,
          status: data.status === 'archived' ? 'archived' : 'active',
          createdAt: normalizeTimestamp(data.createdAt),
          updatedAt: normalizeTimestamp(data.updatedAt)
        };
      });

      // Legacy migration: if an active_event doc exists (or cached legacy slug exists) and has no events/{eventId} doc yet,
      // create it cleanly so past check-ins under that slug are never orphaned.
      const candidateSlug = bannerSnapExists ? liveBanner.id : '';
      if (candidateSlug && !loaded.some((ev) => ev.id === candidateSlug)) {
        const migrated = {
          id: candidateSlug,
          title: liveBanner.title || 'CODX Campus Event',
          dateLabel: liveBanner.dateLabel || '',
          venue: liveBanner.venue || '',
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        try {
          await setDoc(
            doc(this.db, 'events', candidateSlug),
            { ...migrated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
            { merge: true }
          );
          loaded.unshift(migrated);
        } catch {
          loaded.unshift(migrated);
        }
      }

      loaded.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
      this._writeVersionedCache(STORAGE_KEYS.EVENTS_LIST, { items: loaded });
      return loaded;
    };

    try {
      const events = await loadEventsSnap();
      return { events, activeEvent: liveBanner, fromCache: false };
    } catch (err) {
      if (err && (err.code === 'permission-denied' || err.code === 'unauthenticated')) {
        const probe = await this.probeRecoverPermissionDenied({
          path: 'events',
          operation: 'getDocsFromServer (list)',
          error: err
        });
        if (probe.recovered) {
          try {
            const events = await loadEventsSnap();
            return { events, activeEvent: liveBanner, fromCache: false };
          } catch (retryErr) {
            retryErr.diagnostics = await this.buildSafeAuthDiagnostics({
              path: 'events',
              operation: 'getDocsFromServer (list retry)',
              error: retryErr
            });
            return {
              events: this.getLocalEventsList(),
              activeEvent: liveBanner,
              fromCache: true,
              error: retryErr,
              diagnostics: retryErr.diagnostics
            };
          }
        }
        err.diagnostics = probe.diagnostics;
        return {
          events: this.getLocalEventsList(),
          activeEvent: liveBanner,
          fromCache: true,
          error: err,
          diagnostics: probe.diagnostics
        };
      }
      const diag = await this.buildSafeAuthDiagnostics({
        path: 'events',
        operation: 'getDocsFromServer (list)',
        error: err
      });
      err.diagnostics = diag;
      return {
        events: this.getLocalEventsList(),
        activeEvent: liveBanner,
        fromCache: true,
        error: err,
        diagnostics: diag
      };
    }
  }

  async saveEventMetadata(eventData, originalId = '') {
    await this._authReadyPromise;
    if (!this.isFirebaseReady || !this.db || !this.isAuthorizedAdmin()) {
      throw new Error('Admin authentication required.');
    }
    const cleanId = originalId
      ? this.sanitizeEventSlug(originalId)
      : this.sanitizeEventSlug(eventData.id, eventData.title);
    const cleanTitle = String(eventData.title || '').trim().slice(0, 120);
    if (!cleanTitle) {
      throw new Error('Event title is required.');
    }

    const existingList = this.getLocalEventsList();
    const prev = existingList.find((x) => x.id === cleanId);
    const status = eventData.status === 'archived' ? 'archived' : 'active';
    const nowIso = new Date().toISOString();

    const payload = this._cleanDoc({
      id: cleanId,
      title: cleanTitle,
      dateLabel: String(eventData.dateLabel || '').trim().slice(0, 80),
      venue: String(eventData.venue || '').trim().slice(0, 120),
      status
    });

    await setDoc(
      doc(this.db, 'events', cleanId),
      {
        ...payload,
        createdAt: prev?.createdAt ? prev.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    // Keep live banner synchronized if this event is currently live
    const curBanner = this.getLocalActiveEvent();
    if (curBanner?.active && curBanner.id === cleanId) {
      await this.saveActiveEvent({
        ...payload,
        active: status !== 'archived'
      });
    }

    const updatedItem = {
      ...(prev || {}),
      ...payload,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso
    };
    const nextList = [updatedItem, ...existingList.filter((x) => x.id !== cleanId)];
    this._writeVersionedCache(STORAGE_KEYS.EVENTS_LIST, { items: nextList });
    return { item: updatedItem, list: nextList };
  }

  async setBannerLiveEvent(eventObj, makeLive) {
    if (!eventObj || !eventObj.id) {
      throw new Error('Select a valid event first.');
    }
    const saved = await this.saveActiveEvent({
      id: eventObj.id,
      title: eventObj.title || 'CODX Campus Event',
      dateLabel: eventObj.dateLabel || '',
      venue: eventObj.venue || '',
      active: Boolean(makeLive)
    });
    return saved;
  }

  async setEventArchiveStatus(eventObj, nextStatus, { viaDelete = false } = {}) {
    await this._authReadyPromise;
    if (!this.isFirebaseReady || !this.db || !this.isAuthorizedAdmin() || !eventObj?.id) {
      throw new Error('Admin authentication required.');
    }
    const status = nextStatus === 'archived' ? 'archived' : 'active';
    const patch = status === 'archived'
      ? {
          status: 'archived',
          archivedAt: serverTimestamp(),
          archivedViaDelete: Boolean(viaDelete),
          updatedAt: serverTimestamp()
        }
      : {
          status: 'active',
          archivedAt: deleteField(),
          archivedViaDelete: deleteField(),
          updatedAt: serverTimestamp()
        };

    await setDoc(doc(this.db, 'events', eventObj.id), patch, { merge: true });

    const curBanner = this.getLocalActiveEvent();
    if (status === 'archived' && curBanner?.id === eventObj.id && curBanner?.active) {
      await this.saveActiveEvent({
        ...curBanner,
        active: false
      });
    }

    const nowIso = new Date().toISOString();
    const nextList = this.getLocalEventsList().map((ev) => {
      if (ev.id !== eventObj.id) return ev;
      if (status === 'archived') {
        return {
          ...ev,
          status: 'archived',
          archivedAt: nowIso,
          archivedViaDelete: Boolean(viaDelete),
          updatedAt: nowIso
        };
      }
      const restored = { ...ev, status: 'active', updatedAt: nowIso };
      delete restored.archivedAt;
      delete restored.archivedViaDelete;
      return restored;
    });
    this._writeVersionedCache(STORAGE_KEYS.EVENTS_LIST, { items: nextList });
    return nextList;
  }

  async deleteEventMetadata(eventId) {
    await this._authReadyPromise;
    if (!this.isFirebaseReady || !this.db || !this.isAuthorizedAdmin() || !eventId) {
      throw new Error('Admin authentication required.');
    }
    // Server-side guard check before attempting deleteDoc (firestore.rules enforces this too)
    const snap = await withTimeout(
      getDocFromServer(doc(this.db, 'events', eventId)),
      NETWORK_TIMEOUT_MS,
      'Verifying event status'
    );
    if (snap.exists() && snap.data()?.status !== 'archived') {
      throw new Error('Event must be moved to Archived before it can be permanently deleted.');
    }

    const curBanner = this.getLocalActiveEvent();
    if (curBanner?.id === eventId && curBanner?.active) {
      await this.saveActiveEvent({
        ...curBanner,
        active: false
      });
    }
    await deleteDoc(doc(this.db, 'events', eventId));
    const nextList = this.getLocalEventsList().filter((ev) => ev.id !== eventId);
    this._writeVersionedCache(STORAGE_KEYS.EVENTS_LIST, { items: nextList });
    return nextList;
  }

  // --- CHECK-IN OPTIONS (Courses & Blocks in site_config/checkin_options) ---
  getLocalCheckInOptions() {
    const cached = this._readVersionedCache(STORAGE_KEYS.CHECKIN_OPTIONS);
    if (cached && Array.isArray(cached.courses) && Array.isArray(cached.blocks)) {
      return {
        courses: cached.courses,
        blocks: cached.blocks
      };
    }
    return {
      courses: [...DEFAULT_CHECKIN_OPTIONS.courses],
      blocks: [...DEFAULT_CHECKIN_OPTIONS.blocks]
    };
  }

  async fetchCheckInOptions() {
    const fallback = this.getLocalCheckInOptions();
    try {
      await this.ensureVerifiedAdminToken();
    } catch {
      return fallback;
    }
    try {
      const snap = await withTimeout(
        getDocFromServer(doc(this.db, 'site_config', 'checkin_options')),
        NETWORK_TIMEOUT_MS,
        'Loading courses and blocks'
      );
      if (snap.exists()) {
        const d = snap.data() || {};
        const clean = {
          courses: Array.isArray(d.courses) && d.courses.length > 0 ? d.courses : fallback.courses,
          blocks: Array.isArray(d.blocks) && d.blocks.length > 0 ? d.blocks : fallback.blocks
        };
        this._writeVersionedCache(STORAGE_KEYS.CHECKIN_OPTIONS, clean);
        return clean;
      }
    } catch {
      // ignore offline/network miss and use cached presets
    }
    return fallback;
  }

  async saveCheckInOptions({ courses, blocks }) {
    const normalizeList = (arr) =>
      Array.from(
        new Set(
          (arr || [])
            .map((x) => String(x || '').trim().toUpperCase().replace(/\|+/g, ' ').slice(0, 32))
            .filter(Boolean)
        )
      );

    const clean = {
      courses: normalizeList(courses),
      blocks: normalizeList(blocks)
    };
    this._writeVersionedCache(STORAGE_KEYS.CHECKIN_OPTIONS, clean);

    if (this.isFirebaseReady && this.db && this.auth?.currentUser) {
      await setDoc(
        doc(this.db, 'site_config', 'checkin_options'),
        { ...clean, updatedAt: serverTimestamp() },
        { merge: true }
      );
    }
    return clean;
  }

  async fetchEventCheckInsFromServer(eventId) {
    if (!eventId) {
      throw new Error('Admin authentication required.');
    }
    await this.ensureVerifiedAdminToken();
    const safeEventId = String(eventId).trim().replace(/[^A-Za-z0-9_-]/g, '-');
    if (!safeEventId) return { items: [], syncedAt: Date.now() };

    const snap = await withTimeout(
      getDocsFromServer(collection(this.db, 'events', safeEventId, 'checkins')),
      NETWORK_TIMEOUT_MS,
      'Syncing check-ins'
    );
    const items = snap.docs
      .map((d) => {
        const data = d.data() || {};
        const ts =
          normalizeTimestamp(data.checkedInAt) ||
          normalizeTimestamp(data.scannedAt) ||
          data.clientCheckedInAt ||
          data.clientScannedAt ||
          '';
        const rawStatus = String(data.status || '').trim().toLowerCase();
        const normalizedStatus =
          rawStatus === 'archived'
            ? 'archived'
            : rawStatus === 'checked_out'
              ? 'checked_out'
              : 'checked_in';
        return {
          ...data,
          id: d.id,
          status: normalizedStatus,
          checkedInAt: ts,
          scannedAt: ts,
          checkedOutAt: normalizeTimestamp(data.checkedOutAt) || data.checkedOutAtIso || '',
          archivedAt: normalizeTimestamp(data.archivedAt) || data.archivedAtIso || '',
          archivedFromStatus: data.archivedFromStatus === 'checked_out' ? 'checked_out' : (data.archivedFromStatus ? 'checked_in' : ''),
          hasPendingWrites: false
        };
      })
      .sort((a, b) => String(b.checkedInAt || '').localeCompare(String(a.checkedInAt || '')));
    return { items, syncedAt: Date.now() };
  }

  // --- OFFLINE WRITE-AHEAD LOG (WAL) & EVENT CHECK-IN ---
  _readAllWal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CHECKIN_WAL);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  _writeAllWal(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.CHECKIN_WAL, JSON.stringify((list || []).slice(0, 2500)));
    } catch (err) {
      console.warn('WAL save warning:', err);
    }
  }

  getCheckInWal(eventId = '') {
    const safeEventId = eventId
      ? String(eventId).trim().replace(/[^A-Za-z0-9_-]/g, '-')
      : '';
    const all = this._readAllWal();
    return safeEventId ? all.filter((item) => item.eventId === safeEventId) : all;
  }

  _upsertWalEntry(entry) {
    const all = this._readAllWal();
    const idx = all.findIndex((x) => x.eventId === entry.eventId && x.docId === entry.docId);
    if (idx >= 0) {
      all[idx] = {
        ...all[idx],
        ...entry,
        checkedInAt: all[idx].checkedInAt || entry.checkedInAt
      };
    } else {
      all.unshift(entry);
    }
    this._writeAllWal(all);
    return idx >= 0 ? all[idx] : entry;
  }

  _removeWalEntry(eventId, docId) {
    const all = this._readAllWal();
    const next = all.filter((x) => !(x.eventId === eventId && x.docId === docId));
    if (next.length !== all.length) {
      this._writeAllWal(next);
    }
  }

  getSheetsMirrorConfig() {
    const envUrl = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SHEETS_WEBHOOK_URL) || '';
    const envSecret = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SHEETS_SECRET) || '';
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SHEETS_CFG);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          webhookUrl: parsed.webhookUrl || envUrl,
          secret: parsed.secret || envSecret
        };
      }
    } catch { }
    return { webhookUrl: envUrl, secret: envSecret };
  }

  async saveSheetsMirrorConfig(cfg) {
    const clean = {
      webhookUrl: String(cfg?.webhookUrl || '').trim(),
      secret: String(cfg?.secret || '').trim()
    };
    try {
      localStorage.setItem(STORAGE_KEYS.SHEETS_CFG, JSON.stringify(clean));
    } catch { }
    if (this.isFirebaseReady && this.db && this.auth?.currentUser) {
      try {
        await setDoc(
          doc(this.db, 'site_config', 'admin_settings'),
          { sheetsWebhookUrl: clean.webhookUrl, sheetsSecret: clean.secret, updatedAt: serverTimestamp() },
          { merge: true }
        );
      } catch (err) {
        this._reportSyncError('Save Google Sheets mirror settings', err);
      }
    }
    return clean;
  }

  async fetchSheetsMirrorConfig() {
    const localCfg = this.getSheetsMirrorConfig();
    try {
      await this.ensureVerifiedAdminToken();
    } catch {
      return localCfg;
    }
    try {
      const snap = await getDoc(doc(this.db, 'site_config', 'admin_settings'));
      if (snap.exists()) {
        const d = snap.data() || {};
        const merged = {
          webhookUrl: d.sheetsWebhookUrl || localCfg.webhookUrl || '',
          secret: d.sheetsSecret || localCfg.secret || ''
        };
        try {
          localStorage.setItem(STORAGE_KEYS.SHEETS_CFG, JSON.stringify(merged));
        } catch { }
        return merged;
      }
    } catch { }
    return localCfg;
  }

  async fetchValidCodesCache() {
    try {
      await this.ensureVerifiedAdminToken();
    } catch {
      return null;
    }
    try {
      const snap = await getDoc(doc(this.db, 'metadata', 'valid_codes'));
      return snap.exists() ? snap.data() : null;
    } catch {
      return null;
    }
  }

  async postToSheetsWebhook(payload) {
    const { webhookUrl, secret } = this.getSheetsMirrorConfig();
    if (!webhookUrl) return { skipped: true };
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          ...payload,
          secret: secret || ''
        })
      });
      return { sent: true };
    } catch (err) {
      console.warn('Sheets mirror POST failed:', err);
      return { sent: false, error: err };
    }
  }

  async pushAllCheckInsToSheet(rows, eventId = '') {
    const { webhookUrl, secret } = this.getSheetsMirrorConfig();
    if (!webhookUrl) {
      throw new Error('Configure a Google Apps Script Web App URL first.');
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return { sent: true, count: 0 };
    }
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        mode: 'batch',
        eventId,
        secret: secret || '',
        rows: rows.map((r) => ({
          timestamp: r.checkedInAt || r.scannedAt || r.clientCheckedInAt || new Date().toISOString(),
          studentId: r.studentId,
          fullName: r.name,
          course: r.course,
          section: r.section,
          role: r.role || 'Attendee / Non-Member',
          scannedBy: r.scannedBy || 'CODXADMIN',
          eventId: r.eventId || eventId
        }))
      })
    });
    return { sent: true, count: rows.length };
  }

  async recordEventCheckIn(eventId, attendee, scannedBy = 'CODXADMIN', options = {}) {
    if (!this.isFirebaseReady || !this.db) {
      throw new Error('Database not connected.');
    }
    const safeEventId = String(eventId || '').trim().replace(/[^A-Za-z0-9_-]/g, '-');
    if (!safeEventId) {
      throw new Error('Select or create an event before recording check-ins.');
    }

    const source = options.source === 'manual' ? 'manual' : 'qr';
    const statusToResult = (st) =>
      st === 'archived'
        ? 'previously_archived'
        : st === 'checked_out'
          ? 'previously_checked_out'
          : 'already_checked_in';

    const knownExisting = Array.isArray(options.knownCheckIns)
      ? options.knownCheckIns.find((x) => x.id === attendee.docId || x.studentId === attendee.studentId)
      : null;
    if (knownExisting) {
      return {
        status: statusToResult(knownExisting.status),
        attendee: knownExisting
      };
    }

    const docRef = doc(this.db, 'events', safeEventId, 'checkins', attendee.docId);
    const localWalExisting = this._readAllWal().find(
      (x) => x.eventId === safeEventId && x.docId === attendee.docId
    );

    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const prev = existingSnap.data() || {};
        const origTs =
          normalizeTimestamp(prev.checkedInAt) ||
          prev.clientCheckedInAt ||
          prev.scannedAt ||
          '';
        const outTs = normalizeTimestamp(prev.checkedOutAt) || prev.checkedOutAtIso || '';
        const archTs = normalizeTimestamp(prev.archivedAt) || prev.archivedAtIso || '';
        const rawPrevStatus = String(prev.status || '').trim().toLowerCase();
        const prevStatus =
          rawPrevStatus === 'archived'
            ? 'archived'
            : rawPrevStatus === 'checked_out'
              ? 'checked_out'
              : 'checked_in';
        const mergedAttendee = {
          ...prev,
          id: existingSnap.id,
          status: prevStatus,
          checkedInAt: origTs,
          checkedOutAt: outTs,
          archivedAt: archTs
        };
        this._upsertWalEntry({
          eventId: safeEventId,
          docId: attendee.docId,
          studentId: mergedAttendee.studentId || attendee.studentId,
          name: mergedAttendee.name || attendee.name,
          course: mergedAttendee.course || attendee.course,
          section: mergedAttendee.section || attendee.section,
          role: mergedAttendee.role || attendee.role,
          source: mergedAttendee.source || source,
          status: prevStatus,
          checkedInAt: origTs || new Date().toISOString(),
          checkedOutAt: outTs || '',
          archivedAt: archTs || '',
          archivedFromStatus: prev.archivedFromStatus || '',
          synced: true
        });
        return {
          status: statusToResult(prevStatus),
          attendee: mergedAttendee
        };
      }
    } catch {
      if (localWalExisting) {
        return {
          status: statusToResult(localWalExisting.status),
          attendee: localWalExisting
        };
      }
    }

    if (localWalExisting) {
      return {
        status: statusToResult(localWalExisting.status),
        attendee: localWalExisting
      };
    }

    const nowIso = new Date().toISOString();
    const record = this._cleanDoc({
      studentId: attendee.studentId,
      name: String(attendee.name || '').trim(),
      course: attendee.course || '',
      section: attendee.section || '',
      role: attendee.role || 'Attendee / Non-Member',
      status: 'checked_in',
      source,
      eventId: safeEventId,
      rawQr: attendee.raw || '',
      scannedBy: scannedBy || 'CODXADMIN',
      clientCheckedInAt: nowIso
    });

    this._upsertWalEntry({
      eventId: safeEventId,
      docId: attendee.docId,
      ...record,
      checkedInAt: nowIso,
      synced: false
    });

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    const writePromise = setDoc(docRef, {
      ...record,
      checkedInAt: serverTimestamp(),
      scannedAt: serverTimestamp()
    });

    const syncPromise = (async () => {
      await writePromise;
      await waitForPendingWrites(this.db);
      this._upsertWalEntry({
        eventId: safeEventId,
        docId: attendee.docId,
        synced: true
      });
      this.postToSheetsWebhook({
        timestamp: nowIso,
        studentId: record.studentId,
        fullName: record.name || 'Walk-in',
        course: record.course,
        section: record.section,
        role: record.role,
        scannedBy: record.scannedBy,
        eventId: safeEventId
      });
      return true;
    })();

    return {
      status: isOffline ? 'queued_offline' : 'saving_local',
      attendee: { ...record, id: attendee.docId, checkedInAt: nowIso },
      syncPromise
    };
  }

  async checkOutAttendee(eventId, studentId) {
    await this.ensureVerifiedAdminToken();
    const safeEventId = String(eventId || '').trim().replace(/[^A-Za-z0-9_-]/g, '-');
    const docId = String(studentId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!safeEventId || !docId) {
      throw new Error('Invalid event or student ID.');
    }

    const nowIso = new Date().toISOString();
    const docRef = doc(this.db, 'events', safeEventId, 'checkins', docId);
    // Merge update preserves original checkedInAt untouched (enforced by firestore.rules too).
    await setDoc(
      docRef,
      {
        status: 'checked_out',
        checkedOutAt: serverTimestamp(),
        checkedOutAtIso: nowIso,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    await waitForPendingWrites(this.db).catch(() => {});

    // Keep local WAL aligned so Sync Now / flushPendingWal cannot revert status back to checked_in
    const existingWal = this._readAllWal().find(
      (x) => x.eventId === safeEventId && x.docId === docId
    );
    if (existingWal) {
      this._upsertWalEntry({
        ...existingWal,
        status: 'checked_out',
        checkedOutAt: nowIso,
        synced: true
      });
    } else {
      this._upsertWalEntry({
        eventId: safeEventId,
        docId,
        studentId: docId,
        status: 'checked_out',
        checkedOutAt: nowIso,
        synced: true
      });
    }
    return { status: 'checked_out', checkedOutAt: nowIso };
  }

  async undoCheckOutAttendee(eventId, studentId) {
    await this.ensureVerifiedAdminToken();
    const safeEventId = String(eventId || '').trim().replace(/[^A-Za-z0-9_-]/g, '-');
    const docId = String(studentId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!safeEventId || !docId) {
      throw new Error('Invalid event or student ID.');
    }

    const docRef = doc(this.db, 'events', safeEventId, 'checkins', docId);
    // Keeps original checkedInAt untouched and clears checked-out metadata.
    await setDoc(
      docRef,
      {
        status: 'checked_in',
        checkedOutAt: deleteField(),
        checkedOutAtIso: deleteField(),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    await waitForPendingWrites(this.db).catch(() => {});

    const existingWal = this._readAllWal().find(
      (x) => x.eventId === safeEventId && x.docId === docId
    );
    if (existingWal) {
      this._upsertWalEntry({
        ...existingWal,
        status: 'checked_in',
        checkedOutAt: '',
        synced: true
      });
    }
    return { status: 'checked_in' };
  }

  // Backward-compatible alias for any callers using the previous name
  async restoreCheckInAttendee(eventId, studentId) {
    return this.undoCheckOutAttendee(eventId, studentId);
  }

  async archiveAttendee(eventId, studentId, currentStatus = 'checked_in') {
    await this.ensureVerifiedAdminToken();
    const safeEventId = String(eventId || '').trim().replace(/[^A-Za-z0-9_-]/g, '-');
    const docId = String(studentId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!safeEventId || !docId) {
      throw new Error('Invalid event or student ID.');
    }

    const fromStatus = currentStatus === 'checked_out' ? 'checked_out' : 'checked_in';
    const nowIso = new Date().toISOString();
    const docRef = doc(this.db, 'events', safeEventId, 'checkins', docId);
    // Merge update preserves original checkedInAt and any existing checkedOutAt / checkedOutAtIso.
    await setDoc(
      docRef,
      {
        status: 'archived',
        archivedAt: serverTimestamp(),
        archivedAtIso: nowIso,
        archivedFromStatus: fromStatus,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    await waitForPendingWrites(this.db).catch(() => {});

    const existingWal = this._readAllWal().find(
      (x) => x.eventId === safeEventId && x.docId === docId
    );
    if (existingWal) {
      this._upsertWalEntry({
        ...existingWal,
        status: 'archived',
        archivedAt: nowIso,
        archivedFromStatus: fromStatus,
        synced: true
      });
    } else {
      this._upsertWalEntry({
        eventId: safeEventId,
        docId,
        studentId: docId,
        status: 'archived',
        archivedAt: nowIso,
        archivedFromStatus: fromStatus,
        synced: true
      });
    }
    return { status: 'archived', archivedAt: nowIso, archivedFromStatus: fromStatus };
  }

  async restoreArchivedAttendee(eventId, studentId, archivedFromStatus = 'checked_in') {
    await this.ensureVerifiedAdminToken();
    const safeEventId = String(eventId || '').trim().replace(/[^A-Za-z0-9_-]/g, '-');
    const docId = String(studentId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!safeEventId || !docId) {
      throw new Error('Invalid event or student ID.');
    }

    const restoredStatus = archivedFromStatus === 'checked_out' ? 'checked_out' : 'checked_in';
    const docRef = doc(this.db, 'events', safeEventId, 'checkins', docId);
    // Restores prior status while keeping checkedInAt (and checkedOutAt if present).
    await setDoc(
      docRef,
      {
        status: restoredStatus,
        archivedAt: deleteField(),
        archivedAtIso: deleteField(),
        archivedFromStatus: deleteField(),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    await waitForPendingWrites(this.db).catch(() => {});

    const existingWal = this._readAllWal().find(
      (x) => x.eventId === safeEventId && x.docId === docId
    );
    if (existingWal) {
      this._upsertWalEntry({
        ...existingWal,
        status: restoredStatus,
        archivedAt: '',
        archivedFromStatus: '',
        synced: true
      });
    }
    return { status: restoredStatus };
  }

  async deleteArchivedAttendee(eventId, studentId) {
    await this.ensureVerifiedAdminToken();
    const safeEventId = String(eventId || '').trim().replace(/[^A-Za-z0-9_-]/g, '-');
    const docId = String(studentId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!safeEventId || !docId) {
      throw new Error('Invalid event or student ID.');
    }

    const docRef = doc(this.db, 'events', safeEventId, 'checkins', docId);
    // Re-check live server status before attempting permanent delete (matches firestore.rules).
    const snap = await withTimeout(
      getDocFromServer(docRef),
      NETWORK_TIMEOUT_MS,
      'Verifying attendee status'
    );
    if (snap.exists() && snap.data()?.status !== 'archived') {
      throw new Error('Attendee must be moved to Archive / Trash before permanent deletion.');
    }

    if (snap.exists()) {
      await deleteDoc(docRef);
    }
    // Remove only this event + student entry from WAL so Sync Now cannot resurrect the row
    this._removeWalEntry(safeEventId, docId);
    return { deleted: true };
  }

  async flushPendingWal(eventId) {
    if (!this.isFirebaseReady || !this.db) return 0;
    const pending = this.getCheckInWal(eventId).filter(
      (x) => !x.synced && x.status !== 'checked_out' && x.status !== 'archived'
    );
    let syncedCount = 0;
    for (const item of pending) {
      try {
        const docRef = doc(this.db, 'events', item.eventId, 'checkins', item.docId);
        let existing = null;
        try {
          existing = await withTimeout(getDocFromServer(docRef), 4000, 'Checking existing check-in');
        } catch {
          existing = await getDoc(docRef);
        }
        if (!existing.exists()) {
          await setDoc(docRef, {
            studentId: item.studentId,
            name: String(item.name || '').trim(),
            course: item.course || '',
            section: item.section || '',
            role: item.role || 'Attendee / Non-Member',
            status: 'checked_in',
            source: item.source || 'qr',
            eventId: item.eventId,
            rawQr: item.rawQr || '',
            scannedBy: item.scannedBy || 'CODXADMIN',
            clientCheckedInAt: item.checkedInAt,
            checkedInAt: serverTimestamp(),
            scannedAt: serverTimestamp()
          });
          await waitForPendingWrites(this.db);
          this._upsertWalEntry({ eventId: item.eventId, docId: item.docId, status: 'checked_in', synced: true });
        } else {
          const prev = existing.data() || {};
          const rawPrevStatus = String(prev.status || '').trim().toLowerCase();
          const prevStatus =
            rawPrevStatus === 'archived'
              ? 'archived'
              : rawPrevStatus === 'checked_out'
                ? 'checked_out'
                : 'checked_in';
          this._upsertWalEntry({
            eventId: item.eventId,
            docId: item.docId,
            status: prevStatus,
            checkedOutAt: normalizeTimestamp(prev.checkedOutAt) || prev.checkedOutAtIso || '',
            archivedAt: normalizeTimestamp(prev.archivedAt) || prev.archivedAtIso || '',
            archivedFromStatus: prev.archivedFromStatus || '',
            synced: true
          });
        }
        syncedCount += 1;
      } catch { }
    }
    return syncedCount;
  }

  subscribeEventCheckIns(eventId, callback, onError, onMeta) {
    if (!eventId) {
      callback([]);
      return () => { };
    }
    const safeEventId = String(eventId).trim().replace(/[^A-Za-z0-9_-]/g, '-');
    if (!safeEventId) {
      callback([]);
      return () => { };
    }

    let disposed = false;
    let firestoreUnsub = null;
    let retriedOnce = false;

    const detach = () => {
      if (typeof firestoreUnsub === 'function') firestoreUnsub();
      firestoreUnsub = null;
    };

    const attach = async () => {
      try {
        await this.ensureVerifiedAdminToken();
      } catch {
        if (!disposed) callback([]);
        return;
      }
      if (disposed || this._isSigningOut) return;

      const colPath = `events/${safeEventId}/checkins`;
      try {
        const colRef = collection(this.db, 'events', safeEventId, 'checkins');
        firestoreUnsub = onSnapshot(
          colRef,
          { includeMetadataChanges: true },
          (snap) => {
            if (disposed) return;
            const items = snap.docs
              .map((d) => {
                const data = d.data() || {};
                const ts =
                  normalizeTimestamp(data.checkedInAt) ||
                  normalizeTimestamp(data.scannedAt) ||
                  data.clientCheckedInAt ||
                  data.clientScannedAt ||
                  '';
                const rawStatus = String(data.status || '').trim().toLowerCase();
                const normalizedStatus =
                  rawStatus === 'archived'
                    ? 'archived'
                    : rawStatus === 'checked_out'
                      ? 'checked_out'
                      : 'checked_in';
                return {
                  ...data,
                  id: d.id,
                  status: normalizedStatus,
                  checkedInAt: ts,
                  scannedAt: ts,
                  checkedOutAt: normalizeTimestamp(data.checkedOutAt) || data.checkedOutAtIso || '',
                  archivedAt: normalizeTimestamp(data.archivedAt) || data.archivedAtIso || '',
                  archivedFromStatus: data.archivedFromStatus === 'checked_out' ? 'checked_out' : (data.archivedFromStatus ? 'checked_in' : ''),
                  hasPendingWrites: d.metadata.hasPendingWrites
                };
              })
              .sort((a, b) => String(b.checkedInAt || '').localeCompare(String(a.checkedInAt || '')));

            if (onMeta) {
              onMeta({
                fromCache: snap.metadata.fromCache,
                hasPendingWrites: snap.metadata.hasPendingWrites,
                pendingCount: items.filter((row) => row.hasPendingWrites).length,
                syncedAt: !snap.metadata.fromCache ? Date.now() : null
              });
            }
            callback(items);
          },
          async (err) => {
            if (disposed || this._isSigningOut) return;
            console.warn('Attendance listener error:', err);
            const isPerm = err && (err.code === 'permission-denied' || err.code === 'unauthenticated');
            if (isPerm && !retriedOnce) {
              retriedOnce = true;
              const probe = await this.probeRecoverPermissionDenied({
                path: colPath,
                operation: 'onSnapshot (collection)',
                error: err
              });
              if (disposed || this._isSigningOut) return;
              if (probe.recovered) {
                detach();
                attach();
                return;
              }
              if (onError) onError(err, probe.diagnostics);
              return;
            }
            const diag = await this.buildSafeAuthDiagnostics({
              path: colPath,
              operation: 'onSnapshot (collection)',
              error: err
            });
            if (disposed || this._isSigningOut) return;
            if (onError) onError(err, diag);
          }
        );
      } catch (e) {
        if (disposed || this._isSigningOut) return;
        const diag = await this.buildSafeAuthDiagnostics({
          path: colPath,
          operation: 'onSnapshot attach',
          error: e
        });
        if (onError) onError(e, diag);
      }
    };

    attach();

    return () => {
      disposed = true;
      detach();
    };
  }

  // --- ADMIN AUTH ---
  async refreshAdminToken() {
    await this.ensureVerifiedAdminToken({ forceRefresh: true });
    return this.auth.currentUser.getIdToken();
  }

  async loginAdmin(username, password) {
    const cleanUser = (username || '').trim();
    const isAdminAlias = cleanUser.toUpperCase() === 'CODXADMIN';
    const email = (isAdminAlias ? ADMIN_EMAIL : cleanUser).toLowerCase();

    if (!email.includes('@') || !password) {
      return { success: false, error: 'Invalid admin username or password.' };
    }

    if (email !== ADMIN_EMAIL) {
      return {
        success: false,
        error: `Account "${cleanUser}" is not authorized. Sign in with CODXADMIN (${ADMIN_EMAIL}).`
      };
    }

    if (!this.isFirebaseReady || !this.auth) {
      return { success: false, error: 'Cannot reach the database. Check your connection and try again.' };
    }

    try {
      await this._authReadyPromise;
      const userCredential = await signInWithEmailAndPassword(this.auth, email, password);
      if (!this.isAuthorizedAdminUser(userCredential.user)) {
        try { await signOut(this.auth); } catch { }
        return {
          success: false,
          error: `Signed-in account (${userCredential.user?.email || 'unknown'}) lacks CODX admin permissions.`
        };
      }
      await userCredential.user.getIdToken(true);
      this._lastPermRecoveryAt = 0;
      const adminUser = {
        username: 'CODXADMIN',
        email: userCredential.user.email,
        uid: userCredential.user.uid,
        provider: 'firebase'
      };
      try {
        sessionStorage.setItem(STORAGE_KEYS.ADMIN_SESSION, JSON.stringify(adminUser));
      } catch { }
      return { success: true, user: adminUser };
    } catch (err) {
      if (err && err.code === 'auth/network-request-failed') {
        return { success: false, error: 'Network error. Check your connection and try again.' };
      }
      if (err && err.code === 'auth/too-many-requests') {
        return { success: false, error: 'Too many attempts. Please wait a few minutes and try again.' };
      }
      return { success: false, error: 'Invalid admin username or password.' };
    }
  }

  async logoutAdmin() {
    this._isSigningOut = true;
    try {
      sessionStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION);
    } catch { }
    try {
      if (this.isFirebaseReady && this.auth) {
        await signOut(this.auth);
      }
    } catch {
    } finally {
      this._isSigningOut = false;
    }
  }

  getAdminSession() {
    const user = this.auth?.currentUser;
    if (!this.isAuthorizedAdminUser(user)) return null;
    return {
      username: 'CODXADMIN',
      email: user.email,
      uid: user.uid,
      provider: 'firebase'
    };
  }

  subscribeAdminAuth(callback, onMismatch) {
    if (!this.isFirebaseReady || !this.auth) {
      callback(null);
      return () => { };
    }
    let disposed = false;
    let authUnsub = null;

    this._authReadyPromise.then(() => {
      if (disposed) return;
      authUnsub = onAuthStateChanged(this.auth, async (user) => {
        if (disposed) return;
        if (!user) {
          try {
            sessionStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION);
          } catch { }
          if (onMismatch) onMismatch('');
          callback(null);
          return;
        }
        if (!this.isAuthorizedAdminUser(user)) {
          try {
            sessionStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION);
          } catch { }
          if (onMismatch) onMismatch(user.email || 'Unknown Firebase account');
          callback(null);
          return;
        }
        try {
          await user.getIdToken();
        } catch { }
        if (disposed) return;
        const adminUser = {
          username: 'CODXADMIN',
          email: user.email,
          uid: user.uid,
          provider: 'firebase'
        };
        try {
          sessionStorage.setItem(STORAGE_KEYS.ADMIN_SESSION, JSON.stringify(adminUser));
        } catch { }
        if (onMismatch) onMismatch('');
        callback(adminUser);
      });
    });

    return () => {
      disposed = true;
      if (typeof authUnsub === 'function') authUnsub();
    };
  }

  getFirebaseConfig() {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CONFIG);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          parsed &&
          parsed.projectId === DEFAULT_FIREBASE_CONFIG.projectId &&
          parsed.authDomain === DEFAULT_FIREBASE_CONFIG.authDomain &&
          parsed.apiKey === DEFAULT_FIREBASE_CONFIG.apiKey
        ) {
          return parsed;
        }
        localStorage.removeItem(STORAGE_KEYS.CONFIG);
      }
    } catch { }
    return DEFAULT_FIREBASE_CONFIG;
  }

  saveFirebaseConfig(config) {
    try {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(config));
      this.init();
    } catch { }
  }

  // Unified server-first sync for Sync Now / Retry Sync buttons in /admin.
  // Always hits Cloud Firestore server directly (never masks stale cache as live).
  async forceSyncFromServer({ selectedEventId = '', forceTokenRefresh = false } = {}) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const err = new Error('Offline: device has no internet connection. Queued check-ins remain saved locally.');
      err.code = 'offline';
      err.diagnostics = await this.buildSafeAuthDiagnostics({
        path: 'network',
        operation: 'forceSyncFromServer',
        error: err
      });
      throw err;
    }

    try {
      await this.ensureVerifiedAdminToken({ forceRefresh: forceTokenRefresh });
    } catch (authErr) {
      const err = new Error('Auth expired or unauthorized - click Re-Login to sign in as CODXADMIN.');
      err.code = authErr?.code || 'unauthenticated';
      err.diagnostics = await this.buildSafeAuthDiagnostics({
        path: 'auth',
        operation: 'ensureVerifiedAdminToken',
        error: err
      });
      throw err;
    }

    try {
      await withTimeout(enableNetwork(this.db), 3500, 'Enabling network');
    } catch { }

    // Flush any pending writes / local WAL safely with short timeouts so offline or stuck sockets fail fast
    try {
      await withTimeout(waitForPendingWrites(this.db), 4500, 'Flushing pending writes');
    } catch { }
    if (selectedEventId) {
      try {
        await withTimeout(this.flushPendingWal(selectedEventId), 4500, 'Flushing local WAL');
      } catch { }
    }

    const tagError = (err, path, op) => {
      if (err && typeof err === 'object') {
        err._codxPath = path;
        err._codxOp = op;
      }
      return err;
    };

    const runReads = async () => {
      let liveBanner = this.getLocalActiveEvent();
      let bannerSnapExists = false;
      let evSnap;
      try {
        evSnap = await withTimeout(
          getDocFromServer(doc(this.db, 'site_config', 'active_event')),
          NETWORK_TIMEOUT_MS,
          'Syncing active banner'
        );
      } catch (e) {
        throw tagError(e, 'site_config/active_event', 'getDocFromServer');
      }
      if (evSnap.exists()) {
        bannerSnapExists = true;
        const d = evSnap.data() || {};
        liveBanner = {
          ...DEFAULT_ACTIVE_EVENT,
          ...d,
          updatedAt: normalizeTimestamp(d.updatedAt)
        };
        this._writeVersionedCache(STORAGE_KEYS.ACTIVE_EVENT, { activeEvent: liveBanner });
        this.listeners.activeEvent.forEach((cb) => cb(liveBanner));
      }

      let eventsSnap;
      try {
        eventsSnap = await withTimeout(
          getDocsFromServer(collection(this.db, 'events')),
          NETWORK_TIMEOUT_MS,
          'Syncing events list'
        );
      } catch (e) {
        throw tagError(e, 'events', 'getDocsFromServer (list)');
      }
      const events = eventsSnap.docs.map((d) => {
        const data = d.data() || {};
        return {
          ...data,
          id: d.id,
          status: data.status === 'archived' ? 'archived' : 'active',
          createdAt: normalizeTimestamp(data.createdAt),
          updatedAt: normalizeTimestamp(data.updatedAt)
        };
      });

      const candidateSlug = bannerSnapExists ? liveBanner.id : '';
      if (candidateSlug && !events.some((ev) => ev.id === candidateSlug)) {
        const migrated = {
          id: candidateSlug,
          title: liveBanner.title || 'CODX Campus Event',
          dateLabel: liveBanner.dateLabel || '',
          venue: liveBanner.venue || '',
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        try {
          await setDoc(
            doc(this.db, 'events', candidateSlug),
            { ...migrated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
            { merge: true }
          );
        } catch { }
        events.unshift(migrated);
      }

      events.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
      this._writeVersionedCache(STORAGE_KEYS.EVENTS_LIST, { items: events });

      const checkinOptions = await this.fetchCheckInOptions();

      let resolvedEventId = '';
      if (selectedEventId && events.some((ev) => ev.id === selectedEventId)) {
        resolvedEventId = selectedEventId;
      } else if (liveBanner?.active && events.some((ev) => ev.id === liveBanner.id)) {
        resolvedEventId = liveBanner.id;
      } else {
        const firstActive = events.find((ev) => ev.status !== 'archived');
        resolvedEventId = (firstActive || events[0])?.id || '';
      }

      let checkIns = [];
      if (resolvedEventId) {
        try {
          const checkInsRes = await this.fetchEventCheckInsFromServer(resolvedEventId);
          checkIns = checkInsRes.items || [];
        } catch (e) {
          throw tagError(e, `events/${resolvedEventId}/checkins`, 'getDocsFromServer (list)');
        }
      }

      return {
        syncedAt: Date.now(),
        events,
        activeEvent: liveBanner,
        checkinOptions,
        resolvedEventId,
        checkIns
      };
    };

    try {
      return await runReads();
    } catch (err) {
      const code = err?.code || '';
      if (!forceTokenRefresh && (code === 'permission-denied' || code === 'unauthenticated')) {
        const probe = await this.probeRecoverPermissionDenied({
          path: err._codxPath || 'events / checkins',
          operation: err._codxOp || 'forceSyncFromServer',
          error: err
        });
        if (probe.recovered) {
          try {
            return await runReads();
          } catch (retryErr) {
            retryErr.diagnostics = await this.buildSafeAuthDiagnostics({
              path: retryErr._codxPath || 'events / checkins',
              operation: retryErr._codxOp || 'forceSyncFromServer (retry)',
              error: retryErr
            });
            throw retryErr;
          }
        }
        err.diagnostics = probe.diagnostics;
        throw err;
      }
      err.diagnostics = await this.buildSafeAuthDiagnostics({
        path: err._codxPath || 'events / checkins',
        operation: err._codxOp || 'forceSyncFromServer',
        error: err
      });
      throw err;
    }
  }

  // Strictly manual /admin action: dynamically imports factory seeds so public bundles stay seed-free.
  // Never touches events, checkins, applications, or site_config.
  async resetFactoryData({ mode = 'missing_only' } = {}) {
    await this._authReadyPromise;
    if (!this.isFirebaseReady || !this.db || !this.isAuthorizedAdmin()) {
      throw new Error('Admin authentication required to seed factory data.');
    }
    const {
      INITIAL_ARTICLES,
      INITIAL_TEAM,
      INITIAL_FRAMES,
      INITIAL_TRACKS
    } = await import('../utils/seedData.js');

    let addedCount = 0;
    const isOverwrite = mode === 'overwrite_public';

    const seedPublicCollection = async (colName, defaults, storageKey, listenerKey) => {
      const snap = await withTimeout(
        getDocsFromServer(collection(this.db, colName)),
        NETWORK_TIMEOUT_MS,
        `Reading ${colName}`
      );
      const existingIds = new Set(snap.docs.map((d) => d.id));

      if (isOverwrite) {
        await Promise.all(snap.docs.map((d) => deleteDoc(doc(this.db, colName, d.id))));
        await Promise.all(
          defaults.map((item, idx) =>
            setDoc(doc(this.db, colName, String(item.id)), { ...item, _order: idx }, { merge: true })
          )
        );
        addedCount += defaults.length;
      } else {
        const missing = defaults.filter((item) => !existingIds.has(String(item.id)));
        await Promise.all(
          missing.map((item) => {
            const idx = defaults.findIndex((d) => String(d.id) === String(item.id));
            return setDoc(doc(this.db, colName, String(item.id)), { ...item, _order: idx }, { merge: true });
          })
        );
        addedCount += missing.length;
      }

      const freshSnap = await withTimeout(
        getDocsFromServer(collection(this.db, colName)),
        NETWORK_TIMEOUT_MS,
        `Refreshing ${colName}`
      );
      const items = this._sortDocs(
        freshSnap.docs.map((d) =>
          normalizeDocMediaUrls({
            ...d.data(),
            id: d.id,
            createdAt: normalizeTimestamp(d.data()?.createdAt)
          })
        )
      );
      return { storageKey, listenerKey, items };
    };

    const results = await Promise.all([
      seedPublicCollection('codx_articles', INITIAL_ARTICLES, STORAGE_KEYS.ARTICLES, 'articles'),
      seedPublicCollection('codx_officers', INITIAL_TEAM, STORAGE_KEYS.TEAM, 'team'),
      seedPublicCollection('frames', INITIAL_FRAMES, STORAGE_KEYS.FRAMES, 'frames'),
      seedPublicCollection('codx_committees', INITIAL_TRACKS, STORAGE_KEYS.TRACKS, 'tracks')
    ]);

    const nowVer = Date.now();
    await this._bumpManifest({
      framesVersion: nowVer,
      articlesVersion: nowVer,
      officersVersion: nowVer,
      committeesVersion: nowVer
    });

    for (const r of results) {
      this._safeSetLocalAdminList(r.storageKey, r.items, nowVer);
      this.listeners[r.listenerKey].forEach((cb) => cb(r.items));
    }

    return {
      mode: isOverwrite ? 'overwrite_public' : 'missing_only',
      addedCount,
      totalCollections: 4
    };
  }
}

export const firebaseData = new FirebaseDataService();
