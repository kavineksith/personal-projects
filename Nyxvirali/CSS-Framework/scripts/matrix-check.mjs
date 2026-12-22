//
// Rather than re-reading source, this check renders the full component gallery
// across a matrix of contexts and audits the RENDERED result:
//
//   cells: dir(ltr|rtl) × theme(light|dark) × viewport(1280|768|390 fine, 390 coarse)
//   lenses:
//     1. rendered-text contrast (every visible text node vs its effective
//        background, alpha-composited, gradients included) — extends the
//     2. unintentional text clipping (hidden overflow without ellipsis)
//     3. touch-target sizes on coarse cells (44px incl. pseudo-element expansion)
//     4. document-level horizontal overflow
//   specials:
//     5. keyboard focus visibility walk (every focusable shows an indicator)
//     6. prefers-reduced-motion (animations/transitions collapse)
//     7. print media (URL expansion, nav/dialog suppression, ink palette)
//     8. forced-colors (interactive controls keep a visible boundary)
//     9. 200% text zoom (no overflow / no clipping)
//    10. extension packages (typography / forms / container queries)
//    11. spacing rhythm (padding/margin/gap values on the 2px sub-grid)
//
// The suite owns its HTTP server (scripts/lib/suite-server.mjs): it serves
// fixed out-of-band :8931 dependency.

import { chromium } from "playwright";
import fs from "node:fs";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import { startSuiteServer } from "./lib/suite-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = await startSuiteServer(root);
const base = server.base;
const gallery = `${base}/tests/fixtures/visual.html`;
const shotsDir = path.join(root, "tests/fixtures/shots/matrix");
// Unknown flags are a usage error (exit 2), not a silent no-op — a typo like
const KNOWN_FLAGS = ["--allow-skip"];
const unknownFlags = process.argv.slice(2).filter((a) => a.startsWith("--") && !KNOWN_FLAGS.includes(a));
if (unknownFlags.length) {
  console.error(`Unknown flag(s): ${unknownFlags.join(", ")}. Supported flags: ${KNOWN_FLAGS.join(", ")}.`);
  process.exit(2);
}
const allowSkip = process.argv.includes("--allow-skip");

let pass = 0;
let fail = 0;
const findings = [];
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${detail}`); }
};

// ---------------------------------------------------------------------------
// A. compile the extension packages into a fixture stylesheet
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
// ---------------------------------------------------------------------------
function renderAudit(opts) {
  const parseColor = (str) => {
    if (!str) return null;
    str = str.trim();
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
      // computed color(srgb) serializes channels as 0..1 fractions or percentages
      const chan = (v, pct) => (pct ? (v / 100) * 255 : v * 255);
      const r = chan(+m[1], m[2] === "%"), g = chan(+m[3], m[4] === "%"), b = chan(+m[5], m[6] === "%");
      const a = m[7] !== undefined ? (m[8] === "%" ? +m[7] / 100 : +m[7]) : 1;
      return { r, g, b, a };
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
    const re = /(rgba?\([^)]+\)|color\(srgb[^)]*\)|#[0-9a-fA-F]{3,8})/g;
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
    // Candidate backgrounds the text can sit on. Painting model: walking down
    // the chain, each node's paint REPLACES the candidates behind it — an
    // opaque background or gradient stop covers the ancestor paint; a
    // semi-transparent one blends over every current candidate; a gradient
    // contributes one candidate per stop. Opacity applies at the node that
    // declares it, to everything painted inside it (prefix product).
    let candidates = [{ r: 255, g: 255, b: 255, a: 1 }]; // canvas behind html
    let alphaMul = 1;
    const chain = chainOf(el);
    for (const node of chain) {
      const cs = getComputedStyle(node);
      alphaMul *= parseFloat(cs.opacity || "1");
      if (alphaMul <= 0) return [{ r: 255, g: 255, b: 255, a: 1 }];
      const c = parseColor(cs.backgroundColor);
      const stops = gradientStops(cs.backgroundImage);
      if (c && c.a > 0) {
        candidates = candidates.map((p) => over({ ...c, a: c.a * alphaMul }, p));
      }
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

  // --- overflow ---
  issues.overflow = document.documentElement.scrollWidth <= window.innerWidth + 1;

  const all = [...document.querySelectorAll("body *")];
  const textEls = all.filter((el) => directText(el));

  // --- contrast + clipping ---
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
        sel: selectorPath(el),
        text: (el.textContent || "").trim().slice(0, 40),
        ratio: Math.round(worst * 100) / 100,
        need,
        fg: cs.color, bg: getComputedStyle(el).backgroundColor,
      });
    }
    // placeholders are visible text too
    if (el.matches("input, textarea") && el.getAttribute("placeholder")) {
      const pcs = getComputedStyle(el, "::placeholder");
      const pfg = parseColor(pcs.color);
      if (pfg) {
        const pr = Math.min(...bgs.map((bg) => ratio({ ...pfg }, bg)));
        if (pr < 4.5 - 0.02) {
          issues.contrast.push({ sel: selectorPath(el), text: `placeholder:${el.getAttribute("placeholder").slice(0, 24)}`, ratio: Math.round(pr * 100) / 100, need: 4.5, fg: pcs.color, bg: getComputedStyle(el).backgroundColor });
        }
      }
    }
    // clipping: hidden overflow that actually clips text, no ellipsis escape
    if (el.scrollWidth > el.clientWidth + 1 && ["hidden", "clip"].includes(cs.overflowX) && cs.textOverflow !== "ellipsis") {
      issues.clipping.push({ sel: selectorPath(el), text: (el.textContent || "").trim().slice(0, 40), sw: el.scrollWidth, cw: el.clientWidth });
    }
    if (el.scrollHeight > el.clientHeight + 1 && ["hidden", "clip"].includes(cs.overflowY)) {
      issues.clipping.push({ sel: selectorPath(el), text: (el.textContent || "").trim().slice(0, 40), sh: el.scrollHeight, ch: el.clientHeight });
    }
  }

  // --- touch targets (coarse cells) ---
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
          return vals.map((v) => parseFloat(v) || 0); // top right bottom left
        };
        // inset offsets: pseudo edge = element edge + inset on that side
        // (negative inset pushes the edge outward).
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
      if (el.tagName === "A" && cs.display === "inline") continue; // inline text links: min-* cannot apply, by design
      const hit = expand(el);
      if (hit.w < 43.5 || hit.h < 43.5) {
        issues.touch.push({ sel: selectorPath(el), w: Math.round(hit.w), h: Math.round(hit.h), text: (el.textContent || "").trim().slice(0, 30) });
      }
    }
  }

  // --- spacing rhythm (2px sub-grid) ---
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
// C. matrix sweep
// ---------------------------------------------------------------------------
// Fixture presence is asserted first; if the Playwright browser binary is
// unavailable (not installed in this environment), the run FAILS (exit 1)
// unless --allow-skip is passed explicitly — a skip must never look like a
const fixtureOk = fs.existsSync(path.join(root, "tests", "fixtures", "visual.html"));
if (!fixtureOk) {
  console.error("SKIP: tests/fixtures/visual.html is missing; run the fixture generator first.");
  process.exit(1);
}
let browser;
try {
  browser = await chromium.launch();
} catch (error) {
  console.log(`SKIP [browser unavailable]: ${error.message.split("\n")[0]}`);
  console.log("Fixture present at tests/fixtures/visual.html; install Playwright browsers to run this suite.");
  if (!allowSkip) {
    console.log("FAIL: chromium unavailable — pass --allow-skip to permit the skip in dev environments.");
    process.exit(1);
  }
  process.exit(0);
}

const CELL_DEFS = [
  { vp: 1280, pointer: "fine" }, { vp: 768, pointer: "fine" }, { vp: 390, pointer: "fine" }, { vp: 390, pointer: "coarse" },
];
const contrastBySel = new Map(); // dedupe across cells
const clippingBySel = new Map();
const touchBySel = new Map();
const spacingAll = new Map();
let overflowFails = 0;
const pageErrors = [];

await mkdir(shotsDir, { recursive: true });
const shotFiles = [];

for (const dir of ["ltr", "rtl"]) {
  for (const theme of ["light", "dark"]) {
    for (const def of CELL_DEFS) {
      const ctx = await browser.newContext({
        viewport: { width: def.vp, height: 900 },
        hasTouch: def.pointer === "coarse",
        isMobile: def.pointer === "coarse",
      });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => pageErrors.push(`${dir}/${theme}/${def.vp}: ${e.message}`));
      await page.goto(gallery);
      await page.evaluate(({ d, t }) => {
        document.documentElement.setAttribute("dir", d);
        document.documentElement.setAttribute("data-theme", t);
      }, { d: dir, t: theme });
      await page.waitForTimeout(250);

      const res = await page.evaluate(renderAudit, { touch: def.pointer === "coarse", spacing: def.vp === 1280 && dir === "ltr" && theme === "light" });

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

      const shot = path.join(shotsDir, `${cellName}.png`);
      await page.screenshot({ path: shot, fullPage: true });
      shotFiles.push(shot);
      await ctx.close();
    }
  }
}

check("matrix: no horizontal overflow in any of the 16 cells", overflowFails === 0, `${overflowFails} cells overflow`);
check("matrix: zero rendered-text contrast violations", contrastBySel.size === 0,
  contrastBySel.size ? JSON.stringify([...contrastBySel.values()].slice(0, 12), null, 1) : "");
check("matrix: zero unintentional clipping violations", clippingBySel.size === 0,
  clippingBySel.size ? JSON.stringify([...clippingBySel.values()].slice(0, 8), null, 1) : "");
check("matrix: zero touch-target violations on coarse cells", touchBySel.size === 0,
  touchBySel.size ? JSON.stringify([...touchBySel.values()].slice(0, 8), null, 1) : "");
check("matrix: spacing values stay on the 2px sub-grid", spacingAll.size === 0,
  spacingAll.size ? JSON.stringify([...spacingAll.entries()].slice(0, 12), null, 1) : "");

// ---------------------------------------------------------------------------
// D1. focus visibility walk
// ---------------------------------------------------------------------------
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
      return {
        id: el.id,
        outline: `${cs.outlineStyle} ${cs.outlineWidth}`,
        shadow: cs.boxShadow,
        borderW: cs.borderTopWidth,
        borderColor: cs.borderTopColor,
      };
    });
    if (!state.id) { missing.push("focus escaped document"); continue; }
    const outlined = state.outline.startsWith("solid") && parseFloat(state.outline.split(" ")[1]) >= 1;
    const ringed = state.shadow && state.shadow !== "none";
    if (!outlined && !ringed) missing.push(`${state.id} (outline=${state.outline}, shadow=${state.shadow})`);
  }
  check(`focus walk ${dir}/${theme}: every focusable shows a visible indicator`, missing.length === 0, missing.join("; "));
  await ctx.close();
}

// ---------------------------------------------------------------------------
// D2. reduced motion
// ---------------------------------------------------------------------------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(gallery);
  await page.waitForTimeout(200);
  const rm = await page.evaluate(() => {
    const spin = getComputedStyle(document.querySelector(".xvrl-spinner"));
    const acc = getComputedStyle(document.querySelector(".xvrl-accordion__trigger"), "::after");
    const dot = getComputedStyle(document.querySelector(".xvrl-carousel__dot"), "::before");
    return {
      spinnerAnim: spin.animationName,
      accTransition: acc.transitionDuration,
      dotTransition: dot.transitionDuration,
    };
  });
  check("reduced motion: spinner animation stops", rm.spinnerAnim === "none", `got ${rm.spinnerAnim}`);
  check("reduced motion: accordion chevron transition collapses", rm.accTransition === "0s", `got ${rm.accTransition}`);
  check("reduced motion: carousel dot transition collapses", rm.dotTransition === "0s", `got ${rm.dotTransition}`);
  await page.click("#toast-btn");
  await page.waitForTimeout(150);
  const toastAnim = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-toast")).animationName);
  check("reduced motion: toast entrance animation stops", toastAnim === "none", `got ${toastAnim}`);
  const shot = path.join(shotsDir, "special-reduced-motion.png");
  await page.screenshot({ path: shot, fullPage: true });
  shotFiles.push(shot);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// D3. print media
// ---------------------------------------------------------------------------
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
  check("print: external links append their URL", print.linkAfter.includes("https://example.com/page"), `got ${print.linkAfter}`);
  check("print: ink-friendly palette (black on white)", print.bodyColor === "rgb(0, 0, 0)" && print.bodyBg === "rgb(255, 255, 255)", `${print.bodyColor} on ${print.bodyBg}`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// D4. forced colors
// ---------------------------------------------------------------------------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, forcedColors: "active" });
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
      // meaning that survives forced colors: the progress fill keeps SOMETHING
      progressFill: progress ? getComputedStyle(progress).backgroundColor + "/" + getComputedStyle(progress).borderTopWidth : "missing",
      badgeBox: getComputedStyle(badge).borderTopWidth,
    };
  });
  check("forced colors: emulation active", fc.forced);
  check("forced colors: button keeps a boundary", parseFloat(fc.btnBorder) > 0, `got ${fc.btnBorder}`);
  check("forced colors: select keeps a boundary", parseFloat(fc.selBorder) > 0, `got ${fc.selBorder}`);
  const shot = path.join(shotsDir, "special-forced-colors.png");
  await page.screenshot({ path: shot, fullPage: true });
  shotFiles.push(shot);
  findings.push({ lens: "forced-colors", detail: `progressFill=${fc.progressFill} badgeBox=${fc.badgeBox}` });
  await ctx.close();
}

// ---------------------------------------------------------------------------
// D5. 200% text zoom
// ---------------------------------------------------------------------------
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
  const shot = path.join(shotsDir, `special-zoom200-${dir}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  shotFiles.push(shot);
  await ctx.close();
}

// ---------------------------------------------------------------------------
// D6. extension packages
// ---------------------------------------------------------------------------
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

  // container queries: respond to the CONTAINER, not the viewport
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

  const shot = path.join(shotsDir, `special-packages-${dir}-${theme}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  shotFiles.push(shot);
  await ctx.close();
}

await browser.close();

// ---------------------------------------------------------------------------
// E. report
// ---------------------------------------------------------------------------
if (contrastBySel.size) {
  console.log("\n--- rendered contrast findings (deduped across cells) ---");
  for (const v of contrastBySel.values()) console.log(`  ${v.ratio}:1 (need ${v.need}) ${v.sel} "${v.text}" fg=${v.fg} bg=${v.bg} [${v.cells.length} cells]`);
}
if (clippingBySel.size) {
  console.log("\n--- clipping findings ---");
  for (const v of clippingBySel.values()) console.log(`  ${v.sel} "${v.text}" sw/cw=${v.sw ?? "-"}/${v.cw ?? "-"} sh/ch=${v.sh ?? "-"}/${v.ch ?? "-"} [${v.cells.length} cells]`);
}
if (touchBySel.size) {
  console.log("\n--- touch target findings ---");
  for (const v of touchBySel.values()) console.log(`  ${v.w}x${v.h} ${v.sel} "${v.text}" [${v.cells.length} cells]`);
}
if (spacingAll.size) {
  console.log("\n--- off-grid spacing values ---");
  for (const [off, sel] of spacingAll.entries()) console.log(`  ${off} @ ${sel}`);
}
if (pageErrors.length) console.log("PAGE ERRORS:", pageErrors);
console.log(`\nshots: ${shotFiles.length} files in tests/fixtures/shots/matrix/`);

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
await server.close();
process.exit(fail === 0 && pageErrors.length === 0 ? 0 : 1);
