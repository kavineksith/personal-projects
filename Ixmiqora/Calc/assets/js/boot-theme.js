// assets/js/boot-theme.js — theme restore BEFORE first paint.
//
// Runs synchronously in <head> (no flash of the default theme on reload).
// Kept as a tiny external classic script (NOT inline) so the strict CSP
// (script-src 'self' — no 'unsafe-inline') allows it on every host.
(function () {
  try {
    var v = localStorage.getItem("calc.theme.vars");
    if (v) {
      var o = JSON.parse(v), r = document.documentElement;
      for (var k in o) { r.style.setProperty(k, o[k]); }
    }
    var t = localStorage.getItem("calc.theme");
    if (t) { document.documentElement.setAttribute("data-theme", t); }
  } catch (e) { /* first run */ }
})();
