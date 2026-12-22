#!/usr/bin/env python3
"""Round-10 probe: discover WebKit/Safari divergences before writing the suite.

Runs the audited surface through the third engine and reports everything
that differs, so real findings can be separated from noise before the
permanent tri-engine suite (tests/browser_webkit.py) is written.

NOTE: legacy probe — requires the retired tests/browser_audit.py harness
(and a WebKit engine); exits with a clear message when they are absent.
"""
import functools
import http.server
import os
import re
import sys
import threading
import time
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tests"))

from playwright.sync_api import sync_playwright  # noqa: E402

# rootless-container WebKit support (see scripts/bootstrap_webkit_libs.sh)
_WK_PREFIX = Path("/tmp/wklibs/root")
if _WK_PREFIX.is_dir():
    os.environ.setdefault("PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS", "1")
    icd = _WK_PREFIX / "usr/share/glvnd/egl_vendor.d/50_mesa.json"
    if icd.is_file():
        os.environ.setdefault("__EGL_VENDOR_LIBRARY_FILENAMES", str(icd))
    os.environ.setdefault("EGL_PLATFORM", "surfaceless")
    os.environ.setdefault("LIBGL_ALWAYS_SOFTWARE", "1")

try:
    import browser_audit as BA  # noqa: E402
    import browser_crossengine as CX  # noqa: E402
except ImportError:
    sys.exit(
        "probe_webkit: this probe reuses the legacy tests/browser_audit.py /\n"
        "tests/browser_crossengine.py harnesses, which are NOT shipped in this\n"
        "repository (they predate the current test layout). The maintained QA\n"
        "surface is `npm test` (tests/) and scripts/probe_csp_sanity.py\n"
        "(Chromium, no extra fixtures). See README → Probes.")

PORT = 8141
BASE = f"http://127.0.0.1:{PORT}"

FINDINGS = []


def finding(check, el, detail):
    FINDINGS.append({"check": check, "el": el, "detail": detail})


FEATURE_JS = r"""
() => {
  const S = (p, v) => { try { return CSS.supports(p, v); } catch (e) { return 'ERR'; } };
  const out = {};
  out['light-dark()'] = S('color', 'light-dark(red, blue)');
  out[':has()'] = S('selector', ':has(a)');
  out['cascade-layers'] = S('selector', ':is(a)');
  out['text-wrap:balance'] = S('text-wrap', 'balance');
  out['text-wrap:pretty'] = S('text-wrap', 'pretty');
  out['@starting-style'] = (() => { try { document.styleSheets[0].insertRule('@starting-style { x { color: red } }'); return true; } catch (e) { return false; } })();
  out['transition-behavior'] = S('transition-behavior', 'allow-discrete');
  out['interpolate-size'] = S('interpolate-size', 'allow-keywords');
  out['scrollbar-width'] = S('scrollbar-width', 'thin');
  out['field-sizing'] = S('field-sizing', 'content');
  out['color-mix()'] = S('color', 'color-mix(in srgb, red, blue)');
  out['backdrop-filter'] = S('backdrop-filter', 'blur(2px)');
  out['overscroll-behavior'] = S('overscroll-behavior', 'contain');
  out['content-visibility'] = S('content-visibility', 'auto');
  out['mask'] = S('mask-type', 'luminance');
  out['user-select'] = S('user-select', 'contain');
  const d = document.createElement('div');
  out['popover-attr'] = d.popover === null ? 'supported' : String(d.popover);
  try { d.popover = 'auto'; out['popover-set'] = d.popover === 'auto' ? 'supported' : String(d.popover); } catch (e) { out['popover-set'] = 'ERR ' + e.message; }
  out['dialog'] = typeof document.createElement('dialog').showModal === 'function';
  out['inert'] = 'inert' in d;
  out['scrollend'] = 'onscrollend' in document || 'Scrollend' in window;
  out['scrollBy'] = typeof d.scrollBy === 'function';
  out['structuredClone'] = typeof structuredClone === 'function';
  out['queueMicrotask'] = typeof queueMicrotask === 'function';
  out['IntersectionObserver'] = 'IntersectionObserver' in window;
  out['ClipboardItem'] = typeof ClipboardItem !== 'undefined';
  out['popover-api'] = typeof d.showPopover === 'function';
  return out;
}
"""


def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    httpd = http.server.ThreadingHTTPServer(
        ("127.0.0.1", PORT), functools.partial(Q, directory=str(REPO)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    with sync_playwright() as p:
        wk = p.webkit.launch()
        print("== WebKit", wk.version, "==")
        ctx = wk.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.goto(f"{BASE}/index.html", wait_until="networkidle")
        print("UA:", page.evaluate("navigator.userAgent"))
        feats = page.evaluate(FEATURE_JS)
        print("\n-- feature probes --")
        for k, v in feats.items():
            print(f"  {k:24} {v}")

        # ── matrix cells through WebKit ──────────────────────────────
        print("\n-- geometry matrix cells --")
        cells = [
            ("index.html", "ltr", "light", 1280, 800),
            ("index.html", "rtl", "dark", 375, 667),
            ("qa-nested.html", "ltr", "dark", 375, 667),
            ("qa-nested.html", "rtl", "light", 768, 800),
        ]
        for page_file, direction, theme, w, h in cells:
            p2 = ctx.new_page()
            errs = []
            p2.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            p2.on("pageerror", lambda e: errs.append(str(e)))
            p2.goto(f"{BASE}/{page_file}?audit=1", wait_until="networkidle")
            p2.evaluate("([d, t]) => { document.documentElement.dir = d; document.documentElement.dataset.theme = t; }",
                        [direction, theme])
            p2.wait_for_timeout(200)
            res = p2.evaluate(BA.GEOMETRY_JS)
            cell = f"webkit/{page_file}/{direction}/{theme}/{w}"
            for iss in res.get("issues", []):
                finding("geometry", iss["el"], f"[{cell}] {iss['detail']}")
            for e in errs[:5]:
                finding("console-error", page_file, f"[{cell}] {e[:200]}")
            print(f"  {cell}: {len(res.get('issues', []))} geometry issues, {len(errs)} console errors")
            p2.close()
        page.close()
        ctx.close()
        wk.close()

    with sync_playwright() as p:
        wk = p.webkit.launch()
        ctx = wk.new_context(viewport={"width": 1280, "height": 800})

        # ── functional suites through WebKit ─────────────────────────
        for page_file, fn in (("index.html", BA.functional_index),
                              ("qa-nested.html", BA.functional_qa)):
            for direction in ("ltr", "rtl"):
                page = ctx.new_page()
                errs = []
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{BASE}/{page_file}", wait_until="networkidle")
                page.evaluate("(d) => { document.documentElement.dir = d; document.documentElement.dataset.theme = 'light'; }", direction)
                page.wait_for_timeout(200)
                before = len(BA.ISSUES)
                try:
                    fn(page, rtl=(direction == "rtl"))
                except Exception as e:
                    finding("functional-exception", page_file,
                            f"[{direction}] {fn.__name__}: {e!s:.300}")
                new = BA.ISSUES[before:]
                for i in new:
                    finding("functional", page_file, f"[{direction}] {i['check']}: {i['detail']}")
                for e in errs[:5]:
                    finding("pageerror", page_file, f"[{direction}] {e[:200]}")
                print(f"  functional {page_file}/{direction}: {len(new)} failures, {len(errs)} page errors")
                page.close()

        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"{BASE}/index.html", wait_until="networkidle")
        before = len(BA.ISSUES)
        try:
            BA.functional_mobile(page)
        except Exception as e:
            finding("functional-exception", "index.html", f"[mobile] {e!s:.300}")
        new = BA.ISSUES[before:]
        for i in new:
            finding("functional", "index.html", f"[mobile] {i['check']}: {i['detail']}")
        for e in errs[:5]:
            finding("pageerror", "index.html", f"[mobile] {e[:200]}")
        print(f"  functional index mobile: {len(new)} failures, {len(errs)} page errors")
        page.close()
        ctx.close()
        wk.close()

    # ── declaration parity through WebKit ────────────────────────────
    with sync_playwright() as p:
        wk = p.webkit.launch()
        page = wk.new_page()
        page.goto(f"{BASE}/index.html", wait_until="domcontentloaded")
        src = (REPO / "dist" / "nyxvirali-design.css").read_text()
        all_decls = CX.extract_declarations(src)
        PROP_ALLOW = {
            "-webkit-font-smoothing", "-webkit-text-size-adjust", "text-size-adjust",
            "-moz-osx-font-smoothing", "-webkit-backdrop-filter", "-webkit-overflow-scrolling",
        }
        DECL_ALLOW = {("text-wrap", "pretty")}
        authored = {(prop, val) for prop, val in all_decls
                    if not prop.startswith("--") and val
                    and re.match(r"^-?[a-z-]+$", prop)
                    and prop not in PROP_ALLOW and (prop, val) not in DECL_ALLOW}
        pairs = sorted(authored)
        answers = page.evaluate(
            """(pairs) => pairs.map(([p, v]) => {
                try { return CSS.supports(p, v) ? 1 : 0; } catch (e) { return -1; }
            })""", [[pr, v] for pr, v in pairs])
        rejected = [pairs[i] for i, a in enumerate(answers) if a != 1]
        print(f"\n-- declaration parity: WebKit rejects {len(rejected)} of {len(pairs)} --")
        for prop, val in rejected:
            print(f"  ✗ {prop}: {val}")
        for prop, val in rejected:
            finding("decl-parse", "dist css", f"WebKit rejects `{prop}: {val}`")
        wk.close()

        # ── control metrics parity: chromium vs webkit ───────────────
        metrics = {}
        for engine, launch in (("chromium", p.chromium.launch), ("webkit", p.webkit.launch)):
            browser = launch()
            bctx = browser.new_context(viewport={"width": 1280, "height": 800})
            bpage = bctx.new_page()
            bpage.goto(f"{BASE}/index.html", wait_until="networkidle")
            metrics[engine] = bpage.evaluate(CX.METRICS_JS)
            bpage.close()
            bctx.close()
            browser.close()
        print("\n-- control metrics parity (chromium vs webkit) --")
        for sel in metrics.get("chromium", {}):
            a, b = metrics["chromium"][sel], metrics.get("webkit", {}).get(sel)
            if not b:
                print(f"  ?? {sel}: missing in webkit probe")
                continue
            for key in a:
                if a[key] == b[key]:
                    continue
                if key.startswith("box-"):
                    try:
                        fa = float(str(a[key]).split()[0]); fb = float(str(b[key]).split()[0])
                        if abs(fa - fb) <= 1.0:
                            continue
                    except (ValueError, IndexError):
                        pass
                print(f"  ✗ {sel} {key}: chromium={a[key]!r} webkit={b[key]!r}")
                finding("metrics", sel, f"{key}: chromium={a[key]!r} webkit={b[key]!r}")

        # ── carousel convergence through WebKit ───────────────────────
        wk = p.webkit.launch()
        ctx = wk.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.goto(f"{BASE}/index.html", wait_until="networkidle")
        pos = lambda: page.evaluate("() => Math.round(Math.abs(document.querySelector('.carousel-inner').scrollLeft))")
        off = []
        for _ in range(7):
            page.wait_for_timeout(1000)
            off.append(pos())
        print(f"\n-- carousel off-screen 7s: {off} (expect all 0) --")
        if any(v != 0 for v in off):
            finding("carousel-offscreen-pause", ".carousel", f"webkit track moved off-screen: {off}")
        page.evaluate("() => document.querySelector('.carousel').scrollIntoView({ block: 'center' })")
        page.wait_for_timeout(400)
        moved_at = None
        for i in range(12):
            page.wait_for_timeout(1000)
            if pos() != 0:
                moved_at = i + 1
                break
        print(f"-- carousel resume after in-view: {moved_at}s to first move (expect <= 7s) --")
        if moved_at is None:
            finding("carousel-inscreen-resume", ".carousel", "webkit autoplay never resumed within 12s")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        page.evaluate("() => { const t = document.querySelector('.carousel-inner'); t.scrollTo({ left: 0, behavior: 'auto' }); }")
        page.wait_for_timeout(200)
        page.evaluate("() => { const t = document.querySelector('.carousel-inner'); t.scrollBy({ left: 1116, behavior: 'auto' }); }")
        posn = page.evaluate("() => new Promise(res => setTimeout(() => res(Math.round(Math.abs(document.querySelector('.carousel-inner').scrollLeft))), 400))")
        print(f"-- carousel instant scroll off-screen: pos={posn} (expect != 0) --")
        if posn == 0:
            finding("carousel-instant-scroll", ".carousel-inner", "webkit swallowed instant programmatic scroll off-screen")
        page.close()
        ctx.close()
        wk.close()

    httpd.shutdown()

    print(f"\n══ {len(FINDINGS)} finding(s) ══")
    by = {}
    for f in FINDINGS:
        by.setdefault(f["check"], []).append(f)
    for check, items in sorted(by.items()):
        print(f"\n{check} ({len(items)}):")
        for i in items[:10]:
            print(f"  {i['el']}: {i['detail']}")
        if len(items) > 10:
            print(f"  … +{len(items)-10} more")


if __name__ == "__main__":
    main()
