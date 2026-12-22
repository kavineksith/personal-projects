#!/usr/bin/env node
/**
 * sync-public.mjs — refresh public/ (the vite build's publicDir) from the live runtime files.
 *
 * Ixmiqora Palette is a no-build-step PWA: js/, css/, vendor/, icons/, index.html, manifest.json
 * and sw.js ARE the running application, and the runtime integrity baseline (js/integrity.js)
 * hashes exactly those files. The deployable `dist/` produced by `npm run build` must therefore
 * be a byte-faithful copy of them — never transformed, bundled or minified output (any byte
 * difference would make the app refuse to boot with "sha256 mismatch").
 *
 * `public/` is the staging image vite copies into dist/ verbatim (publicDir, see vite.config.mjs).
 * This script (run automatically as the first step of `npm run build`) refreshes it from the
 * source files so the two can never drift. NOTE: vite.config.mjs only enables publicDir for the
 * BUILD command — in dev (`npm run dev`) vite serves public/ files in place of the live source
 * tree (before transforms), which would shadow js/*, break HMR and serve stale copies.
 *
 * Run:  node scripts/sync-public.mjs     (also runs automatically in `npm run build`)
 * Dependency-free: uses only node:fs / node:path.
 */
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');

// The complete runtime image — exactly the files a deployment serves. Keep in sync with the
// FILES manifest in js/integrity.js (which verifies these files' hashes at boot).
const FILES = ['index.html', 'manifest.json', 'sw.js'];
const DIRS = ['js', 'css', 'vendor', 'icons'];

mkdirSync(PUB, { recursive: true });
for (const f of FILES) {
  rmSync(join(PUB, f), { force: true });
  cpSync(join(ROOT, f), join(PUB, f));
}
for (const d of DIRS) {
  rmSync(join(PUB, d), { recursive: true, force: true });
  cpSync(join(ROOT, d), join(PUB, d), { recursive: true });
}
console.log(`sync-public: public/ image refreshed (${FILES.join(', ')} + ${DIRS.join('/, ')}/)`);
