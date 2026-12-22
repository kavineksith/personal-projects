// vite.config.mjs — localhost dev server + build for Ixmiqora Palette.
//
// Ixmiqora Palette is a no-build-step PWA: the app runs directly from source
// (vendor/ libs + js/ modules + css/). Vite is used ONLY as the dev server
// and to produce a deployable app image (dist/) — the source code itself is
// never transformed or restructured. See HOSTING.md.
//
//   npm run dev      → http://localhost:3000  (HMR dev server)
//   npm run build    → dist/                  (deployable static app image)
//   npm run preview  → serve dist/ on :3000
//
// The deployable image lives in public/ (refreshed from the runtime files by
// scripts/sync-public.mjs, which `npm run build` runs first). The runtime
// integrity baseline (js/integrity.js) hashes the exact source files —
// index.html, js/*, sw.js, css/, vendor/*, manifest.json — so any bundling or
// minification of them would make dist/ refuse to boot (sha256 mismatch).
// The build therefore emits NO rollup output and copies public/ through
// verbatim: dist/ is a byte-faithful copy of the running app.
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  root: ".",
  // Keep the air-gapped vendor layer as static assets (never pre-bundled) — but only for the
  // BUILD: in dev, vite serves public/ files in place of the live source tree (before
  // transforms), which would shadow js/*, break HMR and serve stale copies after edits.
  // `npm run dev` therefore serves the real source with publicDir disabled.
  publicDir: command === "build" ? "public" : false,
  server: {
    port: 3000,
    host: true,
    open: true,
    headers: {
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'",
    },
  },
  build: {
    outDir: "dist",
    // the app is already a finished static bundle; just copy it through
    copyPublicDir: true,
    rollupOptions: {
      input: "index.html",
      plugins: [
        {
          // The dist/ image must be byte-faithful to the source (the integrity baseline hashes
          // the source files). Vite's transformed index.html + bundled module are dropped so
          // declared publicDir: "public" with no public/ directory, so `npm run build` shipped a
          // dist/ missing js/, vendor/ and sw.js — the integrity check 404'd on every file and
          // the app refused to boot.)
          name: "faithful-copy-only",
          generateBundle(_options, bundle) {
            for (const name of Object.keys(bundle)) delete bundle[name];
          },
        },
      ],
    },
  },
  optimizeDeps: {
    // vendored as classic <script> globals — never let Vite pre-bundle them
    exclude: [],
  },
}));
