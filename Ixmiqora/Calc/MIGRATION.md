# Migration Guide — Ixmiqora Calc

This guide covers moving from **v1.x** (Next.js + Prisma/SQLite server) to **v2.x** (fully static,
this document is the user-facing summary.

## Why v2.x

v1.x was a Next.js app backed by a Prisma/SQLite server. v2.x is **fully static and offline-first**:
no server, no database process, no network at runtime. The same 5-table schema runs entirely in the
browser via sql.js (SQLite compiled to WebAssembly), persisted to IndexedDB.

## What carried over

- **The math engine** — the v1.x tokenizer → parser → AST → evaluator was ported **verbatim**.
  No `eval()`, no `new Function()`, precedence climbing, right-associative `^`, implicit
  multiplication, Decimal.js arbitrary precision, BigInt-exact integer functions. All 174 v1.x
  tests were ported and still pass.
- **The 5-table SQLite schema** — the same tables (history, settings, themes, misc, …) now live in
  the browser's IndexedDB-backed SQLite instead of a server database.
- **All three calculator modes** — Standard, Scientific, Advanced (number theory, statistics,
  fractions, programmer, unit conversion, date diff, random).

## What changed

| Area | v1.x | v2.x |
| --- | --- | --- |
| Stack | Next.js + Prisma + SQLite server | jQuery + custom SASS + sql.js + TypeScript |
| Database | server-side SQLite | in-browser sql.js (WASM) → IndexedDB |
| Hosting | Node server | any static file server |
| Network | server calls | **none** (fully air-gapped) |

## Migrating your data

v1.x stored data on the server; v2.x stores it in your browser. There is **no automatic migration**
— v2.x starts fresh. If you have v1.x history you want to keep:

1. Export it from v1.x as JSON (if your deployment supported that), and
2. Use v2.x's **Settings → Privacy & Security → Import** once the feature is available, or simply
   re-enter the calculations you need.

## Breaking changes (v1.x → v2.0)

- **No server.** Any v1.x deployment scripts, environment variables, or database connections are
  obsolete. v2.x is a static bundle.
- **No Next.js API routes.** If you had custom server logic, it must move client-side or be dropped.
- **Theme storage** moved from server settings to in-browser settings.

table.
