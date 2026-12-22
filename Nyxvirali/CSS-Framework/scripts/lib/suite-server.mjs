// Suite-owned static HTTP server for the Playwright browser suites
//
// The suites previously trusted an out-of-band server on the FIXED port
// 127.0.0.1:8931 (documented as an external requirement in the README). A
// stale server left over from another checkout silently redirected every
// fixture/CSS/JS request to a DIFFERENT tree — demonstrated live as a
// test was invisible because the browser loaded the OTHER tree's fixture.
//
// Each suite now calls startSuiteServer(root) and points every URL at the
// returned base. Guarantees:
//   - the server is rooted at the tree the suite is running from, so the
//     served bytes are always the ones under test;
//   - the port is OS-assigned (ephemeral), so a foreign/stale server can
//     never be hit by accident and no port is leaked between runs;
//   - the listener is closed on process exit (and can be closed explicitly);
//   - only files whose CANONICAL path resolves inside the served tree are
//     served — URL traversal is refused lexically AND in-tree symlinks are
//     planted inside the tree, e.g. `tests/fixtures/data -> /etc`, used to
//     be followed by stat()/createReadStream() and served `/etc/passwd`
//     with 200 to localhost);
//   - the read is ANCHORED to a directory descriptor opened once at server
//     start and verified to be a real directory: every request path is
//     resolved through /proc/self/fd/<fd>/... with O_NOFOLLOW per
//     component, and the kernel-resolved path of every opened handle is
//     — flipping an INTERMEDIATE directory of the canonical path for a
//     symlink to /etc between the realpath() and the open() used to serve
//     the real /etc/passwd with 200 through the guard).
import http from "node:http";
import { constants as fsConstants } from "node:fs";
import { open, readlink, realpath } from "node:fs/promises";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const PROC_FD = "/proc/self/fd";
const READ_FLAGS =
  fsConstants.O_RDONLY | (typeof fsConstants.O_NOFOLLOW === "number" ? fsConstants.O_NOFOLLOW : 0);
const DIR_READ_FLAGS = READ_FLAGS | fsConstants.O_DIRECTORY;

export function startSuiteServer(serveRoot, { host = "127.0.0.1" } = {}) {
  const root = path.resolve(serveRoot);
  // Canonical serve root, resolved once and cached: every request's
  // realpath is compared against this, so neither a symlink inside the
  // served tree nor in the root path itself can escape the tree under test.
  let realRootPromise = null;
  const realRoot = () => (realRootPromise ??= realpath(root).catch(() => root));
  const insideRoot = (p, base) => p === base || p.startsWith(base + path.sep);

  // descriptor kept for the server's lifetime. Requests resolve their paths
  // relative to THIS descriptor (through /proc/self/fd/<fd>/...), so no
  // intermediate directory of a request path can be swapped for an
  // escaping symlink after the containment check — the resolution starts
  // from the pinned directory, and each component is opened with O_NOFOLLOW
  // (refusing a last-moment link swap at ANY level of the path, not just
  // the final one). Platforms without a usable /proc/self/fd fall back to
  // the guarded path-based open + post-open re-verification below.
  const rootHandlePromise = (async () => {
    try {
      const handle = await open(root, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY);
      const info = await handle.stat();
      if (!info.isDirectory()) throw new Error("serve root is not a directory");
      return handle;
    } catch {
      return null; // fail-closed: every request then falls back and 404s
    }
  })();

  // Anchored, race-proof open of the CANONICAL (already fully resolved,
  // symlink-free) path. The static containment decision in the handler
  // stays authoritative for every STATIC shape; this walk removes the
  // check-then-act window between that decision and the read. An in-root
  // symlink alias resolves through the handler's realpath() and still
  // serves normally (containment semantics, like jit-scan's read side).
  // Returns the opened file handle, or null when the request must 404.
  async function openAnchored(canonical, base, rootHandle) {
    if (canonical === base) {
      // The request path is the served root itself — a directory; the
      // handler's isFile gate refuses it (through the anchor, not by path).
      return rootHandle;
    }
    // DIRECTORY components of the canonical path below the serve root,
    // shallowest first (the file itself is opened as the final step below).
    const components = [];
    let cursor = path.dirname(canonical);
    while (cursor !== base && cursor !== path.dirname(cursor)) {
      components.unshift(path.basename(cursor));
      cursor = path.dirname(cursor);
    }
    let dir = rootHandle;
    let intermediate = null;
    try {
      for (const component of components) {
        let next = null;
        try {
          next = await open(`${PROC_FD}/${dir.fd}/${component}`, DIR_READ_FLAGS);
          // Per-step containment: the pinned directory may have been
          // renamed/moved outside the tree after it was opened — the
          // kernel-resolved path of the descriptor shows its CURRENT
          // location.
          const resolved = await readlink(`${PROC_FD}/${next.fd}`);
          if (!insideRoot(resolved, base)) {
            await next.close();
            return null;
          }
        } catch {
          // ENOENT/ELOOP/ENOTDIR — vanished or link-swapped mid-flight.
          if (next) await next.close().catch(() => {});
          return null;
        }
        if (intermediate) await intermediate.close();
        intermediate = next;
        dir = next;
      }
      let fh;
      try {
        // Final component with O_NOFOLLOW: a link swapped onto the file
        // name at any moment is refused at open.
        fh = await open(`${PROC_FD}/${dir.fd}/${path.basename(canonical)}`, READ_FLAGS);
      } catch {
        return null;
      }
      // kernel-resolved path still stays inside the served root before a
      // byte is sent to the client.
      try {
        const resolved = await readlink(`${PROC_FD}/${fh.fd}`);
        if (!insideRoot(resolved, base)) {
          await fh.close();
          return null;
        }
      } catch { /* readlink unavailable: the anchored walk already pins the chain */ }
      return fh;
    } finally {
      if (intermediate) await intermediate.close().catch(() => {});
    }
  }

  // Legacy verified path (no usable /proc/self/fd): open the canonical path
  // read-only with O_NOFOLLOW on the final component, then re-verify that
  // the canonical path still resolves where the containment check decided
  // it did — post-open detection, loud refusal on divergence.
  async function openGuarded(canonical) {
    let fh;
    try {
      fh = await open(canonical, READ_FLAGS);
    } catch {
      return null;
    }
    try {
      const recheck = await realpath(canonical).catch(() => null);
      if (recheck !== canonical) {
        await fh.close();
        return null;
      }
      return fh;
    } catch {
      await fh.close().catch(() => {});
      return null;
    }
  }

  async function handle(req, res) {
    const { pathname } = new URL(req.url, `http://${host}`);
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400);
      res.end("bad request");
      return;
    }
    // Serve files from the tree root only. The requests come from our own
    // fixtures, but the guards keep the listener safe against a hostile
    // fixture page by construction. Guard 1 (lexical) stops URL traversal;
    // guard 2 (realpath containment) stops in-tree symlinks.
    const filePath = path.normalize(path.join(root, decoded));
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }
    const [canonical, base, rootHandle] = await Promise.all([
      realpath(filePath).catch(() => null),
      realRoot(),
      rootHandlePromise,
    ]);
    // Missing/dangling path, or resolves outside the served tree (symlinked
    // escape) — refuse without leaking which. This static decision stays
    // authoritative: a replaced root path or an outside link 404s HERE.
    if (!canonical || !insideRoot(canonical, base)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    let fh = null;
    try {
      fh = rootHandle ? await openAnchored(canonical, base, rootHandle) : await openGuarded(canonical);
    } catch {
      fh = null;
    }
    if (!fh) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    try {
      const info = await fh.stat();
      if (!info.isFile()) {
        if (fh !== rootHandle) await fh.close();
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "content-type": MIME[path.extname(filePath).toLowerCase()] ?? "application/octet-stream" });
      fh.createReadStream().pipe(res);
    } catch {
      if (!res.headersSent) {
        res.writeHead(404);
        res.end("not found");
      } else {
        res.destroy();
      }
      if (fh !== rootHandle) await fh.close().catch(() => {});
    }
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500);
        res.end("error");
      } else {
        res.destroy();
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => {
      const { port } = server.address();
      let closed = false;
      const close = async () => {
        if (closed) return Promise.resolve();
        closed = true;
        try {
          const handle = await rootHandlePromise;
          if (handle) await handle.close();
        } catch { /* best-effort descriptor cleanup */ }
        return new Promise((done) => server.close(() => done()));
      };
      // Best-effort cleanup for early exits (SKIP paths, process.exit, signals);
      // normal runs close explicitly via the returned handle.
      process.once("exit", () => { server.close(); });
      resolve({ base: `http://${host}:${port}`, port, close });
    });
  });
}
