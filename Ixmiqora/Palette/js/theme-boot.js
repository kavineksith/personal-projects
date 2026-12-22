// Apply the saved theme before first paint (avoids a flash). When no saved preference exists,
// Extracted from the inline <script> in index.html so the CSP can drop 'unsafe-inline' from
(function () {
  var m = document.cookie.match(/(?:^|;\s*)theme=(light|dark)/);
  if (m) document.documentElement.dataset.theme = m[1];
  else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches)
    document.documentElement.dataset.theme = 'light';
})();

// Wire the error-banner Retry/Reload buttons with addEventListener. The previous inline
// onclick="location.reload()" attributes were blocked by the app's own strict CSP
// (script-src 'self' 'wasm-unsafe-eval' carries no 'unsafe-inline'), so the recovery buttons
// on the #fatal / #stale-banner / #persist-fail-banner did nothing when clicked. Wiring them
// here — in the first script of <head>, before the app boots — keeps them working even when
(function () {
  var wire = function () {
    ['fatal-retry', 'stale-reload', 'persist-fail-retry'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener('click', function () { location.reload(); });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
