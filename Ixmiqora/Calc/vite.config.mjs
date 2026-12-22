// vite.config.mjs — localhost dev server for Ixmiqora Calc.
//
// Ixmiqora builds its app bundle with its own esbuild + SASS pipeline
// (`npm run build`). Vite is used here ONLY as the localhost dev server (the
// user asked for server-based serving, not file://). The production app image
// is still produced by `npm run build` (esbuild/sass) into assets/; Vite can
// also emit a dist/ copy via `npm run build:vite`. Source code is untouched.
//
//   npm run dev        → http://localhost:3000  (Vite dev server, serves root)
//   npm run build      → assets/ via esbuild + sass  (existing pipeline)
//   npm run build:vite → dist/ via Vite          (alternative app image)
//   npm run preview    → serve dist/ on :3000
import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  server: {
    port: 3000,
    host: true,
    open: true,
    headers: {
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  },
  build: {
    outDir: "dist",
    copyPublicDir: true,
    rollupOptions: { input: "index.html" },
  },
});
