// sw.js — Ixmiqora v2.3.5 service worker.
//
// v2.x is a fully static PWA: there is no server and no /api/* to skip.
// Everything the app needs — vendor libs (incl. the sql.js WASM binary),
// compiled SASS/JS bundles, icons and legal docs — is same-origin and
// precached at install, so the ENTIRE application (calculator, history,
// themes, settings, backgrounds) works with zero network access.
//
// INT-07 fixes carried over:
//   - versioned cache name (bump on every release so returning offline
//     clients cannot be served stale chunks forever);
//   - only same-origin requests are intercepted — cross-origin subresources
//     pass through untouched (there are none by design, but the guard stays).
//
// v2.3.0 fixes (the "fix never applied" bug):
//   - APP_VERSION bumped so the browser detects a byte-changed worker,
//     installs the new one, and on activate DELETES the old cache (which
//     held the stale main.css/app.js). Previously the worker never changed,
//     so it never reinstalled and served the old precached CSS forever.
//   - Static assets now use STALE-WHILE-REVALIDATE: respond from cache
//     instantly (offline-friendly) but ALWAYS fetch the fresh copy in the
//     background and swap it in. A future CSS/JS edit is therefore picked
//     up on the NEXT reload instead of being pinned forever.
//   - Navigations remain cache-first (the shell is offline-only), but a
//     network-first fallback with cache write-through keeps the shell fresh.
//   - On activate, claim clients immediately so the new worker controls
//     the page without a second reload; the page listens for controllerchange
//     and reloads once, so users see the fix on the first reload.

const APP_VERSION = "2.3.5";
const CACHE_NAME = `ixmiqora-${APP_VERSION}`;

// The full app shell (all runtime dependencies are vendored offline).
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/assets/css/main.css",
  "/assets/js/app.js",
  "/assets/js/boot-theme.js",
  "/vendor/bootstrap-icons/bootstrap-icons.min.css",
  "/vendor/bootstrap-icons/fonts/bootstrap-icons.woff2",
  "/vendor/bootstrap-icons/fonts/bootstrap-icons.woff",
  "/vendor/animate-css/animate.min.css",
  "/vendor/anime-js/anime.min.js",
  "/vendor/jquery/jquery.min.js",
  "/vendor/sql.js/sql-wasm.js",
  "/vendor/sql.js/sql-wasm.wasm",
  "/favicon.ico",
  "/icons/icon-16.png",
  "/icons/icon-32.png",
  "/icons/icon-48.png",
  "/icons/icon-64.png",
  "/icons/icon-96.png",
  "/icons/icon-128.png",
  "/icons/icon-180.png",
  "/icons/icon-192.png",
  "/icons/icon-256.png",
  "/icons/icon-512.png",
  "/icons/icon-1024.png",
  "/icons/maskable-512.png",
  "/icons/maskable-1024.png",
  "/LICENSE",
  "/THIRD_PARTY_NOTICES.md",
  "/ACCESSIBILITY.md",
  "/SECURITY.md",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Only handle GET requests.
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // INT-07: cross-origin requests are never intercepted.
  if (url.origin !== self.location.origin) return;

  // Navigations: cache-first for the app shell (the app is fully offline),
  // with a network-first write-through so a freshly published index.html is
  // captured for next time.
  if (req.mode === "navigate") {
    event.respondWith(
      caches
        .match(req)
        .then((cached) => cached || caches.match("/index.html"))
        .then(
          (cached) =>
            cached ||
            fetch(req).then((res) => {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put("/index.html", copy));
              return res;
            }),
        ),
    );
    return;
  }

  // Static assets: STALE-WHILE-REVALIDATE.
  // - Respond instantly from cache (offline-friendly, no flicker).
  // - ALWAYS fetch a fresh copy in the background; if it differs, swap it
  //   into the cache. This is what makes a CSS/JS edit actually reach
  //   returning users on the next reload — the old pure cache-first policy
  //   pinned the precached bytes forever (the root cause of the reported
  //   "fix not applied" bug).
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === "basic") {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(
            () =>
              // Network failed AND nothing cached: a valid error Response
              // (never undefined — respondWith(undefined) throws).
              cached ||
              new Response("Offline and not cached", {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              }),
          );
        // Serve stale immediately; the network promise updates the cache
        // for next time. When there is no cache yet, networkFetch resolves
        // straight to the live response.
        return cached || networkFetch;
      }),
    ),
  );
});

// Allow the page to trigger immediate activation of a new worker.
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
