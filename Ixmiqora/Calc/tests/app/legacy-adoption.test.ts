// tests/app/legacy-adoption.test.ts
// Pins the v2.1.0 rebrand data-safety contract: the IndexedDB database was
// renamed for the rebrand, so the first launch after updating MUST discover
// the previous release's database, import it (only if it really is a SQLite
// file) and delete it only after the bytes were written. Users must not lose
// settings, history, themes or uploaded backgrounds to a rename.
//
// Runs against a minimal in-memory IndexedDB mock: persist-browser.ts only
// uses open/databases/deleteDatabase, objectStoreNames, transaction →
// get/put/openCursor — exactly the surface faked below.

import { describe, it, expect, beforeEach } from "vitest";
import { createBrowserStorage } from "../../src/ts/core/persist-browser";
import type { InitSqlJs } from "../../src/ts/core/sqljs-types";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Real SQLite bytes: load the vendored sql-wasm.js exactly like db-layer
// tests do, then export a database through the actual engine.
// ---------------------------------------------------------------------------

const SQLJS_PATH = fileURLToPath(
  new URL("../../vendor/sql.js/sql-wasm.js", import.meta.url),
);
function loadVendoredSqlJs(): InitSqlJs {
  const src = readFileSync(SQLJS_PATH, "utf8");
  const moduleObj = { exports: {} as Record<string, unknown> };
  const fn = new Function("module", "exports", "require", "__dirname", src);
  fn(moduleObj, moduleObj.exports, require, SQLJS_PATH.slice(0, SQLJS_PATH.lastIndexOf("/")));
  const ex = moduleObj.exports as Record<string, unknown>;
  return (ex.default ?? ex) as InitSqlJs;
}

// ---------------------------------------------------------------------------
// Minimal IndexedDB mock (synchronous under the hood; callbacks fire on
// assignment, matching how the production code consumes requests).
// ---------------------------------------------------------------------------

interface FakeStore {
  records: Map<string, unknown>;
}

interface FakeDb {
  name: string;
  stores: Map<string, FakeStore>;
  objectStoreNames: { contains(s: string): boolean };
  createObjectStore(s: string): FakeStore;
  transaction(s: string, mode?: string): unknown;
  close(): void;
}

function fakeRequest(result: unknown) {
  return {
    get result() {
      return result;
    },
    set onsuccess(cb: () => void) {
      cb();
    },
    set onerror(_cb: () => void) {
      /* never fired by the mock */
    },
    set onblocked(_cb: () => void) {
      /* never fired by the mock */
    },
  };
}

function makeDb(name: string, storeNames: string[]): FakeDb {
  const stores = new Map<string, FakeStore>();
  for (const s of storeNames) stores.set(s, { records: new Map() });
  const db: FakeDb = {
    name,
    stores,
    objectStoreNames: { contains: (s) => stores.has(s) },
    createObjectStore(s) {
      const st = { records: new Map<string, unknown>() };
      stores.set(s, st);
      return st;
    },
    transaction(s, _mode) {
      const store = stores.get(s);
      if (!store) throw new Error(`no store ${s}`);
      return {
        objectStore: () => ({
          get: (key: string) => fakeRequest(store.records.get(key) ?? null),
          put: (value: unknown, key: string) => {
            store.records.set(key, value);
            return fakeRequest(undefined);
          },
          clear: () => {
            store.records.clear();
            return fakeRequest(undefined);
          },
          openCursor: () => {
            const first = store.records.entries().next();
            return fakeRequest(first.done ? null : { value: first.value[1] });
          },
        }),
        set oncomplete(cb: () => void) {
          cb();
        },
        set onerror(_cb: () => void) {
          /* never fired by the mock */
        },
        set onabort(_cb: () => void) {
          /* never fired by the mock */
        },
      };
    },
    close() {
      /* no-op */
    },
  };
  return db;
}

const fakeDatabases = new Map<string, FakeDb>();

function installIndexedDbMock() {
  (globalThis as unknown as Record<string, unknown>).indexedDB = {
    databases: async () => [...fakeDatabases.keys()].map((name) => ({ name })),
    open(name: string, _version?: number) {
      let db = fakeDatabases.get(name);
      if (!db) {
        db = makeDb(name, []);
        fakeDatabases.set(name, db);
        // fire onupgradeneeded for a freshly created database
        return {
          get result() {
            return db;
          },
          set onsuccess(cb: () => void) {
            cb();
          },
          set onerror(_cb: () => void) {
            /* not fired */
          },
          set onblocked(_cb: () => void) {
            /* not fired */
          },
          set onupgradeneeded(cb: () => void) {
            cb();
          },
        };
      }
      return fakeRequest(db);
    },
    deleteDatabase(name: string) {
      fakeDatabases.delete(name);
      return fakeRequest(undefined);
    },
  };
}

installIndexedDbMock();

const initSqlJs = loadVendoredSqlJs();

async function sqliteBytes(): Promise<Uint8Array> {
  const SQL = (await initSqlJs()) as unknown as {
    Database: new () => { exec(sql: string): unknown; export(): Uint8Array };
  };
  const db = new SQL.Database();
  // The adoption guard requires OUR 5-table schema inside the bytes (a
  // foreign sql.js app's database must not be adopted + deleted). A tiny
  // subset of the real schema carries the same markers.
  db.exec(
    "CREATE TABLE calculation_history (id TEXT PRIMARY KEY);" +
      "CREATE TABLE user_preferences (key TEXT PRIMARY KEY);" +
      "INSERT INTO calculation_history VALUES ('42');",
  );
  return db.export();
}

describe("legacy database adoption (rebrand data safety)", () => {
  beforeEach(() => {
    fakeDatabases.clear();
  });

  it("adopts a pre-rebrand database when the current one is empty", async () => {
    const bytes = await sqliteBytes();

    // a database named like the previous release, with this app's single store
    const old = makeDb("the-previous-release-database", ["db"]);
    old.stores.get("db")!.records.set("anything.sqlite", bytes.buffer.slice(0));
    fakeDatabases.set(old.name, old);

    const tiers: string[] = [];
    const storage = createBrowserStorage((t) => tiers.push(t));
    const loaded = await storage.load();

    expect(loaded).not.toBeNull();
    expect(loaded!.byteLength).toBe(bytes.byteLength);
    // the legacy database is gone after adoption…
    expect(fakeDatabases.has(old.name)).toBe(false);
    // …and the current-named database now holds exactly that record
    const current = fakeDatabases.get("ixmiqora");
    expect(current).toBeDefined();
    expect(current!.stores.get("db")!.records.size).toBe(1);
    expect(tiers).toContain("indexeddb");
  });

  it("rejects a foreign record that is not one of our SQLite databases", async () => {
    const garbage = new Uint8Array(64).fill(65); // "AAAA…", no magic header
    const foreign = makeDb("some-other-app", ["db"]);
    foreign.stores.get("db")!.records.set("blob", garbage.buffer.slice(0));
    fakeDatabases.set(foreign.name, foreign);

    // same origin (store "db", foreign schema) must also be refused —
    // adoption would otherwise import its bytes and DELETE it.
    const SQL = (await initSqlJs()) as unknown as {
      Database: new () => { exec(sql: string): unknown; export(): Uint8Array };
    };
    const foreignDb = new SQL.Database();
    foreignDb.exec("CREATE TABLE todos (done INTEGER); INSERT INTO todos VALUES (1);");
    const foreignSqlite = makeDb("some-other-sqljs-app", ["db"]);
    foreignSqlite.stores.get("db")!.records.set("state.sqlite", foreignDb.export().buffer.slice(0));
    fakeDatabases.set(foreignSqlite.name, foreignSqlite);

    const storage = createBrowserStorage();
    const loaded = await storage.load();

    // nothing valid found → fresh start, and both foreign DBs are left alone
    expect(loaded).toBeNull();
    expect(fakeDatabases.has(foreign.name)).toBe(true);
    expect(fakeDatabases.has(foreignSqlite.name)).toBe(true);
  });

  it("ignores databases that do not have this app's store", async () => {
    const unrelated = makeDb("unrelated", ["todos", "settings"]);
    unrelated.stores.get("todos")!.records.set("1", { done: true });
    fakeDatabases.set(unrelated.name, unrelated);

    const storage = createBrowserStorage();
    const loaded = await storage.load();

    expect(loaded).toBeNull();
    expect(fakeDatabases.has(unrelated.name)).toBe(true);
  });

  it("keeps the legacy record when the write to the new database fails", async () => {
    const bytes = await sqliteBytes();
    const old = makeDb("the-previous-release-database", ["db"]);
    old.stores.get("db")!.records.set("anything.sqlite", bytes.buffer.slice(0));
    fakeDatabases.set(old.name, old);

    // sabotage the CURRENT database: readonly transactions still work, but
    // every write fails (simulates quota/full failures midway).
    const current = makeDb("ixmiqora", ["db"]);
    const baseTx = current.transaction.bind(current);
    current.transaction = (s: string, mode?: string) => {
      const tx = baseTx(s, mode) as { objectStore: () => Record<string, unknown> };
      if (mode === "readwrite") {
        return {
          objectStore: () => {
            const os = tx.objectStore();
            return {
              ...os,
              put: () => {
                throw new Error("simulated write failure");
              },
            };
          },
        };
      }
      return tx;
    };
    fakeDatabases.set(current.name, current);

    const storage = createBrowserStorage();
    const loaded = await storage.load();

    // adoption failed → no data returned this boot…
    expect(loaded).toBeNull();
    // …but the legacy record is INTACT so the next boot retries adoption
    expect(fakeDatabases.has(old.name)).toBe(true);
    expect(old.stores.get("db")!.records.size).toBe(1);
  });
});
