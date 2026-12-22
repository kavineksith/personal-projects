// src/ts/core/db.ts
// The v2.0 database layer: sql.js (SQLite compiled to WebAssembly) running
// ENTIRELY in the browser, persisting to IndexedDB.
//
// v1.x architecture:  Prisma ORM + SQLite on a Node.js server, accessed via
//                      REST routes under /api/*.
// v2.0 architecture:  the same 5 tables, same constraints, same behavior —
//                      but the database IS the client. There is no server.
//
// Parity guarantees with the v1.x schema (prisma/schema.prisma):
//   calculation_history  — expression, result, mode, angleUnit, error,
//                          starred, createdAt  (+ indexes on createdAt, mode,
//                          starred)
//   user_preferences     — key/value JSON (unique key)
//   themes               — name (unique), description, configuration JSON,
//                          isDefault, isBuiltIn, category (+ indexes)
//   uploaded_images      — metadata + base64 payload (v1.x stored files on
//                          disk outside public/; a browser keeps them in the
//                          same SQLite database, still never in public space)
//   recovery_snapshots   — snapshot JSON, version, source
//
// Persistence model:
//   sql.js holds the database in memory; after every write we schedule a
//   debounced export of the full database (db.export() → Uint8Array) into
//   IndexedDB — large enough for the 200-image/50MB quota, unlike
//   localStorage. If IndexedDB is unavailable (private mode), we degrade to a
//   localStorage copy when the payload fits, else run memory-only for the
//   session. Corruption of the stored copy falls back to a fresh schema and
//   an error toast — never a blank page.

import type { SqlDatabase, SqlJsStatic, InitSqlJs } from "./sqljs-types";

export const DB_SCHEMA_VERSION = 2;

/** Storage backend abstraction so the layer is unit-testable in Node
 * (in-memory) and browser (IndexedDB) alike. */
export interface DbStorage {
  load(): Promise<Uint8Array | null>;
  save(bytes: Uint8Array): Promise<void>;
  clear(): Promise<void>;
}

export class InMemoryStorage implements DbStorage {
  private bytes: Uint8Array | null = null;
  async load(): Promise<Uint8Array | null> {
    return this.bytes;
  }
  async save(bytes: Uint8Array): Promise<void> {
    this.bytes = new Uint8Array(bytes); // defensive copy
  }
  async clear(): Promise<void> {
    this.bytes = null;
  }
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_info (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calculation_history (
  id         TEXT PRIMARY KEY,
  expression TEXT NOT NULL,
  result     TEXT NOT NULL,
  mode       TEXT NOT NULL,
  angle_unit TEXT,
  error      TEXT,
  starred    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_created ON calculation_history (created_at);
CREATE INDEX IF NOT EXISTS idx_history_mode ON calculation_history (mode);
CREATE INDEX IF NOT EXISTS idx_history_starred ON calculation_history (starred);

CREATE TABLE IF NOT EXISTS user_preferences (
  id         TEXT PRIMARY KEY,
  key        TEXT NOT NULL UNIQUE,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS themes (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL UNIQUE,
  description   TEXT,
  configuration TEXT NOT NULL,
  is_default    INTEGER NOT NULL DEFAULT 0,
  is_built_in   INTEGER NOT NULL DEFAULT 0,
  category      TEXT NOT NULL DEFAULT 'personal',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_themes_category ON themes (category);
CREATE INDEX IF NOT EXISTS idx_themes_default ON themes (is_default);

CREATE TABLE IF NOT EXISTS uploaded_images (
  id            TEXT PRIMARY KEY,
  filename      TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  file_size     INTEGER NOT NULL,
  width         INTEGER,
  height        INTEGER,
  payload_b64   TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_images_created ON uploaded_images (created_at);

CREATE TABLE IF NOT EXISTS recovery_snapshots (
  id         TEXT PRIMARY KEY,
  snapshot   TEXT NOT NULL,
  version    INTEGER NOT NULL,
  source     TEXT NOT NULL DEFAULT 'auto',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recovery_created ON recovery_snapshots (created_at);
CREATE INDEX IF NOT EXISTS idx_recovery_version ON recovery_snapshots (version);
`;

export type DbEvents = {
  /** Emitted once per successful (re)connect + schema ensure. */
  onReady?: (info: { fresh: boolean }) => void;
  /** Emitted when a corrupted store was discarded. */
  onCorruptStore?: () => void;
};

export class IxmiqoraDb {
  private db!: SqlDatabase;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private persistDepth = 0;
  private savePromise: Promise<void> = Promise.resolve();
  readonly storage: DbStorage;
  private events: DbEvents;

  constructor(storage: DbStorage, events: DbEvents = {}) {
    this.storage = storage;
    this.events = events;
  }

  /** Boot the database: init sql.js, load persisted bytes, ensure schema.
   *  Accepts both sql.js loader shapes (direct constructor — 1.10 and
   *  earlier — and the {Database} object of 1.11+). */
  async init(SQL: SqlJsStatic | { Database: SqlJsStatic }): Promise<void> {
    const Ctor = (typeof SQL === "function" ? SQL : SQL.Database) as SqlJsStatic;
    let fresh = true;
    let db: SqlDatabase | null = null;
    const stored = await this.storage.load().catch(() => null);
    if (stored && stored.byteLength > 0) {
      try {
        db = new Ctor(stored);
        // A valid SQLite file has the magic header "SQLite format 3\0".
        const header = String.fromCharCode(...Array.from(stored.slice(0, 15)));
        if (!header.startsWith("SQLite format 3")) db = null;
      } catch {
        db = null;
      }
      if (db) fresh = false;
      else this.events.onCorruptStore?.();
    }
    if (!db) db = new Ctor();
    this.db = db;
    this.db.run(SCHEMA_SQL);
    this.db.run("INSERT OR IGNORE INTO schema_info (key, value) VALUES ('version', ?)", [
      String(DB_SCHEMA_VERSION),
    ]);
    this.events.onReady?.({ fresh });
  }

  // -- low-level helpers (parameterized ONLY — never interpolate values) ----

  /** exec returning rows as objects; [] for empty results. */
  all(sql: string, params: unknown[] = []): Record<string, unknown>[] {
    const result = this.db.exec(sql, params);
    if (result.length === 0) return [];
    const { columns, values } = result[0]!;
    return values.map((row) => {
      const obj: Record<string, unknown> = {};
      columns.forEach((c, i) => (obj[c] = row[i]));
      return obj;
    });
  }

  /** exec expecting a single row (or none). */
  get(sql: string, params: unknown[] = []): Record<string, unknown> | null {
    return this.all(sql, params)[0] ?? null;
  }

  /** run (no result). */
  run(sql: string, params: unknown[] = []): void {
    this.db.run(sql, params);
  }

  /** Group several writes into one persisted export. */
  transaction<T>(fn: () => T): T {
    this.persistDepth++;
    try {
      return fn();
    } finally {
      this.persistDepth--;
      this.schedulePersist();
    }
  }

  // -- persistence -----------------------------------------------------------

  /** Debounced export to the storage backend (400ms — the same cadence the
   * v1.x recovery snapshot used for localStorage writes). */
  schedulePersist(): void {
    if (this.persistDepth > 0) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.savePromise = this.savePromise
        .then(async () => {
          const bytes = this.db.export();
          await this.storage.save(bytes);
        })
        .catch(() => {
          /* storage unavailable — the session continues in memory */
        });
    }, 400);
  }

  /** Force an immediate flush (used on pagehide / beforeunload). */
  async flush(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      await this.storage.save(this.db.export());
    } catch {
      /* ignore — memory session */
    }
  }

  nowIso(): string {
    return new Date().toISOString();
  }

  newId(): string {
    // crypto.randomUUID is available in every browser we support and in
    // Node 16.7+ (tests); fallback for exotic contexts.
    const c = globalThis.crypto as Crypto | undefined;
    if (c && typeof c.randomUUID === "function") return c.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  /** Escape LIKE wildcards in a search term (Prisma's contains → LIKE). */
  likeEscape(term: string): string {
    return term.replace(/[\\%_]/g, (ch) => "\\" + ch);
  }
}

// The global sql.js loader is injected by the browser shell (vendor script
// tag) or by tests (Node). This keeps db.ts environment-agnostic.
export type { InitSqlJs, SqlJsStatic, SqlDatabase };
