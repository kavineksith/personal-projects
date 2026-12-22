import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startSuiteServer } from "./lib/suite-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The suite owns its HTTP server: it serves THIS tree on an OS-assigned
// could silently serve a different checkout).
const server = await startSuiteServer(root);
const url = `${server.base}/tests/fixtures/visual.html`;
// Unknown flags are a usage error (exit 2), not a silent no-op — a typo like
const KNOWN_FLAGS = ["--allow-skip"];
const unknownFlags = process.argv.slice(2).filter((a) => a.startsWith("--") && !KNOWN_FLAGS.includes(a));
if (unknownFlags.length) {
  console.error(`Unknown flag(s): ${unknownFlags.join(", ")}. Supported flags: ${KNOWN_FLAGS.join(", ")}.`);
  process.exit(2);
}
const allowSkip = process.argv.includes("--allow-skip");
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

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url);
await page.waitForTimeout(300);

let pass = 0;
let fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${detail}`); }
};

// ---------- computed styles ----------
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
    spacingMd: getComputedStyle(document.documentElement).getPropertyValue("--xvrl-fs-base"),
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
const hoverBg = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-table--striped tbody tr:nth-child(2)")).backgroundColor);
check("striped row hover feedback (changes to sunken)", hoverBg !== styles.stripedEven, `${styles.stripedEven} -> ${hoverBg}`);
check("tabs overlap container border by 1px", styles.tabMargin === "-1px", `got ${styles.tabMargin}`);
check("chip start padding > end padding", parseFloat(styles.chipPadStart) > parseFloat(styles.chipPadEnd), `${styles.chipPadStart} / ${styles.chipPadEnd}`);
check("spinner animates", styles.spinnerAnim === "xvrl-spin", `got ${styles.spinnerAnim}`);

// ---------- responsive grid ----------
const grid2 = await page.evaluate(() => {
  const row = document.querySelector(".xvrl-row--md-2");
  const kids = [...row.children].map((c) => c.getBoundingClientRect());
  const rr = row.getBoundingClientRect();
  const varValue = getComputedStyle(row).getPropertyValue("--xvrl-grid-cols").trim();
  return {
    varValue,
    sideBySide: kids.length === 2 && Math.abs(kids[0].top - kids[1].top) < 2,
    equalWidth: kids.length === 2 && Math.abs(kids[0].width - kids[1].width) < 2,
    fill: kids.length === 2 && kids[0].width + kids[1].width + 30 > rr.width - 4,
  };
});
check("row--md-2 resolves --xvrl-grid-cols: 2", grid2.varValue === "2", `got ${grid2.varValue}`);
check("row--md-2 children sit side by side, equal width", grid2.sideBySide && grid2.equalWidth && grid2.fill, JSON.stringify(grid2));
const trackCount = await page.evaluate(() => getComputedStyle(document.querySelector(".xvrl-row:not(.xvrl-row--tight):not(.xvrl-row--md-2)")).gridTemplateColumns.split(" ").length);
check("default row yields 12 tracks", trackCount === 12, `got ${trackCount}`);

// ---------- tabs keyboard ----------
await page.focus('[data-nyxvirali-tab][aria-selected="true"]');
await page.keyboard.press("ArrowRight");
const secondSelected = await page.evaluate(() => document.querySelectorAll('[data-nyxvirali-tab]')[1].getAttribute("aria-selected"));
check("tabs ArrowRight moves selection", secondSelected === "true", `got ${secondSelected}`);
const panelVisible = await page.evaluate(() => !document.getElementById("tab-panels-forms").hidden);
check("tabs panel visibility follows selection", panelVisible);

// ---------- dropdown ----------
await page.click("[data-nyxvirali-dropdown-trigger]");
await page.waitForTimeout(150);
const ddState = await page.evaluate(() => {
  const menu = document.querySelector("[data-nyxvirali-dropdown-menu]");
  const r = menu.getBoundingClientRect();
  const trigger = document.querySelector("[data-nyxvirali-dropdown-trigger]").getBoundingClientRect();
  return { hidden: menu.hidden, below: r.top >= trigger.bottom, withinViewport: r.left >= 0 && r.right <= innerWidth, expanded: document.querySelector("[data-nyxvirali-dropdown-trigger]").getAttribute("aria-expanded") };
});
check("dropdown opens below trigger", ddState.below && !ddState.hidden);
check("dropdown stays inside viewport", ddState.withinViewport, JSON.stringify(ddState));
check("dropdown aria-expanded set", ddState.expanded === "true");
await page.keyboard.press("Escape");
const ddClosed = await page.evaluate(() => document.querySelector("[data-nyxvirali-dropdown-menu]").hidden);
check("dropdown Escape closes", ddClosed);

// ---------- combobox ----------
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

// ---------- modal ----------
await page.click("[data-nyxvirali-modal-open]");
await page.waitForTimeout(200);
const modalState = await page.evaluate(() => {
  const d = document.getElementById("demo-modal");
  const r = d.getBoundingClientRect();
  return { open: d.open, centered: Math.abs((innerWidth - r.right - r.left) / 2) < 40, inViewport: r.top >= 0 && r.bottom <= innerHeight + 1 };
});
check("modal opens centered in viewport", modalState.open && modalState.centered && modalState.inViewport, JSON.stringify(modalState));
// Trusted Escape keystroke (focus is inside the dialog after showModal)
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

// ---------- offcanvas (LTR) ----------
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

// ---------- toast ----------
await page.click("#toast-btn");
await page.waitForTimeout(200);
const toastState = await page.evaluate(() => {
  const t = document.querySelector(".xvrl-toast");
  const r = t?.getBoundingClientRect();
  return { exists: Boolean(t), variantClass: t?.className.includes("xvrl-toast--success"), regionRight: r ? innerWidth - r.right < 40 : false, animated: getComputedStyle(t).animationName, accent: getComputedStyle(t).borderLeftWidth };
});
check("toast renders top-right with success variant", toastState.exists && toastState.variantClass && toastState.regionRight && toastState.animated === "xvrl-toast-in", JSON.stringify(toastState));
check("toast success accent border applied", parseFloat(toastState.accent) === 3, `got ${toastState.accent}`);

// ---------- carousel ----------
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

// ---------- tooltip ----------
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
  const bs = btn.getBoundingClientRect();
  const rect = { left: bs.left, width: bs.width };
  return { opacity: after.opacity, visible: after.visibility, translate: after.translate };
});
check("tooltip becomes visible on real hover", tooltipShown.opacity === "1" && tooltipShown.visible === "visible", JSON.stringify(tooltipShown));
await page.mouse.move(10, 10);

// ---------- dark mode ----------
await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
const dark = await page.evaluate(() => ({
  bodyBg: getComputedStyle(document.body).backgroundColor,
  bodyText: getComputedStyle(document.body).color,
  selectArrow: getComputedStyle(document.querySelector(".xvrl-select")).backgroundImage.includes("url"),
}));
check("dark theme flips surface token (used value)", dark.bodyBg === "rgb(15, 23, 42)", `got ${dark.bodyBg}`);
check("dark theme flips text token (used value)", dark.bodyText === "rgb(241, 245, 249)", `got ${dark.bodyText}`);
check("select arrow still visible in dark", dark.selectArrow);

// ---------- RTL offcanvas (the critical regression) ----------
await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
// The accordion chevron animates `rotate` (160ms transition); a fixed wait
// races the transition tail under slow rendering (observed on WebKit with
// software EGL). Poll until every FINITE animation has genuinely settled.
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
// Chevron rotations: in RTL the corner shape mirrors (inline-end border flips
// to the left edge), so closed/open rotations must be re-anchored. These
// values keep the accordion chevron pointing DOWN when closed / UP when open
// and the tree chevron pointing LEFT when closed / DOWN when open.
const rtlChevrons = await page.evaluate(() => {
  const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo).getPropertyValue("rotate");
  return {
    accClosed: cs(".xvrl-accordion details:not([open]) .xvrl-accordion__trigger", "::after"),
    accOpen: cs(".xvrl-accordion details[open] .xvrl-accordion__trigger", "::after"),
    treeClosed: cs('[data-nyxvirali-tree-node][aria-controls="tree-js"]', "::before"),
    treeOpen: cs('.xvrl-tree__node[aria-expanded="true"]', "::before"),
  };
});
check("RTL accordion closed chevron points down (-45deg)", rtlChevrons.accClosed === "-45deg", `got ${rtlChevrons.accClosed}`);
check("RTL accordion open chevron points up (135deg)", rtlChevrons.accOpen === "135deg", `got ${rtlChevrons.accOpen}`);
check("RTL tree closed chevron points left (45deg)", rtlChevrons.treeClosed === "45deg", `got ${rtlChevrons.treeClosed}`);
check("RTL tree open chevron points down (-45deg)", rtlChevrons.treeOpen === "-45deg", `got ${rtlChevrons.treeOpen}`);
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
// close the RTL offcanvas so it stops blocking later interactions
await page.keyboard.press("Escape");
await page.waitForTimeout(250);
const ocRtlClosed = await page.evaluate(() => !document.getElementById("demo-offcanvas").open);
check("RTL offcanvas closes on Escape", ocRtlClosed);
await page.hover("[data-tooltip]");
await page.waitForTimeout(150);
const tooltipPos = await page.evaluate(() => {
  const btn = document.querySelector("[data-tooltip]");
  const bs = getComputedStyle(btn, "::after");
  return bs.visibility;
});
check("RTL tooltip still resolves", tooltipPos !== "");

// ---------- accordion ----------
await page.click(".xvrl-accordion details:not([open]) .xvrl-accordion__trigger");
await page.waitForTimeout(120);
const acc = await page.evaluate(() => {
  const all = [...document.querySelectorAll(".xvrl-accordion details")];
  return all.filter((d) => d.open).length;
});
check("accordion exclusive open (1 at a time)", acc === 1, `got ${acc}`);

// ---------- tree ----------
await page.click('[data-nyxvirali-tree-node][aria-controls="tree-js"]');
await page.waitForTimeout(100);
const tree = await page.evaluate(() => ({
  expanded: document.querySelector('[data-nyxvirali-tree-node][aria-controls="tree-js"]').getAttribute("aria-expanded"),
  childVisible: !document.getElementById("tree-js").hidden,
}));
check("tree node expands children", tree.expanded === "true" && tree.childVisible, JSON.stringify(tree));

// ---------- navbar responsive (mobile) ----------
const mobile = await context.newPage();
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(url);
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

// ---------- v1.0.3 regression checks ----------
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
  // the live carousel's dot state depends on runtime scroll history (WebKit
  // resets scroll offsets when document dir changes, re-activating dot 1).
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
check("underline nav aria-current resolves to underline (not pill)", reg.navCurrentBg === "rgba(0, 0, 0, 0)" && reg.navCurrentUnderline !== "rgba(0, 0, 0, 0)", JSON.stringify(reg.navCurrentBg));
check("form-group label spacing is gap-only (6px)", reg.labelToField === 6, `got ${reg.labelToField}`);
check("carousel dot keeps 32px hit area with transparent button", reg.dotHit.w === 32 && reg.dotHit.h === 32 && reg.dotHit.bg === "rgba(0, 0, 0, 0)", JSON.stringify(reg.dotHit));
check("carousel dot visual marker stays 8px via ::before", reg.dotVisual.w === "8px" && reg.dotVisual.h === "8px", JSON.stringify(reg.dotVisual));
check("chip remove stays compact with expanded pseudo hit area", reg.chipRemove.w === 20 && reg.chipRemove.h === 20 && reg.chipRemove.pseudoInset.includes("-"), JSON.stringify(reg.chipRemove));
check("xvrl-truncate helper applies full ellipsis treatment", reg.truncate === "ellipsis|hidden|nowrap", `got ${reg.truncate}`);

// tabs hover feedback (unselected tab gains a background on hover)
await page.hover("#tab-panels-all ~ .xvrl-tabs__tab:not([aria-selected='true']), .xvrl-tabs__tab:not([aria-selected='true'])");
await page.waitForTimeout(120);
const tabHover = await page.evaluate(() => {
  const tab = [...document.querySelectorAll(".xvrl-tabs__tab")].find((t) => t.getAttribute("aria-selected") !== "true");
  return getComputedStyle(tab).backgroundColor;
});
check("tabs hover feedback on unselected tab", tabHover !== "rgba(0, 0, 0, 0)", `got ${tabHover}`);

// combobox keyboard-active option gets the stronger selected treatment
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
check("combobox active option uses primary-subtle highlight", comboSelected !== "none" && comboSelected !== "rgba(0, 0, 0, 0)", `got ${comboSelected}`);

// coarse-pointer (touch) context: compact controls must not inflate
const touch = await context.browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const touchPage = await touch.newPage();
await touchPage.goto(url);
await touchPage.waitForTimeout(250);
const touchState = await touchPage.evaluate(() => {
  const measure = (sel) => { const el = document.querySelector(sel); const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; };
  const chipRow = document.querySelector(".xvrl-chip");
  return {
    coarse: matchMedia("(pointer: coarse)").matches,
    dot: measure(".xvrl-carousel__dot"),
    // Measure an INACTIVE dot's marker; the active dot is a 24px pill by design.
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
// v1.0.4 — height-pinned controls re-assert the 44px target (the base-layer
// :where() rule cannot beat component rules in a later cascade layer).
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
// icon button stays SQUARE at 44px on touch (min-inline-size re-asserted)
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
await touch.close();

// v1.0.4 — floating label geometry after the on-grid padding normalization
const floatRest = await page.evaluate(() => {
  const field = document.querySelector("#f-float");
  const label = document.querySelector('label[for="f-float"]');
  const fr = field.getBoundingClientRect();
  const lr = label.getBoundingClientRect();
  return { fieldTop: fr.top, fieldBottom: fr.bottom, fieldLeft: fr.left, labelTop: lr.top, labelBottom: lr.bottom, labelLeft: lr.left };
});
check("floating label rests inside the field", floatRest.labelTop >= floatRest.fieldTop && floatRest.labelBottom <= floatRest.fieldBottom && floatRest.labelLeft >= floatRest.fieldLeft, JSON.stringify(floatRest));
await page.evaluate(() => { const f = document.querySelector("#f-float"); f.value = "Nyxvirali"; });
await page.waitForTimeout(350); // let the float transition settle
const floatUp = await page.evaluate(() => {
  const field = document.querySelector("#f-float");
  const label = document.querySelector('label[for="f-float"]');
  const fr = field.getBoundingClientRect();
  const lr = label.getBoundingClientRect();
  // Input text is vertically CENTERED in the content box (padding-block
  // 1.25rem .5rem on a 3.25rem field → text ink starts ≈24px). The floated
  // label must stay inside the top padding band (+2px tolerance).
  return { labelBottomFromTop: lr.bottom - fr.top, bandEnd: 22 };
});
check("floating label floats above the text zone when filled", floatUp.labelBottomFromTop <= floatUp.bandEnd, JSON.stringify(floatUp));
await page.evaluate(() => { document.querySelector("#f-float").value = ""; });
await page.waitForTimeout(350);
const floatBack = await page.evaluate(() => document.querySelector('label[for="f-float"]').getBoundingClientRect().top);
check("floating label returns to rest when cleared", Math.abs(floatBack - floatRest.labelTop) < 1, `${floatBack} vs ${floatRest.labelTop}`);

console.log(`\n${pass} passed, ${fail} failed`);
if (errors.length) { console.log("PAGE ERRORS:", errors); }
await browser.close();
await server.close();
process.exit(fail === 0 && errors.length === 0 ? 0 : 1);
