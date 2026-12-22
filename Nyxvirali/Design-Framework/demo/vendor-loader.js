/*!
 * Nyxvirali Design Framework demo — optional third-party companion loader.
 *
 * The framework core (dist/*.css, js/nyxvirali-design*.js) has ZERO runtime
 * dependencies. The files in ../vendor/ are OPTIONAL demo enhancements that the
 * component showcase can load to demonstrate interop with popular libraries:
 *   - jQuery 3.7.1 (MIT, OpenJS Foundation)        — optional $.fn bridge
 *   - anime.js 3.2.2 (MIT, Julian Garnier)         — optional entrance animations
 *   - animate.css 4.1.1 (MIT, Daniel Eden)        — optional CSS animation classes
 *
 * None of these are required to use Nyxvirali Design Framework. Load them ONLY
 * in the demo by setting `window.NYXVIRALI_DEMO_VENDOR = true` before this
 * script runs. End-user applications that embed Nyxvirali Design Framework
 * never load this file — it lives in demo/ next to the showcase that uses it,
 * so it is NOT part of the published npm package (js/ stays runtime-only).
 *
 * Licences and attribution: see THIRD_PARTY_LICENSES.md.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  if (!window.NYXVIRALI_DEMO_VENDOR) return; // opt-in only

  var head = document.head;
  function link(href) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    head.appendChild(l);
  }
  function script(src) {
    var s = document.createElement('script');
    s.src = src;
    s.defer = true;
    head.appendChild(s);
  }
  // Demo-only companion libraries. The URLs are document-relative: this loader
  // runs inside demo/index.html, and the vendored files live in the repo-root
  // ../vendor/ directory (one level above demo/).
  link('../vendor/animate.min.css');
  script('../vendor/jquery.min.js');
  script('../vendor/anime.min.js');
})();
