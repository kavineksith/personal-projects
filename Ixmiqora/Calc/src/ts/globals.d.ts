// src/ts/globals.d.ts
// Ambient declarations for the vendored script-tag globals. This file has
// NO imports so the declarations are truly global (an importing module would
// scope them to itself).

// vendor/sql.js/sql-wasm.js exposes initSqlJs on the global scope.
declare const initSqlJs: (config?: {
  locateFile?: (file: string) => string;
}) => Promise<
  | (new (data?: ArrayLike<number> | ArrayBuffer | null) => {
      exec(sql: string, params?: unknown[]): { columns: string[]; values: unknown[][] }[];
      run(sql: string, params?: unknown[]): void;
      export(): Uint8Array;
      close(): void;
    })
  | { Database: new (data?: ArrayLike<number> | ArrayBuffer | null) => {
      exec(sql: string, params?: unknown[]): { columns: string[]; values: unknown[][] }[];
      run(sql: string, params?: unknown[]): void;
      export(): Uint8Array;
      close(): void;
    } }
>;

// vendor/anime-js/anime.min.js (v3 UMD build) exposes anime on the global.
// Only the slice of the API Ixmiqora uses is typed here.
declare interface AnimeParams {
  targets?: unknown;
  duration?: number;
  delay?: number;
  endDelay?: number;
  easing?: string;
  round?: number;
  direction?: "normal" | "reverse" | "alternate";
  loop?: boolean | number;
  autoplay?: boolean;
  update?: (a: unknown) => void;
  begin?: (a: unknown) => void;
  complete?: (a: unknown) => void;
  [key: string]: unknown;
}

declare interface AnimeInstance {
  paused: boolean;
  finished: Promise<AnimeInstance> | undefined;
  play(): AnimeInstance;
  pause(): AnimeInstance;
  restart(): AnimeInstance;
  reverse(): AnimeInstance;
  seek(time: number): AnimeInstance;
}

declare const anime: ((params: AnimeParams) => AnimeInstance) & {
  remove(targets: unknown): void;
  running: AnimeInstance[];
};

interface Window {
  initSqlJs: typeof initSqlJs;
  anime: typeof anime;
}
