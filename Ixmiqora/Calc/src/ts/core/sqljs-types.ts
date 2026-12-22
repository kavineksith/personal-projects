// src/ts/core/sqljs-types.ts
// Minimal typing surface for the vendored sql.js build (vendor: no d.ts
// ships with sql-wasm.js). Only the calls Ixmiqora makes are typed.

export interface SqlExecResult {
  columns: string[];
  values: unknown[][];
}

export interface SqlDatabase {
  /** Execute SQL returning rows (SELECT / pragma). */
  exec(sql: string, params?: unknown[]): SqlExecResult[];
  /** Execute SQL returning no rows (INSERT/UPDATE/DELETE/DDL). */
  run(sql: string, params?: unknown[]): void;
  /** Serialize the whole database (used to persist to IndexedDB). */
  export(): Uint8Array;
  close(): void;
}

export interface SqlJsStatic {
  /** Open a database, optionally from persisted bytes. */
  new (data?: ArrayLike<number> | ArrayBuffer | null): SqlDatabase;
}

export interface SqlJsConfig {
  locateFile?: (file: string) => string;
}

export type InitSqlJs = (config?: SqlJsConfig) => Promise<SqlJsStatic>;
