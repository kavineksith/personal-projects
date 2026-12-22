//
// lenses) re-run on the two engines the suite had never sampled: Firefox and
// WebKit (Playwright builds). Chromium still runs first as the parity
//
// Engine differences this script has to absorb *legitimately* (serialization,
// not behavior):
//   - computed color strings: rgb()/rgba() (Gecko/WebKit) vs color(srgb …)
//     parser handles all of them, incl. oklch(…)
//   - `isMobile` is a Chromium-only context option
//   - forced-colors / pointer:coarse emulation support varies per engine —
//     probed at runtime, reported as n/a instead of silently skipped
//
// Usage: node scripts/cross-engine-check.mjs [chromium|firefox|webkit|all|comma-separated list] [--allow-skip]
// An engine whose browser binary is unavailable fails the run (exit 1) unless
// --allow-skip is passed explicitly, so CI cannot mistake "two engines green,
// one absent" for full coverage. An UNKNOWN engine name (typo) or an unknown
// flag is a hard usage error (exit 2) — a typo must never degrade into a
// ("__proto__", "constructor", ...) are unknown engines too, not inherited

import { chromium, firefox, webkit } from "playwright";
import fs from "node:fs";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import { startSuiteServer } from "./lib/suite-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The suite owns its HTTP server: it serves THIS tree on an OS-assigned port
// silently serve a different checkout).
const server = await startSuiteServer(root);
const base = server.base;
const gallery = `${base}/tests/fixtures/visual.html`;

const BROWSERS = { chromium, firefox, webkit };
const KNOWN_FLAGS = ["--allow-skip"];
const usage = () => {
  console.error(`Usage: node scripts/cross-engine-check.mjs [${Object.keys(BROWSERS).join("|")}|all|comma-separated list] [--allow-skip]`);
};
const unknownFlags = process.argv.slice(2).filter((a) => a.startsWith("--") && !KNOWN_FLAGS.includes(a));
if (unknownFlags.length) {
  console.error(`Unknown flag(s): ${unknownFlags.join(", ")}. Supported flags: ${KNOWN_FLAGS.join(", ")}.`);
  usage();
  process.exit(2);
}
const allowSkip = process.argv.includes("--allow-skip");
const cliArgs = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const arg = cliArgs[0] || "all";
const ENGINES = arg === "all" ? Object.keys(BROWSERS) : arg.split(",").map((s) => s.trim());
// Own-property membership only: the `in` operator walks Object.prototype, so
// "__proto__", "constructor", "toString", "valueOf", "hasOwnProperty" used to
// pass as "known engines" and — under --allow-skip — degraded into a green
// be spoofed by inherited names, and argv entries are always plain strings,
// so there is no Symbol/non-string key route into this lookup either.
const unknownEngines = ENGINES.filter((e) => !Object.hasOwn(BROWSERS, e));
if (unknownEngines.length) {
  console.error(`Unknown engine name(s): ${unknownEngines.join(", ")}. Known engines: ${Object.keys(BROWSERS).join(", ")}.`);
  usage();
  process.exit(2);
}

// ---------------------------------------------------------------------------
// node-side color normalization (for assertions that compared exact strings
// on one engine)
// ---------------------------------------------------------------------------
function parseColorStr(str) {
  if (!str) return null;
  str = String(str).trim();
  let m = str.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    const nums = parts.map(Number);
    if (nums.length >= 3 && nums.slice(0, 3).every((n) => !Number.isNaN(n))) {
      const a = nums.length > 3 && !Number.isNaN(nums[3]) ? nums[3] : 1;
      return { r: nums[0], g: nums[1], b: nums[2], a };
    }
    return null;
  }
  m = str.match(/^color\(srgb\s+([\d.]+)(%?)\s+([\d.]+)(%?)\s+([\d.]+)(%?)(?:\s*\/\s*([\d.]+)(%?))?/);
  if (m) {
    const chan = (v, pct) => (pct ? (v / 100) * 255 : v * 255);
    return {
      r: chan(+m[1], m[2] === "%"), g: chan(+m[3], m[4] === "%"), b: chan(+m[5], m[6] === "%"),
      a: m[7] !== undefined ? (m[8] === "%" ? +m[7] / 100 : +m[7]) : 1,
    };
  }
  m = str.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    const h = m[1];
    const full = h.length <= 4 ? [...h].map((c) => parseInt(c + c, 16)) : h.match(/.{2}/g).map((c) => parseInt(c, 16));
    return { r: full[0], g: full[1], b: full[2], a: full[3] !== undefined ? full[3] / 255 : 1 };
  }
  if (str === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  return null;
}
const colorEq = (a, b, tol = 1) => {
  const pa = parseColorStr(a), pb = parseColorStr(b);
  if (!pa || !pb) return false;
  return Math.abs(pa.r - pb.r) <= tol && Math.abs(pa.g - pb.g) <= tol && Math.abs(pa.b - pb.b) <= tol && Math.abs(pa.a - pb.a) <= 0.02;
};
const alphaOf = (str) => parseColorStr(str)?.a ?? null;

// ---------------------------------------------------------------------------
// color-mix(in srgb, …) parsing so Firefox/WebKit computed values never
// silently skip the contrast lens
// ---------------------------------------------------------------------------
function renderAudit(opts) {
  const parseColor = (str) => {
    if (!str) return null;
    str = String(str).trim();
    if (str === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
    let m = str.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const parts = m[1].split(/[\s,/]+/).filter(Boolean);
      const nums = parts.map(Number);
      if (nums.length >= 3 && nums.slice(0, 3).every((n) => !Number.isNaN(n))) {
        const a = nums.length > 3 && !Number.isNaN(nums[3]) ? nums[3] : 1;
        return { r: nums[0], g: nums[1], b: nums[2], a };
      }
      return null;
    }
    m = str.match(/^color\(srgb\s+([\d.]+)(%?)\s+([\d.]+)(%?)\s+([\d.]+)(%?)(?:\s*\/\s*([\d.]+)(%?))?/);
    if (m) {
      const chan = (v, pct) => (pct ? (v / 100) * 255 : v * 255);
      return {
        r: chan(+m[1], m[2] === "%"), g: chan(+m[3], m[4] === "%"), b: chan(+m[5], m[6] === "%"),
        a: m[7] !== undefined ? (m[8] === "%" ? +m[7] / 100 : +m[7]) : 1,
      };
    }
    const srgbFromOklab = (L, A, B) => {
      const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
      const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
      const s_ = L - 0.0894841775 * A - 1.291485548 * B;
      const l = l_ * l_ * l_, mm = m_ * m_ * m_, s = s_ * s_ * s_;
      const lin = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
      return {
        r: Math.round(lin(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s) * 255),
        g: Math.round(lin(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s) * 255),
        b: Math.round(lin(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s) * 255),
      };
    };
    m = str.match(/^oklch\(\s*([\d.]+)(%)?\s+([\d.]+)(%)?\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%)?)?\s*\)/);
    if (m) {
      const L = m[2] === "%" ? +m[1] / 100 : +m[1];
      const C = m[4] === "%" ? +m[3] / 100 * 0.4 : +m[3];
      const H = +m[5] * Math.PI / 180;
      const c = srgbFromOklab(L, C * Math.cos(H), C * Math.sin(H));
      c.a = m[6] !== undefined ? (m[7] === "%" ? +m[6] / 100 : +m[6]) : 1;
      return c;
    }
    m = str.match(/^oklab\(\s*([\d.]+)(%)?\s+(-?[\d.]+)(%)?\s+(-?[\d.]+)(%)?\s*(?:\/\s*([\d.]+)(%)?)?\s*\)/);
    if (m) {
      const L = m[2] === "%" ? +m[1] / 100 : +m[1];
      const A = m[4] === "%" ? +m[3] / 100 * 0.4 : +m[3];
      const B = m[6] === "%" ? +m[5] / 100 * 0.4 : +m[5];
      const c = srgbFromOklab(L, A, B);
      c.a = m[7] !== undefined ? (m[8] === "%" ? +m[7] / 100 : +m[7]) : 1;
      return c;
    }
    m = str.match(/^color-mix\(\s*in\s+srgb[^,]*,\s*([^,]+),\s*([^{()]+)\)$/);
    if (m) {
      const parseMixArg = (s) => {
        s = s.trim();
        const pm = s.match(/^(.*?)\s+([\d.]+)(%)?$/);
        if (pm) {
          const c = parseColor(pm[1]);
          return c ? { c, p: pm[3] === "%" ? +pm[2] / 100 : +pm[2] } : null;
        }
        const c = parseColor(s);
        return c ? { c, p: null } : null;
      };
      const x = parseMixArg(m[1]), y = parseMixArg(m[2]);
      if (x && y) {
        let px = x.p, py = y.p;
        if (px === null && py === null) { px = 0.5; py = 0.5; }
        else if (px === null) px = 1 - py;
        else if (py === null) py = 1 - px;
        const mix = (k) => x.c[k] * px + y.c[k] * py;
        return { r: mix("r"), g: mix("g"), b: mix("b"), a: x.c.a * px + y.c.a * py };
      }
      return null;
    }
    m = str.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      const h = m[1];
      const full = h.length <= 4 ? [...h].map((c) => parseInt(c + c, 16)) : h.match(/.{2}/g).map((c) => parseInt(c, 16));
      return { r: full[0], g: full[1], b: full[2], a: full[3] !== undefined ? full[3] / 255 : 1 };
    }
    return null;
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
  const over = (top, bottom) => {
    if (top.a >= 1) return { ...top };
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 255, g: 255, b: 255, a: 0 };
    return {
      r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a,
      g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a,
      b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a,
      a,
    };
  };
  const gradientStops = (bgImage) => {
    if (!bgImage || bgImage === "none" || !bgImage.includes("gradient")) return [];
    const stops = [];
    const re = /(rgba?\([^)]+\)|color\(srgb[^)]*\)|oklch\([^)]+\)|oklab\([^)]+\)|#[0-9a-fA-F]{3,8})/g;
    let m;
    while ((m = re.exec(bgImage))) { const c = parseColor(m[1]); if (c) stops.push(c); }
    return stops;
  };
  const chainOf = (el) => {
    const chain = [];
    let n = el;
    while (n && n !== document.documentElement) { chain.unshift(n); n = n.parentElement; }
    chain.unshift(document.documentElement);
    return chain;
  };
  const effectiveBackgrounds = (el) => {
    let candidates = [{ r: 255, g: 255, b: 255, a: 1 }];
    let alphaMul = 1;
    const chain = chainOf(el);
    for (const node of chain) {
      const cs = getComputedStyle(node);
      alphaMul *= parseFloat(cs.opacity || "1");
      if (alphaMul <= 0) return [{ r: 255, g: 255, b: 255, a: 1 }];
      const c = parseColor(cs.backgroundColor);
      const stops = gradientStops(cs.backgroundImage);
      if (c && c.a > 0) candidates = candidates.map((p) => over({ ...c, a: c.a * alphaMul }, p));
      if (stops.length) {
        const next = [];
        for (const p of candidates) {
          for (const s of stops) {
            const g = over({ ...s, a: s.a * alphaMul }, p);
            if (!next.some((o) => Math.abs(o.r - g.r) < 0.5 && Math.abs(o.g - g.g) < 0.5 && Math.abs(o.b - g.b) < 0.5 && Math.abs(o.a - g.a) < 0.01)) next.push(g);
          }
        }
        candidates = next;
      }
    }
    return candidates;
  };
  const fgOver = (el) => {
    const cs = getComputedStyle(el);
    const chain = chainOf(el);
    const alphaMul = chain.reduce((acc, n) => acc * parseFloat(getComputedStyle(n).opacity || "1"), 1);
    const c = parseColor(cs.color);
    return c ? { ...c, a: c.a * Math.min(alphaMul, 1) } : null;
  };
  const selectorPath = (el) => {
    const parts = [];
    let n = el;
    while (n && n !== document.body && parts.length < 5) {
      let s = n.tagName.toLowerCase();
      if (n.id) s = `#${n.id}`;
      else if (n.classList.length) s = [...n.classList].filter((c) => c.startsWith("xvrl-")).slice(0, 3).map((c) => `.${c}`).join("") || s;
      parts.unshift(s);
      n = n.parentElement;
    }
    return parts.join(" > ");
  };
  const isHidden = (el) => {
    for (const n of chainOf(el)) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return true;
    }
    return el.getClientRects().length === 0;
  };
  const isDisabled = (el) => Boolean(el.disabled) || Boolean(el.closest("[disabled], fieldset[disabled]"));
  const directText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
  const largeText = (cs) => {
    const fs = parseFloat(cs.fontSize);
    const fw = parseInt(cs.fontWeight, 10) || 400;
    return fs >= 24 || (fs >= 18.66 && fw >= 700);
  };
  const issues = { contrast: [], clipping: [], touch: [], overflow: null, spacing: [] };
  issues.overflow = document.documentElement.scrollWidth <= window.innerWidth + 1;
  const all = [...document.querySelectorAll("body *")];
  const textEls = all.filter((el) => directText(el));
  for (const el of textEls) {
    if (isHidden(el) || isDisabled(el)) continue;
    if (el.classList.contains("xvrl-visually-hidden") || el.classList.contains("xvrl-sr-only")) continue;
    const cs = getComputedStyle(el);
    const fg = fgOver(el);
    const bgs = effectiveBackgrounds(el);
    if (!fg || !bgs.length) continue;
    const worst = Math.min(...bgs.map((bg) => ratio(fg, bg)));
    const need = largeText(cs) ? 3 : 4.5;
    if (worst < need - 0.02) {
      issues.contrast.push({
        sel: selectorPath(el), text: (el.textContent || "").trim().slice(0, 40),
        ratio: Math.round(worst * 100) / 100, need, fg: cs.color, bg: cs.backgroundColor,
      });
    }
    if (el.matches("input, textarea") && el.getAttribute("placeholder")) {
      const pcs = getComputedStyle(el, "::placeholder");
      const pfg = parseColor(pcs.color);
      if (pfg) {
        const pr = Math.min(...bgs.map((bg) => ratio({ ...pfg }, bg)));
        if (pr < 4.5 - 0.02) {
          issues.contrast.push({ sel: selectorPath(el), text: `placeholder:${el.getAttribute("placeholder").slice(0, 24)}`, ratio: Math.round(pr * 100) / 100, need: 4.5, fg: pcs.color, bg: cs.backgroundColor });
        }
      }
    }
    if (el.scrollWidth > el.clientWidth + 1 && ["hidden", "clip"].includes(cs.overflowX) && cs.textOverflow !== "ellipsis") {
      issues.clipping.push({ sel: selectorPath(el), text: (el.textContent || "").trim().slice(0, 40), sw: el.scrollWidth, cw: el.clientWidth });
    }
    if (el.scrollHeight > el.clientHeight + 1 && ["hidden", "clip"].includes(cs.overflowY)) {
      issues.clipping.push({ sel: selectorPath(el), text: (el.textContent || "").trim().slice(0, 40), sh: el.scrollHeight, ch: el.clientHeight });
    }
  }
  if (opts.touch) {
    const expand = (el) => {
      const r = el.getBoundingClientRect();
      const box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      for (const pseudo of ["::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (cs.position !== "absolute") continue;
        const parseInset = () => {
          const vals = (cs.inset && cs.inset !== "auto" ? cs.inset : `${cs.top} ${cs.right} ${cs.bottom} ${cs.left}`)
            .split(/\s+/).map((v) => (v === "auto" ? "0px" : v));
          while (vals.length < 4) vals.push(vals[vals.length - 1]);
          return vals.map((v) => parseFloat(v) || 0);
        };
        const [t, rt2, b, l] = parseInset();
        box.top = Math.min(box.top, r.top + t);
        box.right = Math.max(box.right, r.right - rt2);
        box.bottom = Math.max(box.bottom, r.bottom - b);
        box.left = Math.min(box.left, r.left + l);
      }
      return { w: box.right - box.left, h: box.bottom - box.top };
    };
    const candidates = document.querySelectorAll('button, a[href], select, summary, [role="button"]');
    for (const el of candidates) {
      if (isHidden(el) || isDisabled(el)) continue;
      const cs = getComputedStyle(el);
      if (el.tagName === "A" && cs.display === "inline") continue;
      const hit = expand(el);
      if (hit.w < 43.5 || hit.h < 43.5) {
        issues.touch.push({ sel: selectorPath(el), w: Math.round(hit.w), h: Math.round(hit.h), text: (el.textContent || "").trim().slice(0, 30) });
      }
    }
  }
  if (opts.spacing) {
    const seen = new Map();
    for (const el of all) {
      if (!el.className || typeof el.className !== "string" || !el.className.split(/\s+/).some((c) => c.startsWith("xvrl-"))) continue;
      if (isHidden(el)) continue;
      const cs = getComputedStyle(el);
      for (const prop of ["padding-top", "padding-right", "padding-bottom", "padding-left", "margin-top", "margin-right", "margin-bottom", "margin-left", "column-gap", "row-gap"]) {
        const v = parseFloat(cs.getPropertyValue(prop));
        if (!Number.isNaN(v) && v > 0 && Math.round(v * 100) % 200 !== 0) {
          const key = `${prop}:${Math.round(v * 100) / 100}`;
          if (!seen.has(key)) seen.set(key, selectorPath(el));
        }
      }
    }
    issues.spacing = [...seen.entries()].map(([k, sel]) => ({ off: k, sel }));
  }
  return issues;
}

// ---------------------------------------------------------------------------
// packages fixture stylesheet (same as matrix-check)
// ---------------------------------------------------------------------------
// The extension packages `@use "nyxvirali-css-framework/..."`, which Sass
// resolves through node_modules. Link the repo root into node_modules for the
// duration of the compilation ONLY: the link is self-referential (an ancestor
// loop), so if it survived the process every recursive tool (rg, find, tar,
// git) would break with "File system loop found". The finally block always
// removes it again — including a stale link left behind by a crashed earlier
// run. A real (non-symlink) install at that path is never touched.
const nodeModulesAt = path.join(root, "node_modules", "nyxvirali-css-framework");
try { fs.mkdirSync(path.join(root, "node_modules"), { recursive: true }); } catch { }
try { await symlink(root, nodeModulesAt, "dir"); } catch { /* already linked */ }
try {
  const pkgCss = [];
  for (const pkg of ["typography", "forms", "container-queries"]) {
    const res = sass.compile(path.join(root, "packages", pkg, "scss", "_index.scss"), {
      loadPaths: [path.join(root, "node_modules")],
      quietDeps: true, silenceDeprecations: ["import"],
    });
    pkgCss.push(`/* ${pkg} */\n${res.css}`);
  }
  await mkdir(path.join(root, "tests/fixtures/.matrix"), { recursive: true });
  await writeFile(path.join(root, "tests/fixtures/.matrix/packages.css"), pkgCss.join("\n\n"));
} finally {
  try {
    if (fs.lstatSync(nodeModulesAt, { throwIfNoEntry: false })?.isSymbolicLink()
      && fs.realpathSync(nodeModulesAt) === root) {
      fs.rmSync(nodeModulesAt);
    }
  } catch { /* nothing to clean up */ }
}

// ---------------------------------------------------------------------------
// runner
// ---------------------------------------------------------------------------
const grand = [];
let engineNotes = [];

async function runEngine(engine) {
  const notes = [];
  engineNotes = notes;
  let pass = 0, fail = 0, na = 0;
  const check = (name, ok, detail = "") => {
    if (ok) { pass++; console.log(`  ok  ${name}`); }
    else { fail++; console.log(`FAIL  ${name} ${detail}`); }
  };
  const skip = (name, why) => { na++; console.log(`  --  ${name}  [n/a: ${why}]`); };

  console.log(`\n=================== ENGINE: ${engine} ===================`);
  let browser;
  try {
    browser = await BROWSERS[engine].launch();
  } catch (error) {
    console.log(`  --  ${engine} engine skipped: ${error.message.split("\n")[0]}`);
    console.log(`[${engine}] SKIP: browser unavailable in this environment (fixtures present).`);
    grand.push({ engine, pass: 0, fail: 0, na: 0, pageErrors: [], skipped: true });
    return;
  }
  const ctxBase = (extra = {}) => {
    const o = { viewport: { width: 1440, height: 1000 }, ...extra };
    if (engine !== "chromium") delete o.isMobile;
    return o;
  };
  const pageErrors = [];

  // =====================================================================
  // S1. functional battery (ported, normalized for serialization)
  // =====================================================================
  {
    const context = await browser.newContext(ctxBase());
    const page = await context.newPage();
    page.on("pageerror", (e) => pageErrors.push(`s1: ${e.message}`));
    await page.goto(gallery);
    await page.waitForTimeout(300);

    const styles = await page.evaluate(() => {
      const cs = (sel, prop, pseudo) => getComputedStyle(document.querySelector(sel), pseudo ?? null).getPropertyValue(prop);
      return {
        btnRadius: cs(".xvrl-btn", "border-radius"),
        btnFont: cs(".xvrl-btn", "font-size"),
        cardBorder: cs(".xvrl-card", "border-top-width"),
        cardRadius: cs(".xvrl-card", "border-radius"),
        selectArrow: cs(".xvrl-select", "background-image"),
        selectAppearance: cs(".xvrl-select", "appearance"),
        selectPadEnd: cs(".xvrl-select", "padding-right"),
        multiPadEnd: cs("#f-team", "padding-right"),
        gradient: cs(".xvrl-bg-gradient-to-b", "background-image"),
        stripedEven: cs(".xvrl-table--striped tbody tr:nth-child(2)", "background-color"),
        plainRow: cs(".xvrl-table tbody tr:nth-child(1)", "background-color"),
        sunken: cs(".xvrl-table thead th", "background-color"),
        tabMargin: cs(".xvrl-tabs__tab", "margin-bottom"),
        chipPadStart: cs(".xvrl-chip", "padding-left"),
        chipPadEnd: cs(".xvrl-chip", "padding-right"),
        gridCols: cs(".xvrl-row--md-2", "grid-template-columns"),
        accordionChevron: cs(".xvrl-accordion__trigger", "rotate", "::after"),
        badgePill: cs(".xvrl-badge", "border-radius"),
        spinnerAnim: cs(".xvrl-spinner", "animation-name"),
      };
    });
    check("btn radius from control token", styles.btnRadius === "8px", `got ${styles.btnRadius}`);
    check("card has 1px border", styles.cardBorder === "1px", `got ${styles.cardBorder}`);
    check("select chevron background applied", styles.selectArrow.includes("svg") && styles.selectArrow.includes("url"), `got ${styles.selectArrow.slice(0, 40)}`);
    check("select appearance removed", styles.selectAppearance === "none", `got ${styles.selectAppearance}`);
    check("select reserves arrow space (padding-end)", parseFloat(styles.selectPadEnd) >= 32, `got ${styles.selectPadEnd}`);
    check("multi-select keeps normal padding", parseFloat(styles.multiPadEnd) < 20, `got ${styles.multiPadEnd}`);
    check("gradient valid without from/to utilities", styles.gradient.includes("linear-gradient"), `got ${styles.gradient}`);
    check("striped row tint differs from plain row", styles.stripedEven !== styles.plainRow, `${styles.stripedEven} vs ${styles.plainRow}`);
    await page.hover(".xvrl-table--striped tbody tr:nth-child(2)");
    const hoverBg = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-table--striped tbody tr:nth-child(2")).backgroundColor);
    check("striped row hover feedback (changes to sunken)", hoverBg !== styles.stripedEven, `${styles.stripedEven} -> ${hoverBg}`);
    check("tabs overlap container border by 1px", styles.tabMargin === "-1px", `got ${styles.tabMargin}`);
    check("chip start padding > end padding", parseFloat(styles.chipPadStart) > parseFloat(styles.chipPadEnd), `${styles.chipPadStart} / ${styles.chipPadEnd}`);
    check("spinner animates", styles.spinnerAnim === "xvrl-spin", `got ${styles.spinnerAnim}`);

    // responsive grid
    const grid2 = await page.evaluate(() => {
      const row = document.querySelector(".xvrl-row--md-2");
      const kids = [...row.children].map((c) => c.getBoundingClientRect());
      const rr = row.getBoundingClientRect();
      const varValue = getComputedStyle(row).getPropertyValue("--xvrl-grid-cols").trim();
      return { varValue, sideBySide: kids.length === 2 && Math.abs(kids[0].top - kids[1].top) < 2, equalWidth: kids.length === 2 && Math.abs(kids[0].width - kids[1].width) < 2, fill: kids.length === 2 && kids[0].width + kids[1].width + 30 > rr.width - 4 };
    });
    check("row--md-2 resolves --xvrl-grid-cols: 2", grid2.varValue === "2", `got ${grid2.varValue}`);
    check("row--md-2 children sit side by side, equal width", grid2.sideBySide && grid2.equalWidth && grid2.fill, JSON.stringify(grid2));
    const trackCount = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-row:not(.xvrl-row--tight):not(.xvrl-row--md-2)")).gridTemplateColumns.split(" ").length);
    check("default row yields 12 tracks", trackCount === 12, `got ${trackCount}`);

    // tabs keyboard
    await page.focus('[data-nyxvirali-tab][aria-selected="true"]');
    await page.keyboard.press("ArrowRight");
    const secondSelected = await page.evaluate(() => document.querySelectorAll('[data-nyxvirali-tab]')[1].getAttribute("aria-selected"));
    check("tabs ArrowRight moves selection", secondSelected === "true", `got ${secondSelected}`);
    const panelVisible = await page.evaluate(() => !document.getElementById("tab-panels-forms").hidden);
    check("tabs panel visibility follows selection", panelVisible);

    // dropdown
    await page.click("[data-nyxvirali-dropdown-trigger]");
    await page.waitForTimeout(150);
    const ddState = await page.evaluate(() => {
      const menu = document.querySelector("[data-nyxvirali-dropdown-menu]");
      const r = menu.getBoundingClientRect();
      const trigger = document.querySelector("[data-nyxvirali-dropdown-trigger]").getBoundingClientRect();
      return { hidden: menu.hidden, below: r.top >= trigger.bottom, withinViewport: r.left >= 0 && r.right <= innerWidth, expanded: document.querySelector("[data-nyxvirali-dropdown-trigger]").getAttribute("aria-expanded") };
    });
    check("dropdown opens below trigger", ddState.below && !ddState.hidden, JSON.stringify(ddState));
    check("dropdown stays inside viewport", ddState.withinViewport, JSON.stringify(ddState));
    check("dropdown aria-expanded set", ddState.expanded === "true");
    await page.keyboard.press("Escape");
    const ddClosed = await page.evaluate(() => document.querySelector("[data-nyxvirali-dropdown-menu]").hidden);
    check("dropdown Escape closes", ddClosed);

    // combobox
    await page.fill("[data-nyxvirali-combobox-input]", "nyx");
    await page.waitForTimeout(120);
    const combo = await page.evaluate(() => {
      const list = document.querySelector("[data-nyxvirali-combobox-list]");
      const visible = [...list.querySelectorAll("[data-nyxvirali-combobox-option]")].filter((o) => !o.hidden);
      return { open: !list.hidden, visibleCount: visible.length, visibleText: visible.map((v) => v.textContent.trim()) };
    });
    check("combobox filters to 1 option", combo.open && combo.visibleCount === 1 && combo.visibleText[0] === "Nyxvirali", JSON.stringify(combo));
    await page.keyboard.press("Enter");
    const comboValue = await page.evaluate(() => document.querySelector("[data-nyxvirali-combobox-input]").value);
    check("combobox Enter selects the single match", comboValue === "Nyxvirali", `got ${comboValue}`);
    await page.fill("[data-nyxvirali-combobox-input]", "a");
    await page.waitForTimeout(100);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const comboValue2 = await page.evaluate(() => document.querySelector("[data-nyxvirali-combobox-input]").value);
    check("combobox ArrowDown + Enter selects highlighted option", comboValue2 === "Bootstrap", `got ${comboValue2}`);

    // modal
    await page.click("[data-nyxvirali-modal-open]");
    await page.waitForTimeout(200);
    const modalState = await page.evaluate(() => {
      const d = document.getElementById("demo-modal");
      const r = d.getBoundingClientRect();
      return { open: d.open, centered: Math.abs((innerWidth - r.right - r.left) / 2) < 40, inViewport: r.top >= 0 && r.bottom <= innerHeight + 1 };
    });
    check("modal opens centered in viewport", modalState.open && modalState.centered && modalState.inViewport, JSON.stringify(modalState));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    const modalClosedByEsc = await page.evaluate(() => !document.getElementById("demo-modal").open);
    check("modal closes on Escape", modalClosedByEsc);
    await page.click("[data-nyxvirali-modal-open]");
    await page.waitForTimeout(200);
    await page.click(".xvrl-modal [data-nyxvirali-modal-close]");
    await page.waitForTimeout(250);
    const modalClosedByBtn = await page.evaluate(() => !document.getElementById("demo-modal").open);
    check("modal closes via close button", modalClosedByBtn);

    // offcanvas (LTR)
    await page.click("[data-nyxvirali-offcanvas-open]");
    await page.waitForTimeout(400);
    const ocLtr = await page.evaluate(() => {
      const el = document.getElementById("demo-offcanvas");
      const r = el.getBoundingClientRect();
      return { open: el.open, leftEdge: r.left, visible: r.left >= -1 && r.left < innerWidth * 0.5 };
    });
    check("offcanvas slides in from left (LTR)", ocLtr.open && ocLtr.visible, JSON.stringify(ocLtr));
    await page.click("[data-nyxvirali-offcanvas-close]");
    await page.waitForTimeout(300);

    // toast
    await page.click("#toast-btn");
    await page.waitForTimeout(200);
    const toastState = await page.evaluate(() => {
      const t = document.querySelector(".xvrl-toast");
      const r = t?.getBoundingClientRect();
      return { exists: Boolean(t), variantClass: t?.className.includes("xvrl-toast--success"), regionRight: r ? innerWidth - r.right < 40 : false, animated: getComputedStyle(t).animationName, accent: getComputedStyle(t).borderLeftWidth };
    });
    check("toast renders top-right with success variant", toastState.exists && toastState.variantClass && toastState.regionRight && toastState.animated === "xvrl-toast-in", JSON.stringify(toastState));
    check("toast success accent border applied", parseFloat(toastState.accent) === 3, `got ${toastState.accent}`);

    // carousel
    const carousel = await page.evaluate(() => {
      const prev = document.querySelector("[data-nyxvirali-carousel-prev]");
      const next = document.querySelector("[data-nyxvirali-carousel-next]");
      const dot = document.querySelector("[data-nyxvirali-carousel-dot]");
      return { prevDisabled: prev.disabled, nextDisabled: next.disabled, activeDot: dot.getAttribute("aria-current") };
    });
    check("carousel prev disabled at start", carousel.prevDisabled === true);
    check("carousel next enabled at start", carousel.nextDisabled === false);
    check("carousel first dot active", carousel.activeDot === "true");
    await page.click("[data-nyxvirali-carousel-next]");
    await page.waitForTimeout(700);
    const carousel2 = await page.evaluate(() => ({ prev: document.querySelector("[data-nyxvirali-carousel-prev]").disabled, dot2: document.querySelectorAll("[data-nyxvirali-carousel-dot]")[1].getAttribute("aria-current") }));
    check("carousel next enables prev + moves active dot", carousel2.prev === false && carousel2.dot2 === "true", JSON.stringify(carousel2));

    // tooltip
    const tooltip = await page.evaluate(() => {
      const btn = document.querySelector("[data-tooltip]");
      const after = getComputedStyle(btn, "::after");
      return { opacity: after.opacity, visible: after.visibility, content: after.content, centered: after.left };
    });
    check("tooltip hidden by default", tooltip.opacity === "0" && tooltip.visible === "hidden", JSON.stringify(tooltip));
    check("tooltip transition covers the translate property", (await page.evaluate(() => getComputedStyle(document.querySelector("[data-tooltip]"), "::after").transitionProperty)).includes("translate"));
    await page.hover("[data-tooltip]");
    await page.waitForTimeout(200);
    const tooltipShown = await page.evaluate(() => {
      const btn = document.querySelector("[data-tooltip]");
      const after = getComputedStyle(btn, "::after");
      return { opacity: after.opacity, visible: after.visibility, translate: after.translate };
    });
    check("tooltip becomes visible on real hover", tooltipShown.opacity === "1" && tooltipShown.visible === "visible", JSON.stringify(tooltipShown));
    await page.mouse.move(10, 10);

    // dark mode (normalized color compare)
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    const dark = await page.evaluate(() => ({
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyText: getComputedStyle(document.body).color,
      selectArrow: getComputedStyle(document.querySelector(".xvrl-select")).backgroundImage.includes("url"),
    }));
    check("dark theme flips surface token (used value)", colorEq(dark.bodyBg, "#0f172a"), `got ${dark.bodyBg}`);
    check("dark theme flips text token (used value)", colorEq(dark.bodyText, "#f1f5f9"), `got ${dark.bodyText}`);
    check("select arrow still visible in dark", dark.selectArrow);

    // RTL section
    await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
    // Dir flip re-anchors every chevron → their 160ms rotate transitions run.
    // Under software rendering (WebKit in this sandbox) the first frame after
    // the style change can be delayed, so a fixed 250ms wait races the
    // transition tail. Poll until every FINITE animation has settled.
    await page.evaluate(() => new Promise((resolve) => {
      const t0 = performance.now();
      const tick = () => {
        const running = document.getAnimations({ subtree: true }).filter((a) => {
          try { return a.playState === "running" && a.effect && a.effect.getTiming().iterations !== Infinity; } catch { return false; }
        });
        if (!running.length || performance.now() - t0 > 8000) resolve(true);
        else setTimeout(tick, 100);
      };
      tick();
    }));
    await page.waitForTimeout(60);
    const rtlChevrons = await page.evaluate(() => {
      const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo).getPropertyValue("rotate");
      return {
        accClosed: cs(".xvrl-accordion details:not([open]) .xvrl-accordion__trigger", "::after"),
        accOpen: cs(".xvrl-accordion details[open] .xvrl-accordion__trigger", "::after"),
        treeClosed: cs('[data-nyxvirali-tree-node][aria-controls="tree-js"]', "::before"),
        treeOpen: cs('.xvrl-tree__node[aria-expanded="true"]', "::before"),
      };
    });
    const deg = (s) => parseFloat(String(s).trim());
    check("RTL accordion closed chevron points down (-45deg)", Math.abs(deg(rtlChevrons.accClosed) + 45) < 0.1, `got ${rtlChevrons.accClosed}`);
    check("RTL accordion open chevron points up (135deg)", Math.abs(deg(rtlChevrons.accOpen) - 135) < 0.1, `got ${rtlChevrons.accOpen}`);
    check("RTL tree closed chevron points left (45deg)", Math.abs(deg(rtlChevrons.treeClosed) - 45) < 0.1, `got ${rtlChevrons.treeClosed}`);
    check("RTL tree open chevron points down (-45deg)", Math.abs(deg(rtlChevrons.treeOpen) + 45) < 0.1, `got ${rtlChevrons.treeOpen}`);
    await page.click("[data-nyxvirali-offcanvas-open]");
    await page.waitForTimeout(400);
    const ocRtl = await page.evaluate(() => {
      const el = document.getElementById("demo-offcanvas");
      const r = el.getBoundingClientRect();
      return { open: el.open, rightEdge: r.right, visible: r.right > innerWidth * 0.5 && r.right <= innerWidth + 1, transform: getComputedStyle(el).transform };
    });
    check("RTL offcanvas opens from the RIGHT and is visible", ocRtl.open && ocRtl.visible, JSON.stringify(ocRtl));
    const rtlSelect = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-select")).backgroundPosition);
    check("RTL select chevron flips to left edge", rtlSelect.split(" ")[0].endsWith("px") && parseFloat(rtlSelect.split(" ")[0]) < 32, `got ${rtlSelect}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    const ocRtlClosed = await page.evaluate(() => !document.getElementById("demo-offcanvas").open);
    check("RTL offcanvas closes on Escape", ocRtlClosed);
    await page.hover("[data-tooltip]");
    await page.waitForTimeout(150);
    const tooltipPos = await page.evaluate(() => getComputedStyle(document.querySelector("[data-tooltip]"), "::after").visibility);
    check("RTL tooltip still resolves", tooltipPos !== "");

    // accordion
    await page.click(".xvrl-accordion details:not([open]) .xvrl-accordion__trigger");
    await page.waitForTimeout(120);
    const acc = await page.evaluate(() => [...document.querySelectorAll(".xvrl-accordion details")].filter((d) => d.open).length);
    check("accordion exclusive open (1 at a time)", acc === 1, `got ${acc}`);

    // tree
    await page.click('[data-nyxvirali-tree-node][aria-controls="tree-js"]');
    await page.waitForTimeout(100);
    const tree = await page.evaluate(() => ({
      expanded: document.querySelector('[data-nyxvirali-tree-node][aria-controls="tree-js"]').getAttribute("aria-expanded"),
      childVisible: !document.getElementById("tree-js").hidden,
    }));
    check("tree node expands children", tree.expanded === "true" && tree.childVisible, JSON.stringify(tree));

    // navbar responsive
    const mobile = await context.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.goto(gallery);
    await mobile.waitForTimeout(250);
    const mob = await mobile.evaluate(() => {
      const c = document.querySelector(".xvrl-container");
      const r = c.getBoundingClientRect();
      const btn = document.querySelector(".xvrl-btn");
      const bs = getComputedStyle(btn);
      return { containerFits: r.left >= 0 && r.right <= innerWidth + 0.5, btnHeight: bs.minHeight, noHorizScroll: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    check("mobile: no horizontal overflow", mob.noHorizScroll, JSON.stringify(mob));
    check("mobile: container fits viewport", mob.containerFits);
    await mobile.close();

    // regression geometry battery
    await page.evaluate(() => document.documentElement.setAttribute("dir", "ltr"));
    const reg = await page.evaluate(() => {
      const cs = (el, prop) => getComputedStyle(el).getPropertyValue(prop);
      const rect = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { w: r.width, h: r.height }; };
      const group = document.createElement("div");
      group.innerHTML = `
        <button class="xvrl-btn xvrl-btn--icon" id="rg-ic-base">+</button>
        <button class="xvrl-btn xvrl-btn--secondary xvrl-btn--sm xvrl-btn--icon" id="rg-ic-sm">+</button>
        <button class="xvrl-btn xvrl-btn--secondary xvrl-btn--lg xvrl-btn--icon" id="rg-ic-lg">+</button>
        <div class="xvrl-input-group" id="rg-ig"><span class="xvrl-input-group__addon">https://</span><input class="xvrl-input" value="x"></div>
        <dialog class="xvrl-offcanvas xvrl-offcanvas--end" id="rg-oc-end"><div class="xvrl-offcanvas__header">End</div></dialog>
        <dialog class="xvrl-offcanvas xvrl-offcanvas--bottom" id="rg-oc-bottom"><div class="xvrl-offcanvas__header">Bottom</div></dialog>
        <ul class="xvrl-nav xvrl-nav--underline" id="rg-nav"><li class="xvrl-nav__item"><a class="xvrl-nav__link" href="#a" aria-current="location">Spied</a></li></ul>
        <div class="xvrl-form-group" id="rg-fg"><label class="xvrl-label" for="rg-in">Label</label><input class="xvrl-input" id="rg-in"><span class="xvrl-hint">Hint</span></div>
        <div class="xvrl-carousel__dots" id="rg-dots"><button class="xvrl-carousel__dot"></button><button class="xvrl-carousel__dot" aria-current="true"></button></div>
        <span class="xvrl-chip" id="rg-chip">x <button class="xvrl-chip__remove">×</button></span>
        <p class="xvrl-truncate" id="rg-truncate" style="max-width: 5rem">a very long line of text that must ellipsize</p>`;
      document.body.append(group);
      const addon = document.querySelector("#rg-ig .xvrl-input-group__addon").getBoundingClientRect();
      const input = document.querySelector("#rg-ig .xvrl-input").getBoundingClientRect();
      // Measure a dot from the controlled fixture, not the live carousel:
      // the live carousel's dot state legitimately depends on runtime scroll
      // history (WebKit resets scroll offsets when document dir changes).
      const dot = document.querySelector("#rg-dots .xvrl-carousel__dot:not([aria-current='true'])");
      const dotBefore = getComputedStyle(dot, "::before");
      const chip = document.querySelector("#rg-chip .xvrl-chip__remove");
      const label = document.querySelector("#rg-fg .xvrl-label");
      const field = document.querySelector("#rg-fg .xvrl-input");
      return {
        iconBase: rect("#rg-ic-base"), iconSm: rect("#rg-ic-sm"), iconLg: rect("#rg-ic-lg"),
        seam: Math.round((input.left - addon.right) * 100) / 100,
        ocEndStart: cs(document.getElementById("rg-oc-end"), "border-inline-start-width"),
        ocEndEnd: cs(document.getElementById("rg-oc-end"), "border-inline-end-width"),
        ocBottomStart: cs(document.getElementById("rg-oc-bottom"), "border-block-start-width"),
        ocBottomEnd: cs(document.getElementById("rg-oc-bottom"), "border-inline-end-width"),
        navCurrentBg: cs(document.querySelector('#rg-nav [aria-current="location"]'), "background-color"),
        navCurrentUnderline: cs(document.querySelector('#rg-nav [aria-current="location"]'), "border-bottom-color"),
        labelToField: Math.round((field.getBoundingClientRect().top - label.getBoundingClientRect().bottom) * 10) / 10,
        dotHit: { w: dot.getBoundingClientRect().width, h: dot.getBoundingClientRect().height, bg: cs(dot, "background-color") },
        dotVisual: { w: dotBefore.width, h: dotBefore.height },
        chipRemove: { w: chip.getBoundingClientRect().width, h: chip.getBoundingClientRect().height, pseudoInset: getComputedStyle(chip, "::before").inset },
        truncate: cs(document.getElementById("rg-truncate"), "text-overflow") + "|" + cs(document.getElementById("rg-truncate"), "overflow") + "|" + cs(document.getElementById("rg-truncate"), "white-space"),
      };
    });
    check("icon button square at base size", Math.abs(reg.iconBase.w - reg.iconBase.h) < 1, JSON.stringify(reg.iconBase));
    check("icon button square at sm size", Math.abs(reg.iconSm.w - reg.iconSm.h) < 1, JSON.stringify(reg.iconSm));
    check("icon button square at lg size", Math.abs(reg.iconLg.w - reg.iconLg.h) < 1, JSON.stringify(reg.iconLg));
    check("input-group children overlap by exactly 1px (no double seam)", reg.seam === -1, `got ${reg.seam}`);
    check("offcanvas--end borders inner edge only", reg.ocEndStart === "1px" && reg.ocEndEnd === "0px", `${reg.ocEndStart}/${reg.ocEndEnd}`);
    check("offcanvas--bottom borders top edge only", reg.ocBottomStart === "1px" && reg.ocBottomEnd === "0px", `${reg.ocBottomStart}/${reg.ocBottomEnd}`);
    check("underline nav aria-current resolves to underline (not pill)", (alphaOf(reg.navCurrentBg) === 0) && (alphaOf(reg.navCurrentUnderline) ?? 1) > 0, JSON.stringify(reg.navCurrentBg));
    check("form-group label spacing is gap-only (6px)", reg.labelToField === 6, `got ${reg.labelToField}`);
    check("carousel dot keeps 32px hit area with transparent button", reg.dotHit.w === 32 && reg.dotHit.h === 32 && alphaOf(reg.dotHit.bg) === 0, JSON.stringify(reg.dotHit));
    check("carousel dot visual marker stays 8px via ::before", reg.dotVisual.w === "8px" && reg.dotVisual.h === "8px", JSON.stringify(reg.dotVisual));
    check("chip remove stays compact with expanded pseudo hit area", reg.chipRemove.w === 20 && reg.chipRemove.h === 20 && reg.chipRemove.pseudoInset.includes("-"), JSON.stringify(reg.chipRemove));
    check("xvrl-truncate helper applies full ellipsis treatment", reg.truncate === "ellipsis|hidden|nowrap", `got ${reg.truncate}`);

    // tabs hover feedback
    await page.hover("#tab-panels-all ~ .xvrl-tabs__tab:not([aria-selected='true']), .xvrl-tabs__tab:not([aria-selected='true'])");
    await page.waitForTimeout(120);
    const tabHover = await page.evaluate(() => {
      const tab = [...document.querySelectorAll(".xvrl-tabs__tab")].find((t) => t.getAttribute("aria-selected") !== "true");
      return getComputedStyle(tab).backgroundColor;
    });
    check("tabs hover feedback on unselected tab", alphaOf(tabHover) !== 0, `got ${tabHover}`);

    // combobox active option
    await page.fill("[data-nyxvirali-combobox-input]", "");
    await page.click("[data-nyxvirali-combobox-input]");
    await page.waitForTimeout(120);
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(80);
    const comboSelected = await page.evaluate(() => {
      const active = document.querySelector("[data-nyxvirali-combobox-input]").getAttribute("aria-activedescendant");
      const option = active ? document.getElementById(active) : null;
      return option ? getComputedStyle(option).backgroundColor : "none";
    });
    check("combobox active option uses primary-subtle highlight", comboSelected !== "none" && alphaOf(comboSelected) !== 0, `got ${comboSelected}`);

    // coarse pointer (engine capability probe first)
    const touch = await browser.newContext(ctxBase({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }));
    const touchPage = await touch.newPage();
    await touchPage.goto(gallery);
    await touchPage.waitForTimeout(250);
    const coarseActive = await touchPage.evaluate(() => matchMedia("(pointer: coarse)").matches);
    if (!coarseActive) {
      skip("touch battery", `${engine} does not flip pointer:coarse via hasTouch — coarse sizing covered by chromium`);
    } else {
      const touchState = await touchPage.evaluate(() => {
        const measure = (sel) => { const el = document.querySelector(sel); const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; };
        const chipRow = document.querySelector(".xvrl-chip");
        return {
          coarse: matchMedia("(pointer: coarse)").matches,
          dot: measure(".xvrl-carousel__dot"),
          dotBefore: getComputedStyle([...document.querySelectorAll(".xvrl-carousel__dot")].find((d) => d.getAttribute("aria-current") !== "true"), "::before").width,
          chipRemove: measure(".xvrl-chip__remove"),
          chipHeight: chipRow ? chipRow.getBoundingClientRect().height : null,
          noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        };
      });
      check("touch: coarse pointer emulation active", touchState.coarse);
      check("touch: dot hit area grows to 44px but marker stays 8px", touchState.dot.w === 44 && touchState.dotBefore === "8px", JSON.stringify({ dot: touchState.dot, marker: touchState.dotBefore }));
      check("touch: chip remove stays 20px (pseudo expands the target)", touchState.chipRemove.w === 20 && touchState.chipRemove.h === 20, JSON.stringify(touchState.chipRemove));
      check("touch: chip row height stays compact", touchState.chipHeight !== null && touchState.chipHeight < 40, `got ${touchState.chipHeight}`);
      check("touch: no horizontal overflow", touchState.noOverflow);
      const touchPinned = await touchPage.evaluate(() => {
        const size = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
        return {
          btn: size(".xvrl-cluster .xvrl-btn"),
          btnSm: size(".xvrl-cluster .xvrl-btn--sm"),
          navLink: size(".xvrl-nav--underline .xvrl-nav__link"),
          pageLink: size('.xvrl-pagination__link[aria-current="page"]'),
          select: size(".xvrl-select:not([multiple])"),
          alertClose: size(".xvrl-alert__close"),
          carouselControl: size("[data-nyxvirali-carousel-prev]"),
        };
      });
      check("touch: buttons reach 44px", touchPinned.btn.h === 44, JSON.stringify(touchPinned.btn));
      check("touch: small buttons reach 44px", touchPinned.btnSm.h === 44, JSON.stringify(touchPinned.btnSm));
      check("touch: nav links reach 44px", touchPinned.navLink.h === 44, JSON.stringify(touchPinned.navLink));
      check("touch: pagination links reach 44px square", touchPinned.pageLink.w === 44 && touchPinned.pageLink.h === 44, JSON.stringify(touchPinned.pageLink));
      check("touch: selects reach 44px", touchPinned.select.h === 44, JSON.stringify(touchPinned.select));
      check("touch: alert close reaches 44px", touchPinned.alertClose.w === 44 && touchPinned.alertClose.h === 44, JSON.stringify(touchPinned.alertClose));
      check("touch: carousel controls reach 44px", touchPinned.carouselControl.w === 44 && touchPinned.carouselControl.h === 44, JSON.stringify(touchPinned.carouselControl));
      const touchIcon = await touchPage.evaluate(() => {
        const b = document.createElement("button");
        b.className = "xvrl-btn xvrl-btn--secondary xvrl-btn--sm xvrl-btn--icon";
        b.textContent = "+";
        document.body.append(b);
        const r = b.getBoundingClientRect();
        b.remove();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      });
      check("touch: icon buttons stay square at 44px", touchIcon.w === 44 && touchIcon.h === 44, JSON.stringify(touchIcon));
    }
    await touch.close();

    // floating label geometry
    const floatRest = await page.evaluate(() => {
      const field = document.querySelector("#f-float");
      const label = document.querySelector('label[for="f-float"]');
      const fr = field.getBoundingClientRect();
      const lr = label.getBoundingClientRect();
      return { fieldTop: fr.top, fieldBottom: fr.bottom, fieldLeft: fr.left, labelTop: lr.top, labelBottom: lr.bottom, labelLeft: lr.left };
    });
    check("floating label rests inside the field", floatRest.labelTop >= floatRest.fieldTop && floatRest.labelBottom <= floatRest.fieldBottom && floatRest.labelLeft >= floatRest.fieldLeft, JSON.stringify(floatRest));
    await page.evaluate(() => { const f = document.querySelector("#f-float"); f.value = "Nyxvirali"; });
    await page.waitForTimeout(350);
    const floatUp = await page.evaluate(() => {
      const field = document.querySelector("#f-float");
      const label = document.querySelector('label[for="f-float"]');
      const fr = field.getBoundingClientRect();
      const lr = label.getBoundingClientRect();
      return { labelBottomFromTop: lr.bottom - fr.top, bandEnd: 22 };
    });
    check("floating label floats above the text zone when filled", floatUp.labelBottomFromTop <= floatUp.bandEnd, JSON.stringify(floatUp));
    await page.evaluate(() => { document.querySelector("#f-float").value = ""; });
    await page.waitForTimeout(350);
    const floatBack = await page.evaluate(() => document.querySelector('label[for="f-float"]').getBoundingClientRect().top);
    check("floating label returns to rest when cleared", Math.abs(floatBack - floatRest.labelTop) < 1, `${floatBack} vs ${floatRest.labelTop}`);

    await context.close();
  }

  // =====================================================================
  // S2. matrix sweep (16 cells)
  // =====================================================================
  {
    const shotsDir = path.join(root, "tests/fixtures/shots", `matrix-${engine}`);
    await mkdir(shotsDir, { recursive: true });
    const CELL_DEFS = [
      { vp: 1280, pointer: "fine" }, { vp: 768, pointer: "fine" }, { vp: 390, pointer: "fine" }, { vp: 390, pointer: "coarse" },
    ];
    const contrastBySel = new Map();
    const clippingBySel = new Map();
    const touchBySel = new Map();
    const spacingAll = new Map();
    let overflowFails = 0;
    let coarseAvailable = null;

    for (const dir of ["ltr", "rtl"]) {
      for (const theme of ["light", "dark"]) {
        for (const def of CELL_DEFS) {
          const co = { viewport: { width: def.vp, height: 900 } };
          if (def.pointer === "coarse") co.hasTouch = true;
          if (def.pointer === "coarse" && engine === "chromium") co.isMobile = true;
          const ctx = await browser.newContext(co);
          const page = await ctx.newPage();
          page.on("pageerror", (e) => pageErrors.push(`s2: ${e.message}`));
          await page.goto(gallery);
          await page.evaluate(({ d, t }) => {
            document.documentElement.setAttribute("dir", d);
            document.documentElement.setAttribute("data-theme", t);
          }, { d: dir, t: theme });
          await page.waitForTimeout(250);

          let touchLens = def.pointer === "coarse";
          if (touchLens) {
            const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
            coarseAvailable = coarse;
            if (!coarse) touchLens = false;
          }
          const res = await page.evaluate(renderAudit, { touch: touchLens, spacing: def.vp === 1280 && dir === "ltr" && theme === "light" });
          const cellName = `${dir}-${theme}-${def.vp}${def.pointer === "coarse" ? "-coarse" : ""}`;
          if (!res.overflow) { overflowFails++; console.log(`  ..  overflow in ${cellName}`); }
          for (const c of res.contrast) {
            const key = `${c.sel}|${c.need}|${c.text}`;
            if (!contrastBySel.has(key)) contrastBySel.set(key, { ...c, cells: [] });
            const entry = contrastBySel.get(key);
            if (!entry.cells.includes(cellName)) entry.cells.push(cellName);
          }
          for (const c of res.clipping) {
            const key = `${c.sel}|${c.sw || c.sh}|${c.text}`;
            if (!clippingBySel.has(key)) clippingBySel.set(key, { ...c, cells: [] });
            const entry = clippingBySel.get(key);
            if (!entry.cells.includes(cellName)) entry.cells.push(cellName);
          }
          for (const t of res.touch) {
            const key = `${t.sel}|${t.w}x${t.h}`;
            if (!touchBySel.has(key)) touchBySel.set(key, { ...t, cells: [] });
            touchBySel.get(key).cells.push(cellName);
          }
          for (const s of res.spacing) if (!spacingAll.has(s.off)) spacingAll.set(s.off, s.sel);
          await page.screenshot({ path: path.join(shotsDir, `${cellName}.png`), fullPage: true });
          await ctx.close();
        }
      }
    }
    check("matrix: no horizontal overflow in any of the 16 cells", overflowFails === 0, `${overflowFails} cells overflow`);
    check("matrix: zero rendered-text contrast violations", contrastBySel.size === 0,
      contrastBySel.size ? JSON.stringify([...contrastBySel.values()].slice(0, 12), null, 1) : "");
    check("matrix: zero unintentional clipping violations", clippingBySel.size === 0,
      clippingBySel.size ? JSON.stringify([...clippingBySel.values()].slice(0, 8), null, 1) : "");
    if (coarseAvailable === false) skip("matrix: touch-target lens on coarse cells", "pointer:coarse not emulatable on this engine");
    else check("matrix: zero touch-target violations on coarse cells", touchBySel.size === 0,
      touchBySel.size ? JSON.stringify([...touchBySel.values()].slice(0, 8), null, 1) : "");
    check("matrix: spacing values stay on the 2px sub-grid", spacingAll.size === 0,
      spacingAll.size ? JSON.stringify([...spacingAll.entries()].slice(0, 12), null, 1) : "");
  }

  // =====================================================================
  // S3. focus walk
  // =====================================================================
  for (const [dir, theme] of [["ltr", "light"], ["rtl", "light"], ["ltr", "dark"], ["rtl", "dark"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${base}/tests/fixtures/matrix-focus.html`);
    await page.evaluate(({ d, t }) => {
      document.documentElement.setAttribute("dir", d);
      document.documentElement.setAttribute("data-theme", t);
    }, { d: dir, t: theme });
    await page.waitForTimeout(200);
    const focusables = await page.evaluate(() => [...document.querySelectorAll("#f01, #f02, #f03, #f04, #f05, #f06, #f07, #f08, #f09, #f10, #f11, #f12, #f13, #f14, #f15, #f16, #f17, #f18, #f19, #f20")].length);
    const missing = [];
    for (let i = 0; i < focusables; i++) {
      await page.keyboard.press("Tab");
      await page.waitForTimeout(30);
      const state = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || !el.id) return { id: null };
        const cs = getComputedStyle(el);
        return { id: el.id, outline: `${cs.outlineStyle} ${cs.outlineWidth}`, shadow: cs.boxShadow, borderW: cs.borderTopWidth, borderColor: cs.borderTopColor };
      });
      if (!state.id) { missing.push("focus escaped document"); continue; }
      const outlined = state.outline.startsWith("solid") && parseFloat(state.outline.split(" ")[1]) >= 1;
      const ringed = state.shadow && state.shadow !== "none";
      if (!outlined && !ringed) missing.push(`${state.id} (outline=${state.outline}, shadow=${state.shadow})`);
    }
    check(`focus walk ${dir}/${theme}: every focusable shows a visible indicator`, missing.length === 0, missing.join("; "));
    await ctx.close();
  }

  // =====================================================================
  // S4. reduced motion
  // =====================================================================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(gallery);
    await page.waitForTimeout(200);
    const rm = await page.evaluate(() => {
      const spin = getComputedStyle(document.querySelector(".xvrl-spinner"));
      const acc = getComputedStyle(document.querySelector(".xvrl-accordion__trigger"), "::after");
      const dot = getComputedStyle(document.querySelector(".xvrl-carousel__dot"), "::before");
      return { spinnerAnim: spin.animationName, accTransition: acc.transitionDuration, dotTransition: dot.transitionDuration };
    });
    check("reduced motion: spinner animation stops", rm.spinnerAnim === "none", `got ${rm.spinnerAnim}`);
    check("reduced motion: accordion chevron transition collapses", rm.accTransition === "0s", `got ${rm.accTransition}`);
    check("reduced motion: carousel dot transition collapses", rm.dotTransition === "0s", `got ${rm.dotTransition}`);
    await page.click("#toast-btn");
    await page.waitForTimeout(150);
    const toastAnim = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-toast")).animationName);
    check("reduced motion: toast entrance animation stops", toastAnim === "none", `got ${toastAnim}`);
    await ctx.close();
  }

  // =====================================================================
  // S5. print media
  // =====================================================================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.setContent(`<!DOCTYPE html><html><head>
<meta charset="utf-8"><link rel="stylesheet" href="${base}/dist/nyxvirali.css">
</head><body>
<nav id="p-nav" class="xvrl-navbar"><a href="#" class="xvrl-nav__link">x</a></nav>
<dialog id="p-dlg" class="xvrl-modal" open><div class="xvrl-modal__box">y</div></dialog>
<div id="p-noprint" class="xvrl-no-print">hidden in print</div>
<p id="p-para">Read <a id="p-link" href="https://example.com/page">the docs</a> now.</p>
</body></html>`);
    await page.emulateMedia({ media: "print" });
    await page.waitForTimeout(200);
    const print = await page.evaluate(() => ({
      nav: getComputedStyle(document.getElementById("p-nav")).display,
      dialog: getComputedStyle(document.getElementById("p-dlg")).display,
      noPrint: getComputedStyle(document.getElementById("p-noprint")).display,
      linkAfter: getComputedStyle(document.getElementById("p-link"), "::after").content,
      bodyColor: getComputedStyle(document.body).color,
      bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    check("print: nav suppressed", print.nav === "none", `got ${print.nav}`);
    check("print: dialog suppressed", print.dialog === "none", `got ${print.dialog}`);
    check("print: .xvrl-no-print suppressed", print.noPrint === "none", `got ${print.noPrint}`);
    // Computed `content` keeps the attr() token on Gecko/WebKit (substituted
    // at used-value time) while Blink eagerly serializes the URL.
    const linkOk = print.linkAfter.includes("https://example.com/page") || print.linkAfter.includes("attr(href)");
    check("print: external links append their URL (computed content)", linkOk, `got ${print.linkAfter}`);
    // Pixel-level rendering proof — engine-neutral, serialization-free: the
    // region must change when the ::after rule is switched off.
    const linkRect = await page.evaluate(() => {
      const r = document.getElementById("p-link").getBoundingClientRect();
      return { x: Math.max(0, Math.floor(r.left) - 4), y: Math.max(0, Math.floor(r.top) - 4), width: Math.ceil(r.width) + 300, height: Math.ceil(r.height) + 8 };
    });
    const withAttr = await page.screenshot({ clip: linkRect });
    await page.evaluate(() => {
      const st = document.createElement("style");
      st.id = "px-off";
      st.textContent = '@media print { #p-link::after { content: none !important; } }';
      document.head.append(st);
    });
    await page.waitForTimeout(100);
    const withoutAttr = await page.screenshot({ clip: linkRect });
    check("print: appended URL actually renders (pixel diff)", !withAttr.equals(withoutAttr), "screenshots identical — ::after content not painted");
    await page.evaluate(() => document.getElementById("px-off").remove());
    check("print: ink-friendly palette (black on white)", colorEq(print.bodyColor, "#000") && colorEq(print.bodyBg, "#fff"), `${print.bodyColor} on ${print.bodyBg}`);
    await ctx.close();
  }

  // =====================================================================
  // S6. forced colors (probe; n/a when the engine cannot emulate)
  // =====================================================================
  {
    let ctx;
    try {
      ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, forcedColors: "active" });
    } catch (e) {
      skip("forced colors battery", `${engine} context option rejected: ${String(e).split("\n")[0]}`);
      ctx = null;
    }
    if (ctx) {
      const page = await ctx.newPage();
      await page.goto(gallery);
      await page.waitForTimeout(250);
      const fc = await page.evaluate(() => {
        const btn = document.querySelector(".xvrl-btn");
        const sel = document.querySelector(".xvrl-select");
        const progress = document.querySelector(".xvrl-progress > span");
        const badge = document.querySelector(".xvrl-badge--success");
        return {
          forced: matchMedia("(forced-colors: active)").matches,
          btnBorder: getComputedStyle(btn).borderTopWidth,
          selBorder: getComputedStyle(sel).borderTopWidth,
          progressFill: progress ? getComputedStyle(progress).backgroundColor + "/" + getComputedStyle(progress).borderTopWidth : "missing",
          badgeBox: getComputedStyle(badge).borderTopWidth,
        };
      });
      if (!fc.forced) {
        skip("forced colors battery", `${engine} does not emulate forced-colors via context option`);
        notes.push(`forced-colors: progressFill=${fc.progressFill} badgeBox=${fc.badgeBox} (emulation off)`);
      } else {
        check("forced colors: emulation active", fc.forced);
        check("forced colors: button keeps a boundary", parseFloat(fc.btnBorder) > 0, `got ${fc.btnBorder}`);
        check("forced colors: select keeps a boundary", parseFloat(fc.selBorder) > 0, `got ${fc.selBorder}`);
        notes.push(`forced-colors: progressFill=${fc.progressFill} badgeBox=${fc.badgeBox}`);
      }
      await ctx.close();
    }
  }

  // =====================================================================
  // S7. 200% text zoom
  // =====================================================================
  for (const dir of ["ltr", "rtl"]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(gallery);
    await page.evaluate((d) => document.documentElement.setAttribute("dir", d), dir);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await page.waitForTimeout(250);
    const zoom = await page.evaluate(renderAudit, { touch: false, spacing: false });
    check(`200% text zoom ${dir}: no horizontal overflow`, zoom.overflow);
    check(`200% text zoom ${dir}: no new clipping`, zoom.clipping.length === 0, JSON.stringify(zoom.clipping.slice(0, 4)));
    await ctx.close();
  }

  // =====================================================================
  // S8. extension packages
  // =====================================================================
  for (const [dir, theme] of [["ltr", "light"], ["rtl", "dark"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${base}/tests/fixtures/matrix-packages.html`);
    await page.evaluate(({ d, t }) => {
      document.documentElement.setAttribute("dir", d);
      document.documentElement.setAttribute("data-theme", t);
    }, { d: dir, t: theme });
    await page.waitForTimeout(200);
    const pk = await page.evaluate(() => {
      const cs = (sel, prop) => getComputedStyle(document.querySelector(sel)).getPropertyValue(prop);
      return {
        h1Weight: cs("#prose-h1", "font-weight"),
        proseWidth: cs("#prose-section", "max-width"),
        linkUnderline: cs("#prose-link", "text-decoration-line"),
        codeBg: cs("#prose-code", "background-color"),
        resetInputBorder: cs("#pr-in", "border-top-width"),
        resetLabelMargin: cs("#pr-label", "margin-bottom"),
        resetFocusRing: (() => { const el = document.querySelector("#pr-in"); el.focus(); return getComputedStyle(el).boxShadow; })(),
      };
    });
    check(`packages ${dir}/${theme}: prose heading weight is a portable step`, pk.h1Weight === "700" || pk.h1Weight === "600", `got ${pk.h1Weight}`);
    check(`packages ${dir}/${theme}: prose measure capped (~68ch)`, pk.proseWidth.includes("ch") || parseFloat(pk.proseWidth) > 600, `got ${pk.proseWidth}`);
    check(`packages ${dir}/${theme}: prose links underlined`, pk.linkUnderline.includes("underline"), `got ${pk.linkUnderline}`);
    check(`packages ${dir}/${theme}: form-reset inputs bordered`, parseFloat(pk.resetInputBorder) > 0, `got ${pk.resetInputBorder}`);
    check(`packages ${dir}/${theme}: form-reset focus ring visible`, pk.resetFocusRing !== "none", `got ${pk.resetFocusRing}`);
    await page.evaluate(() => { document.getElementById("cq-box").style.width = "300px"; });
    await page.waitForTimeout(150);
    const narrow = await page.evaluate(() => ({
      hide: getComputedStyle(document.getElementById("cq-hide")).display,
      flex: getComputedStyle(document.getElementById("cq-flex")).display,
    }));
    await page.evaluate(() => { document.getElementById("cq-box").style.width = "700px"; });
    await page.waitForTimeout(150);
    const wide = await page.evaluate(() => ({
      hide: getComputedStyle(document.getElementById("cq-hide")).display,
      flex: getComputedStyle(document.getElementById("cq-flex")).display,
    }));
    check(`packages ${dir}/${theme}: cq hides at container>=sm, shows when narrow`, narrow.hide !== "none" && wide.hide === "none", `narrow=${narrow.hide} wide=${wide.hide}`);
    check(`packages ${dir}/${theme}: cq flex applies at container>=30rem`, narrow.flex !== "flex" && wide.flex === "flex", `narrow=${narrow.flex} wide=${wide.flex}`);
    const pkgAudit = await page.evaluate(renderAudit, { touch: false, spacing: false });
    check(`packages ${dir}/${theme}: zero rendered contrast violations`, pkgAudit.contrast.length === 0, JSON.stringify(pkgAudit.contrast.slice(0, 6), null, 1));
    await ctx.close();
  }

  await browser.close();
  console.log(`\n[${engine}] ${pass} passed, ${fail} failed, ${na} n/a`);
  if (notes.length) { console.log(`[${engine}] notes:`); for (const n of notes) console.log(`  - ${n}`); }
  grand.push({ engine, pass, fail, na, pageErrors });
}

for (const engine of ENGINES) await runEngine(engine);

console.log("\n=================== CROSS-ENGINE SUMMARY ===================");
let tp = 0, tf = 0, tn = 0, tpe = 0;
for (const g of grand) {
  console.log(`${g.engine.padEnd(10)} ${g.pass} passed, ${g.fail} failed, ${g.na} n/a${g.pageErrors.length ? `, PAGE ERRORS: ${g.pageErrors.length}` : ""}`);
  tp += g.pass; tf += g.fail; tn += g.na; tpe += g.pageErrors.length;
  if (g.pageErrors.length) for (const e of g.pageErrors) console.log(`   [${g.engine}] ${e}`);
}
console.log(`total: ${tp} passed, ${tf} failed, ${tn} n/a, ${tpe} page errors`);
const skippedEngines = grand.filter((g) => g.skipped);
if (skippedEngines.length) {
  console.log(`engines skipped (browser unavailable): ${skippedEngines.map((g) => g.engine).join(", ")}`);
  if (!allowSkip) {
    console.log("FAIL: engine coverage incomplete — pass --allow-skip to permit skips in dev environments.");
  }
}
await server.close();
process.exit(tf === 0 && tpe === 0 && (allowSkip || skippedEngines.length === 0) ? 0 : 1);
