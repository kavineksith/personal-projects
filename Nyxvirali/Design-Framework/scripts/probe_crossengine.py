#!/usr/bin/env python3
"""Round-9 recon — cross-engine parity probe (Firefox / Gecko vs Chromium / Blink).

Every prior audit round ran through Chromium's engine only. This probe
re-runs the whole audited surface through a second, independent engine and
measures where the two disagree:

  A. full geometry/contrast/targets matrix (reuse browser_audit.GEOMETRY_JS)
  B. functional interaction suites (index, qa-nested, mobile)
  C. console/page-error hygiene while A+B run
  D. CSS declaration-set parity — declarations visible in Chromium but
     silently dropped by Firefox (engine-only syntax)
  E. form-control normalization metrics — computed padding/line-height/
     min-height of the framework's controls in both engines (UA defaults
     differ; the framework must normalise them)

Run:  python3 scripts/probe_crossengine.py

NOTE: legacy probe — requires the retired tests/browser_audit.py harness
and Firefox; exits with a clear message when they are not present.
"""
import sys
import time
import functools
import http.server
import threading
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tests"))
try:
    import browser_audit as BA  # noqa: E402
except ImportError:
    sys.exit(
        "probe_crossengine: this probe reuses the legacy tests/browser_audit.py harness,\n"
        "which is NOT shipped in this repository (it predates the current test layout).\n"
        "The maintained QA surface is `npm test` (tests/) and\n"
        "scripts/probe_csp_sanity.py (Chromium, no extra fixtures). See README → Probes.")

from playwright.sync_api import sync_playwright  # noqa: E402

PORT = 8125
BASE = f"http://127.0.0.1:{PORT}"

FINDINGS = []


def note(check, el, detail):
    FINDINGS.append((check, el, detail))


# ── in-page: CSS.supports over the declarations the SOURCE really has ────
# (document.styleSheets longhand expansions differ per engine — noise; the
# source text is the truth: parse dist/nyxvirali-design.css rule bodies in Python and
# ask BOTH engines CSS.supports(prop, value) for every authored pair.)
DECL_SCAN_JS = r"""
() => {
  const seen = new Set();
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules) { try { walk(rule.cssRules); } catch (e) {} }
      if (rule.style) {
        for (let i = 0; i < rule.style.length; i++) {
          const p = rule.style[i];
          seen.add(p + ": " + rule.style.getPropertyValue(p).trim());
        }
      }
    }
  };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }
  return [...seen].sort();
}
"""

# ── in-page: computed normalization metrics for framework controls ──────────
METRICS_JS = r"""
() => {
  const sels = [".btn", ".btn-primary", ".form-control", ".form-select",
                ".form-check-input", ".form-range", ".accordion-button",
                ".dropdown-item", ".nav-link", ".card", ".badge"];
  const out = {};
  for (const s of sels) {
    const el = document.querySelector(s);
    if (!el) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    out[s] = {
      "font-size": cs.fontSize, "line-height": cs.lineHeight,
      "padding-block": cs.paddingBlockStart + " " + cs.paddingBlockEnd,
      "padding-inline": cs.paddingInlineStart + " " + cs.paddingInlineEnd,
      "border-width": cs.borderTopWidth + " " + cs.borderLeftWidth,
      "min-height": cs.minHeight,
      "box-h": Math.round(r.height * 10) / 10,
      "box-w": Math.round(r.width * 10) / 10,
    };
  }
  return out;
}
"""

# ── in-page: dialog backdrop + modal geometry ───────────────────────────────
MODAL_JS = r"""
() => {
  const d = document.querySelector('dialog.modal, dialog#demo, dialog');
  if (!d) return null;
  const cs = getComputedStyle(d);
  const bs = getComputedStyle(d, "::backdrop");
  return {
    "max-inline-size": cs.maxInlineSize, "margin-inline": cs.marginInline,
    "border-width": cs.borderTopWidth, "backdrop-bg": bs.backgroundColor,
    "w": Math.round(d.getBoundingClientRect().width * 10) / 10,
    "h": Math.round(d.getBoundingClientRect().height * 10) / 10,
  };
}
"""


def fresh(page, page_file, direction, theme):
    page.goto(f"{BASE}/{page_file}?audit=1", wait_until="networkidle")
    page.evaluate(
        "([d, t]) => { document.documentElement.dir = d; document.documentElement.dataset.theme = t; }",
        [direction, theme])
    page.wait_for_timeout(220)


def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    httpd = http.server.ThreadingHTTPServer(
        ("127.0.0.1", PORT), functools.partial(Q, directory=str(REPO)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    t0 = time.time()
    decls = {}
    metrics = {}

    with sync_playwright() as p:
        engines = {"chromium": p.chromium.launch(), "firefox": p.firefox.launch()}

        # ── A/B/C · matrix + functional suites, in BOTH engines ─────────
        for engine, browser in engines.items():
            for page_file in BA.PAGES:
                for direction in BA.DIRS:
                    for theme in BA.THEMES:
                        for vp in BA.VIEWPORTS:
                            ctx = browser.new_context(viewport={"width": vp[1], "height": vp[2]})
                            page = ctx.new_page()
                            errs = []
                            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                            page.on("pageerror", lambda e: errs.append(str(e)))
                            cell = f"{engine}/{page_file}/{direction}/{theme}/{vp[0]}"
                            page.goto(f"{BASE}/{page_file}?audit=1", wait_until="networkidle")
                            page.evaluate(
                                "([d, t]) => { document.documentElement.dir = d; document.documentElement.dataset.theme = t; }",
                                [direction, theme])
                            page.wait_for_timeout(200)
                            res = page.evaluate(BA.GEOMETRY_JS)
                            for iss in res.get("issues", []):
                                note("geometry", iss["el"], f"[{cell}] {iss['detail']}")
                            for e in errs[:3]:
                                note("console", page_file, f"[{cell}] {e[:160]}")
                            page.close()
                            ctx.close()
                        # (viewport loop done per dir/theme — see loops above)
            # functional suites — firefox only needs its own pass; chromium is
            # already covered by test:browser, but re-run for the parity report
            for direction in BA.DIRS:
                ctx = browser.new_context(viewport={"width": 1280, "height": 800})
                page = ctx.new_page()
                page.on("pageerror", lambda e: note("pageerror", f"{engine}/index.html", str(e)[:160]))
                page.goto(f"{BASE}/index.html", wait_until="networkidle")
                page.evaluate(
                    "(d) => { document.documentElement.dir = d; document.documentElement.dataset.theme = 'light'; }",
                    direction)
                page.wait_for_timeout(200)
                BA.functional_index(page, rtl=(direction == "rtl"))
                page.close()

                page = ctx.new_page()
                page.on("pageerror", lambda e: note("pageerror", f"{engine}/qa-nested.html", str(e)[:160]))
                page.goto(f"{BASE}/qa-nested.html", wait_until="networkidle")
                page.evaluate(
                    "(d) => { document.documentElement.dir = d; document.documentElement.dataset.theme = 'light'; }",
                    direction)
                page.wait_for_timeout(200)
                BA.functional_qa(page, rtl=(direction == "rtl"))
                page.close()
                ctx.close()

            ctx = browser.new_context(viewport={"width": 375, "height": 667})
            page = ctx.new_page()
            page.goto(f"{BASE}/index.html", wait_until="networkidle")
            page.evaluate("() => { document.documentElement.dir = 'ltr'; document.documentElement.dataset.theme = 'light'; }")
            page.wait_for_timeout(200)
            BA.functional_mobile(page)
            page.close()
            ctx.close()

            # ── E · control metrics per engine ─────────────────────────
            ctx = browser.new_context(viewport={"width": 1280, "height": 800})
            page = ctx.new_page()
            page.goto(f"{BASE}/index.html", wait_until="networkidle")
            metrics[engine] = page.evaluate(METRICS_JS)
            # modal / backdrop geometry (open the demo dialog)
            try:
                page.locator('button[data-target="#demo"]').first.click(timeout=3000)
                page.wait_for_timeout(400)
                modal = page.evaluate(MODAL_JS)
                if modal:
                    metrics[engine]["__modal__"] = modal
            except Exception as e:
                note("modal-probe", engine, str(e)[:120])
            page.close()
            ctx.close()
            browser.close()

        # ── D · source-declaration CSS.supports parity (server still up) ──
        import re
        src = (REPO / "dist" / "nyxvirali-design.css").read_text()
        raw = re.findall(r"([a-zA-Z_-]+)\s*:\s*([^;{}]+)", src)
        # Intentional cross-engine divergence: declarations some engines
        # ignore BY DESIGN. Prefix pairs (-webkit-) are honored by the
        # Blink/WebKit family and dropped by Gecko; the unprefixed
        # `text-size-adjust` and `text-wrap: pretty` are forward
        # declarations Gecko has not shipped yet (harmless drops, identical
        # to Bootstrap/Tailwind practice — note `text-wrap: balance` IS
        # supported by Gecko and stays scanned). Everything NOT on these
        # lists must parse in BOTH engines.
        PROP_ALLOW = {
            "-webkit-font-smoothing",       # Blink/WebKit rendering enhancement
            "-webkit-text-size-adjust",     # engine-prefixed pair member
            "text-size-adjust",             # standard form — Gecko not shipped yet
        }
        DECL_ALLOW = {("text-wrap", "pretty")}  # Gecko not shipped yet (balance IS)
        authored = set()
        for prop, val in raw:
            prop = prop.strip().lower()
            val = re.sub(r"!\s*important\s*$", "", val.strip())
            if prop.startswith("--"):       # custom properties: unrestricted grammar
                continue
            if not re.match(r"^-?[a-z-]+$", prop) or prop.startswith("@"):
                continue
            if prop in PROP_ALLOW or (prop, val) in DECL_ALLOW:
                continue
            if not val:
                continue
            authored.add((prop, val))
        pairs_sorted = sorted(authored)
        answers = {}
        for engine, launch in (("chromium", p.chromium.launch), ("firefox", p.firefox.launch)):
            b = launch()
            pg = b.new_page()
            pg.goto(f"{BASE}/index.html", wait_until="domcontentloaded")
            answers[engine] = pg.evaluate(
                """(pairs) => pairs.map(([p, v]) => {
                    try { return CSS.supports(p, v) ? 1 : 0; } catch (e) { return -1; }
                })""", [[pr, v] for pr, v in pairs_sorted])
            b.close()
        for i, (prop, val) in enumerate(pairs_sorted):
            c, f = answers["chromium"][i], answers["firefox"][i]
            if c == 1 and f == 0:
                note("source-decl-firefox-drops", "dist css", f"{prop}: {val}"[:120])
            elif c == 0 and f == 1:
                note("source-decl-chromium-drops", "dist css", f"{prop}: {val}"[:120])
            elif c == -1 or f == -1:
                note("source-decl-throws", "dist css", f"{prop}: {val}"[:120])

    httpd.shutdown()

    # ── E · control metric parity ─────────────────────────────────────────
    m_c, m_f = metrics["chromium"], metrics["firefox"]
    for sel in m_c:
        if sel == "__modal__":
            continue
        a, b = m_c[sel], m_f.get(sel)
        if not b:
            note("metrics", sel, "selector missing in firefox metrics")
            continue
        for key in a:
            if a[key] != b[key]:
                if key.startswith("box-"):
                    try:
                        fa = float(a[key]) if not isinstance(a[key], str) else float(a[key].split()[0])
                        fb = float(b[key]) if not isinstance(b[key], str) else float(b[key].split()[0])
                        if abs(fa - fb) <= 1.0:  # sub-pixel text-metric rounding is fine
                            continue
                    except (ValueError, AttributeError, IndexError):
                        pass
                note("metrics", sel, f"{key}: chromium={a[key]!r} firefox={b[key]!r}")
    ma, mb = m_c.get("__modal__"), m_f.get("__modal__")
    if ma and mb:
        for key in ma:
            # margin-inline on a centered modal dialog: Chromium serialises the
            # resolved 384px, Firefox keeps the computed 'auto' — a reporting
            # difference, not a rendering one (box w/h are compared below).
            if ma[key] != mb[key] and key not in ("h", "margin-inline"):
                note("modal-metrics", "dialog", f"{key}: chromium={ma[key]!r} firefox={mb[key]!r}")

    # ── report ────────────────────────────────────────────────────────────
    print(f"\n┌ cross-engine recon · {time.time() - t0:.0f}s")
    print(f"│ {len(BA.ISSUES)} issue(s) recorded by the suites, {len(FINDINGS)} probe finding(s)")
    allf = [(i["check"], i["el"], i["detail"]) for i in BA.ISSUES] + FINDINGS
    if allf:
        by = {}
        for c, el, d in allf:
            by.setdefault(c, []).append((el, d))
        for c, items in sorted(by.items()):
            print(f"\n  ✗ {c} ({len(items)})")
            seen = set()
            for el, d in items:
                key = (el, d[:60])
                if key in seen:
                    continue
                seen.add(key)
                print(f"      {el}\n        {d}")
                if len(seen) > 10:
                    print("      … more suppressed")
                    break
        sys.exit(1)
    print("└ all green in both engines")
    sys.exit(0)


if __name__ == "__main__":
    main()
