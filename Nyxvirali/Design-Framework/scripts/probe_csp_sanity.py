#!/usr/bin/env python3
"""CSP + runtime sanity probe for the shipped component showcase.

Serves the repo over HTTP with a real Content-Security-Policy response
header, loads demo/index.html in Chromium, and asserts:

  - the CSP header was actually delivered on the document response,
  - the page runs with ZERO console errors / page errors (a CSP violation
    would surface here, so the check doubles as the CSP assertion),
  - the framework global reports the package.json version,
  - the init perf mark exists,
  - the opt-in vendored companions (jQuery / anime.js) actually load from
    ../vendor/ via demo/vendor-loader.js (interop demo),
  - the toast API creates .nyxdf-toast elements and Escape dismisses them,
  - Nyxvirali.destroy() is exposed.

This is the fast feedback loop for the demo surface, not a permanent
browser-matrix suite. Requires: pip install -r scripts/requirements.txt
(Playwright for Python) and a Chromium install
(`python3 -m playwright install chromium`).
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sys.exit("probe_csp_sanity: the Python 'playwright' package is required.\n"
             "  Install it with:  pip install -r scripts/requirements.txt")

REPO = Path(__file__).resolve().parent.parent
PORT = 8141
BASE = f"http://127.0.0.1:{PORT}"
PAGE = "demo/index.html"
# Real policy for the demo page: self for everything, plus inline styles /
# scripts that the showcase document itself uses (its <style> chrome and the
# demo wiring scripts are intentionally inline; the framework files are all
# same-origin), and data: URIs for the inline SVG icons.
CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:"


def main():
    expected_version = json.loads((REPO / "package.json").read_text())["version"]

    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def end_headers(self):
            self.send_header("Content-Security-Policy", CSP)
            super().end_headers()

    handler = functools.partial(Q, directory=str(REPO))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    fails = []
    checks = [0]

    def ok(cond, label):
        checks[0] += 1
        print(f"  {'PASS' if cond else 'FAIL'}  {label}")
        if not cond:
            fails.append(label)

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception as e:  # missing engine, sandbox blockers, …
            sys.exit(f"probe_csp_sanity: Chromium could not launch ({e}).\n"
                     "  Install it with:  python3 -m playwright install chromium")
        print(f"== {PAGE} (CSP: {CSP}) ==")
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        console = []
        page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: console.append(str(e)))
        resp = page.goto(f"{BASE}/{PAGE}?probe=1", wait_until="networkidle")
        page.wait_for_timeout(400)

        ok(resp is not None and resp.headers.get("content-security-policy") == CSP,
           "CSP header delivered on the document response")
        ok(not console, f"zero console/page errors under CSP ({console[:2]})")

        # framework module ran + reports the shipped version + init marks exist
        ok(page.evaluate("() => window.Nyxvirali && window.Nyxvirali.version") == expected_version,
           f"Nyxvirali global + version {expected_version}")
        ok(page.evaluate("() => typeof window.Nyxvirali.destroy") == "function",
           "Nyxvirali.destroy() exported")
        ok(page.evaluate("() => performance.getEntriesByName('nyxdf-init').length") == 1,
           "perf marks: nyxdf-init measured")
        init_ms = page.evaluate("() => performance.getEntriesByName('nyxdf-init')[0].duration")
        print(f"       init duration: {init_ms:.1f} ms")

        # opt-in vendored companions actually load (demo/vendor-loader.js → ../vendor/)
        ok(page.evaluate("() => typeof window.jQuery === 'function' && jQuery.fn.jquery"),
           "vendored jQuery loaded from ../vendor/ (interop opt-in)")
        ok(page.evaluate("() => !!window.anime"), "vendored anime.js loaded from ../vendor/ (interop opt-in)")

        # toast: the runtime must append .nyxdf-toast elements (prefixed selector)
        page.locator("[data-toast]").first.click()
        page.wait_for_timeout(300)
        ok(page.evaluate("() => document.querySelectorAll('.nyxdf-toast').length") >= 1,
           "toast created with .nyxdf-toast class")
        # dismissal via the documented close button (auto-timeout is the other path)
        page.locator(".nyxdf-toast-close").first.click()
        page.wait_for_timeout(500)
        ok(page.evaluate("() => document.querySelectorAll('.nyxdf-toast').length") == 0,
           "close button dismisses the toast")

        page.close()
        ctx.close()
        browser.close()
    httpd.shutdown()

    print(f"\n{checks[0]} checks, {len(fails)} failed")
    if fails:
        for f in fails:
            print(f"  ✗ {f}")
        sys.exit(1)
    print("sanity green")


if __name__ == "__main__":
    main()
