// src/ts/core/persist-browser.ts
// Browser storage backend for the sql.js database: IndexedDB primary,
// localStorage fallback, in-memory last resort.
//
// Why IndexedDB: the uploaded-images quota (200 images / 50 MB) exceeds the
// ~5-10MB localStorage budget in every browser. IndexedDB stores the exported
// SQLite bytes as a single record — no schema, no migrations, one write per
// debounced flush.

import type { DbStorage } from "./db";

const DB_NAME = "ixmiqora";
const STORE_NAME = "db";
const RECORD_KEY = "ixmiqora.sqlite";
/** localStorage fallback key (base64). Only used when IndexedDB is missing. */
const LS_KEY = "calc.sqlite.b64";
/** Never push more than ~4MB through localStorage (5MB budget minus JSON). */
const LS_MAX_BYTES = 4 * 1024 * 1024;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(STORE_NAME)) d.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
}

// -- one-time pre-rebrand database adoption ---------------------------------
//
// v2.0 stored its SQLite file in an IndexedDB database named after the
// product's previous identity. Rather than hard-coding that retired name in
// this file, adoption enumerates the origin's databases and imports the
// first one that (a) is not the current database, (b) contains this app's
// single "db" object store and (c) holds a record that is a SQLite file
// database is deleted ONLY after its bytes were successfully written to the
// current one — if anything fails midway the legacy record stays untouched
// and adoption is retried on the next boot.

function looksLikeSqlite(v: unknown): v is Uint8Array | ArrayBuffer {
  const bytes = v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : null;
  if (!bytes || bytes.byteLength < 16) return false;
  return String.fromCharCode(...Array.from(bytes.subarray(0, 15))).startsWith("SQLite format 3");
}

const LEGACY_SCHEMA_MARKERS = ["calculation_history", "user_preferences"] as const;

function containsAscii(bytes: Uint8Array, needle: string): boolean {
  // sqlite_master lives in page 1 (≤64 KiB even with huge page sizes) —
  // scanning that prefix is enough for our 5-table schema.
  const limit = Math.min(bytes.byteLength, 65536);
  const m = needle.length;
  outer: for (let i = 0; i + m <= limit; i++) {
    for (let j = 0; j < m; j++) {
      if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

/** The bytes are an Ixmiqora-family SQLite database (magic header + our schema). */
function looksLikeOurSqlite(bytes: Uint8Array): boolean {
  if (!looksLikeSqlite(bytes)) return false;
  return LEGACY_SCHEMA_MARKERS.every((marker) => containsAscii(bytes, marker));
}

interface LegacyCandidate {
  name: string;
  bytes: Uint8Array;
}

async function adoptLegacyRecord(): Promise<LegacyCandidate | null> {
  // indexedDB.databases() is not available in very old browsers (and not in
  // all private modes) — adoption simply does not run there.
  const api = (indexedDB as IDBFactory & { databases?: () => Promise<{ name?: string }[]> }).databases;
  if (typeof api !== "function") return null;
  let infos: { name?: string }[];
  try {
    infos = await api.call(indexedDB);
  } catch {
    return null;
  }
  for (const info of infos) {
    const name = info.name;
    if (!name || name === DB_NAME) continue;
    try {
      const legacy = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(name);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      try {
        if (!legacy.objectStoreNames.contains(STORE_NAME)) continue;
        const record = await new Promise<Uint8Array | null>((resolve, reject) => {
          const tx = legacy.transaction(STORE_NAME, "readonly");
          const req = tx.objectStore(STORE_NAME).openCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) {
              resolve(null);
              return;
            }
            const v = cursor.value;
            if (v instanceof Uint8Array) resolve(v);
            else if (v instanceof ArrayBuffer) resolve(new Uint8Array(v));
            else resolve(null);
          };
          req.onerror = () => reject(req.error);
        });
        if (record && looksLikeOurSqlite(record)) return { name, bytes: record };
      } finally {
        legacy.close();
      }
    } catch {
      /* not one of ours — try the next candidate */
    }
  }
  return null;
}

async function deleteLegacyDatabase(name: string): Promise<void> {
  try {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  } catch {
    /* best effort — the record was already adopted */
  }
}

function idbGet(idb: IDBDatabase): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
    req.onsuccess = () => {
      const v = req.result;
      if (v instanceof ArrayBuffer) resolve(new Uint8Array(v));
      else if (v instanceof Uint8Array) resolve(v);
      else resolve(null);
    };
    req.onerror = () => reject(req.error);
  });
}

function idbSet(idb: IDBDatabase, bytes: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(bytes.buffer.slice(0) as ArrayBuffer, RECORD_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function idbClear(idb: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function lsGet(): Uint8Array | null {
  try {
    const b64 = localStorage.getItem(LS_KEY);
    if (!b64) return null;
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function lsSet(bytes: Uint8Array): boolean {
  try {
    if (bytes.byteLength > LS_MAX_BYTES) return false;
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
    }
    localStorage.setItem(LS_KEY, btoa(binary));
    return true;
  } catch {
    return false;
  }
}

/**
 * Tiered storage: IndexedDB when available; localStorage for small databases
 * (no uploaded images); memory-only as the final fallback. `onTierChange`
 * lets the app surface persistence problems once, not on every write.
 */
export function createBrowserStorage(
  onTierChange?: (tier: "indexeddb" | "localstorage" | "memory") => void,
): DbStorage {
  let idb: IDBDatabase | null = null;
  let tier: "indexeddb" | "localstorage" | "memory" = "memory";
  let lsAvailable = false;
  try {
    lsAvailable = typeof localStorage !== "undefined";
  } catch {
    lsAvailable = false;
  }

  const announce = (t: typeof tier) => {
    if (t !== tier) {
      tier = t;
      onTierChange?.(t);
    }
  };

  return {
    async load() {
      // 1. IndexedDB
      try {
        idb = await openDb();
        const bytes = await idbGet(idb);
        if (bytes && bytes.byteLength > 0) {
          announce("indexeddb");
          return bytes;
        }
        // 1b. One-time adoption of a pre-rebrand database (nothing under the
        // current name yet) — keeps settings, history, themes and images.
        if (idb) {
          const adopted = await adoptLegacyRecord();
          if (adopted) {
            await idbSet(idb, adopted.bytes);
            await deleteLegacyDatabase(adopted.name);
            announce("indexeddb");
            return adopted.bytes;
          }
        }
      } catch {
        idb = null;
      }
      // 2. localStorage fallback (legacy/small databases)
      if (lsAvailable) {
        const bytes = lsGet();
        if (bytes && bytes.byteLength > 0) {
          announce("localstorage");
          return bytes;
        }
      }
      announce(idb ? "indexeddb" : lsAvailable ? "localstorage" : "memory");
      return null;
    },

    async save(bytes) {
      if (idb) {
        try {
          await idbSet(idb, bytes);
          announce("indexeddb");
          return;
        } catch {
          idb = null; // fall through to localStorage
        }
      }
      if (lsAvailable && lsSet(bytes)) {
        announce("localstorage");
        return;
      }
      announce("memory");
      // Memory tier: nothing we can persist — surface via tier change.
    },

    async clear() {
      if (idb) {
        try {
          await idbClear(idb);
        } catch {
          /* ignore */
        }
      }
      if (lsAvailable) {
        try {
          localStorage.removeItem(LS_KEY);
        } catch {
          /* ignore */
        }
      }
    },
  };
}
