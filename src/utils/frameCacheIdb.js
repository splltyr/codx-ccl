// IndexedDB cache for PFP frame payloads so large overlays stay outside the 5 MB localStorage cap.
// Gracefully falls back to in-memory storage if IndexedDB is blocked (e.g., iOS Private Mode).

const IDB_NAME = 'codx_public_cache_db';
const IDB_VERSION = 1;
const STORE_NAME = 'collections';
const FRAMES_KEY = 'frames_v3';

let memFallbackEntry = null;

function openCacheDb() {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    } catch (err) {
      reject(err);
    }
  });
}

export async function readFramesFromIdb(expectedSchemaVersion) {
  if (memFallbackEntry && memFallbackEntry.schemaVersion === expectedSchemaVersion) {
    return memFallbackEntry;
  }

  let db = null;
  try {
    db = await openCacheDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(FRAMES_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
    });

    if (
      record &&
      record.schemaVersion === expectedSchemaVersion &&
      Array.isArray(record.items)
    ) {
      memFallbackEntry = record;
      return record;
    }
    return null;
  } catch {
    return memFallbackEntry && memFallbackEntry.schemaVersion === expectedSchemaVersion
      ? memFallbackEntry
      : null;
  } finally {
    if (db) {
      try { db.close(); } catch { }
    }
  }
}

export async function writeFramesToIdb(expectedSchemaVersion, payload) {
  const entry = {
    schemaVersion: expectedSchemaVersion,
    syncedAt: Date.now(),
    ...payload
  };
  memFallbackEntry = entry;

  let db = null;
  try {
    db = await openCacheDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(entry, FRAMES_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
    });
  } catch {
    // Graceful fallback to in-memory cache (already stored in memFallbackEntry)
  } finally {
    if (db) {
      try { db.close(); } catch { }
    }
  }

  return entry;
}

export async function clearFramesIdb() {
  memFallbackEntry = null;
  let db = null;
  try {
    db = await openCacheDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(FRAMES_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB clear failure
  } finally {
    if (db) {
      try { db.close(); } catch { }
    }
  }
}
