#!/usr/bin/env python3
"""Re-enumerate rejected declarations with a brace-aware parser.

Trailing !important flags are stripped from values before CSS.supports()
(mirroring scripts/probe_crossengine.py) — CSS.supports() always rejects
"<value> !important" pairs, which produced ~13 false rejections in the
first run. Requires: pip install -r scripts/requirements.txt.
"""
import functools
import http.server
import re
import threading
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    raise SystemExit("enumerate_rejects2: the Python 'playwright' package is required.\n"
                     "  Install it with:  pip install -r scripts/requirements.txt")

REPO = Path(__file__).resolve().parent.parent
PORT = 8142


def extract_declarations(css_text):
    """Declarations from rule BODIES only — selectors are never mis-parsed.

    Walks the source tracking brace depth: a prelude segment (selector /
    @media condition) is discarded when its '{' arrives; declaration
    segments accumulate until ';' or '}' and are flushed as pairs.
    url(...) contents are neutralised so 'data:...' colons/semicolons
    cannot split values. Trailing !important is stripped — the declaration
    survives as (property, bare value) because CSS.supports() always
    rejects values carrying the flag.
    """
    css = re.sub(r"/\*.*?\*/", "", css_text, flags=re.S)
    css = re.sub(r"url\([^)]*\)", "url()", css)
    decls = set()
    buf = []
    for ch in css:
        if ch == "{":
            buf = []          # prelude (selector/at-rule condition) — discard
        elif ch == "}":
            seg = "".join(buf).strip()
            if ":" in seg:
                prop, _, val = seg.partition(":")
                decls.add((prop.strip().lower(), re.sub(r"!\s*important\s*$", "", val.strip()).strip()))
            buf = []
        elif ch == ";":
            seg = "".join(buf).strip()
            if ":" in seg:
                prop, _, val = seg.partition(":")
                decls.add((prop.strip().lower(), re.sub(r"!\s*important\s*$", "", val.strip()).strip()))
            buf = []
        else:
            buf.append(ch)
    return decls


def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    httpd = http.server.ThreadingHTTPServer(
        ("127.0.0.1", PORT), functools.partial(Q, directory=str(REPO)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    src = (REPO / "dist" / "nyxvirali-design.css").read_text()
    pairs = sorted(extract_declarations(src))
    print(f"authored declarations: {len(pairs)}")

    with sync_playwright() as p:
        for engine, launch in (("chromium", p.chromium.launch), ("firefox", p.firefox.launch)):
            try:
                b = launch()
            except Exception as e:
                print(f"SKIP {engine}: browser engine unavailable — {str(e).splitlines()[0]}")
                print(f"     install it with: python3 -m playwright install {engine}")
                continue
            pg = b.new_page()
            pg.goto(f"http://127.0.0.1:{PORT}/demo/index.html", wait_until="domcontentloaded")
            res = pg.evaluate(
                """(pairs) => pairs.map(([p, v]) => {
                    try { return CSS.supports(p, v) ? 1 : 0; } catch (e) { return -1; }
                })""", [[pr, v] for pr, v in pairs])
            rejected = [(pairs[i][0], pairs[i][1]) for i, r in enumerate(res) if r != 1]
            print(f"\n=== {engine} rejects {len(rejected)} of {len(pairs)} ===")
            byprop = {}
            for pr, v in rejected:
                byprop.setdefault(pr, set()).add(v)
            for pr in sorted(byprop):
                print(f"  {pr} ({len(byprop[pr])}): {', '.join(sorted(byprop[pr]))[:110]}")
            b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()
