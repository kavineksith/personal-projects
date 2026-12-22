#!/usr/bin/env python3
"""Verify autoplay pause-when-off-screen + resume-when-visible.

Runs against the shipped showcase (demo/index.html). Chromium is required;
Firefox runs too when the engine is installed and is skipped with a clear
message (not a traceback) when it is not.
Requires: pip install -r scripts/requirements.txt
"""
import functools
import http.server
import threading
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    raise SystemExit("verify_autoplay_visibility: the Python 'playwright' package is required.\n"
                     "  Install it with:  pip install -r scripts/requirements.txt")

REPO = Path(__file__).resolve().parent.parent
PORT = 8137


def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    httpd = http.server.ThreadingHTTPServer(
        ("127.0.0.1", PORT), functools.partial(Q, directory=str(REPO)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    with sync_playwright() as p:
        for name, launch in (("chromium", p.chromium.launch), ("firefox", p.firefox.launch)):
            try:
                b = launch()
            except Exception as e:
                print(f"SKIP {name}: browser engine unavailable — {str(e).splitlines()[0]}")
                print(f"     install it with: python3 -m playwright install {name}")
                continue
            pg = b.new_page(viewport={"width": 1280, "height": 800})
            pg.goto(f"http://127.0.0.1:{PORT}/demo/index.html", wait_until="networkidle")

            # 12s off-screen — autoplay must be paused in BOTH engines
            off = []
            for _ in range(12):
                pg.wait_for_timeout(1000)
                off.append(pg.evaluate(
                    "() => Math.round(Math.abs(document.querySelector('.nyxdf-carousel-inner').scrollLeft))"))

            # scroll the carousel into view — autoplay must resume in BOTH
            pg.evaluate("() => document.querySelector('.nyxdf-carousel').scrollIntoView({ block: 'center' })")
            pg.wait_for_timeout(400)
            on = []
            for _ in range(12):
                pg.wait_for_timeout(1000)
                on.append(pg.evaluate(
                    "() => Math.round(Math.abs(document.querySelector('.nyxdf-carousel-inner').scrollLeft))"))

            print(f"{name}: off-screen 12s → {off}")
            print(f"{name}: in-view 12s  → {on}")
            b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()
