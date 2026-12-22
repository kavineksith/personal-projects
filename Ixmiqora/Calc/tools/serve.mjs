// tools/serve.mjs — the static file server for Ixmiqora v2.3.5.
//
// Serves the PWA shell (and only the shell) from the project root on
// 127.0.0.1:3000 with the security headers the v1.x Next.js proxy applied
// (ported to static hosting — the same headers belong in any production
// web-server config; see INSTALLATION.md):
//   - Content-Security-Policy: default-src 'self' + wasm-unsafe-eval (sql.js
//     WebAssembly) — no unsafe-inline for scripts
//   - X-Content-Type-Options, X-Frame-Options, Referrer-Policy,
//     Permissions-Policy, COOP/CORP
//   - correct MIME types (application/wasm, font/woff2, webmanifest…)
//
//   - binds 127.0.0.1 by default (pass --lan to expose on 0.0.0.0);
//   - only the static allowlist is served (index.html, sw.js,
//     manifest.webmanifest, favicon.ico and the assets/, vendor/, icons/,
//     legal/ trees) — source files, tests, tooling, the lockfile and
//     node_modules are never exposed;
//   - dotfiles/dot-directories are refused;
//   - containment is checked on the fs.realpath of both the requested file
//     and the web root, so a symlink planted inside the root cannot serve a
//     file that lives outside it;
//   - only GET/HEAD are answered; anything else gets 405.
//
// Usage: node tools/serve.mjs [port] [--lan]   (default port 3000)

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const lanFlag = args.includes("--lan");
const portArg = args.find((a) => /^\d+$/.test(a));
const PORT = Number(portArg ?? process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? (lanFlag ? "0.0.0.0" : "127.0.0.1");

/** Real web root (resolve any symlinks once so containment compares like with like). */
const realRoot = await fs.realpath(root);

const ALLOWED_EXACT = new Set([
  "index.html",
  "sw.js",
  "manifest.webmanifest",
  "favicon.ico",
]);
const ALLOWED_PREFIXES = ["assets/", "vendor/", "icons/", "legal/"];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // style-src-attr: the UI sets ~120 dynamic style="..." attributes (theme
  // swatches, advanced-panel grids). v2.1.0 shipped without it, which
  // silently blocked every one of them under the strict CSP (invisible
  // swatches, lost layout tweaks). Attributes only — <style> ELEMENTS stay
  // blocked; stylesheets remain same-origin only. CSSOM writes via
  // el.style.setProperty were never affected.
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "script-src-elem 'self'",
  "style-src-elem 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  // sql.js executes its SQLite engine as WebAssembly:
  "script-src 'self' 'wasm-unsafe-eval'",
]
  .join("; ")
  .replace("script-src 'self';", ""); // dedupe: full directive comes last

const HEADERS = {
  "Content-Security-Policy": CSP,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-cache", // SW handles caching; always revalidate files
};

function isAllowed(relPath) {
  const clean = relPath.replace(/^\/+/, "");
  if (ALLOWED_EXACT.has(clean)) return true;
  return ALLOWED_PREFIXES.some((p) => clean.startsWith(p));
}

/** A path "has an extension" when its last segment contains a dot (asset vs deep link). */
function hasExtension(relPath) {
  const last = relPath.split("/").pop() ?? "";
  return last.includes(".");
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { ...HEADERS, Allow: "GET, HEAD" }).end("Method Not Allowed");
      return;
    }

    const url = new URL(req.url ?? "/", "http://localhost");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/") pathname = "/index.html";

    if (pathname.split("/").some((seg) => seg.startsWith("."))) {
      res.writeHead(404, HEADERS).end("Not Found");
      return;
    }

    const filePath = path.normalize(path.join(root, pathname));

    // path-traversal protection (SEC: never serve outside the project
    // root). The separator matters: startsWith(root) alone would also admit
    // sibling directories whose name begins with the root's basename
    // (e.g. "<root>-evil/…").
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      res.writeHead(403, HEADERS).end("Forbidden");
      return;
    }

    // WITH an extension outside the allowlist (source, tests, tools,
    // package.json, node_modules…) are refused outright; extensionless
    // unknown paths keep the SPA fallback so deep links still work.
    if (!isAllowed(pathname)) {
      if (hasExtension(pathname)) {
        res.writeHead(404, HEADERS).end("Not Found");
        return;
      }
      const body = await fs.readFile(path.join(root, "index.html"));
      res.writeHead(200, { ...HEADERS, "Content-Type": MIME[".html"] });
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }

    // target lives outside it must be refused — the string check above is
    // blind to links, fs.realpath is not.
    let realPath;
    try {
      realPath = await fs.realpath(filePath);
    } catch {
      realPath = null; // missing file — falls through to the SPA fallback
    }
    if (realPath !== null && realPath !== realRoot && !realPath.startsWith(realRoot + path.sep)) {
      res.writeHead(403, HEADERS).end("Forbidden");
      return;
    }

    let body;
    try {
      body = await fs.readFile(filePath);
    } catch {
      // SPA fallback: unknown paths → index.html (no client routes today,
      // but keeps deep links working if any are added later).
      body = await fs.readFile(path.join(root, "index.html"));
      res.writeHead(200, { ...HEADERS, "Content-Type": MIME[".html"] });
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers = { ...HEADERS, "Content-Type": MIME[ext] ?? "application/octet-stream" };
    if (ext === ".wasm" || ext === ".woff2" || ext === ".png" || ext === ".woff") {
      // immutable-ish assets: the service worker version-busts them
      headers["Cache-Control"] = "public, max-age=604800";
    }
    if (req.method === "HEAD") {
      headers["Content-Length"] = String(body.byteLength);
      res.writeHead(200, headers);
      res.end();
      return;
    }
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(500).end("Internal error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    `[serve] Ixmiqora v2.3.5 static server → http://${HOST}:${PORT} ` +
      (HOST === "127.0.0.1" ? "(loopback only; pass --lan to expose on the network)" : ""),
  );
});
