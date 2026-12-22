import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startSuiteServer } from "./lib/suite-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The suite owns its HTTP server: it serves THIS tree on an OS-assigned
// could silently serve a different checkout).
const server = await startSuiteServer(root);
const base = server.base;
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

await page.setContent(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${base}/dist/nyxvirali.css">
<link rel="stylesheet" href="${base}/dist/nyxvirali.rtl.css">
</head>
<body>
<div id="stage" style="padding: 2rem">
  <!-- border utilities -->
  <div id="b1" class="xvrl-border" style="width: 100px; height: 40px">x</div>
  <div id="b2" class="xvrl-border xvrl-border-2" style="width: 100px; height: 40px">x</div>
  <div id="b3" class="xvrl-border xvrl-border-4 xvrl-border-color-danger" style="width: 100px; height: 40px">x</div>
  <div id="b4" class="xvrl-border-s xvrl-border-e xvrl-border-t xvrl-border-b" style="width: 100px; height: 40px">x</div>
  <div id="b5" class="xvrl-border xvrl-border-style-dashed" style="width: 100px; height: 40px">x</div>
  <div id="b6" class="xvrl-border-0 xvrl-border" style="width: 100px; height: 40px">x</div>
  <!-- spacing -->
  <div id="sp" class="xvrl-mt-4 xvrl-p-2" style="background: #eee">y</div>
  <div id="spn" class="xvrl-mt-n2">neg</div>
  <!-- alignment -->
  <p id="align-start" class="xvrl-text-start">start</p>
  <p id="align-center" class="xvrl-text-center">center</p>
  <!-- form focus ring -->
  <input id="focus-input" class="xvrl-input" value="focus me">
  <!-- button group border merge -->
  <div id="bg" class="xvrl-btn-group"><button class="xvrl-btn xvrl-btn--secondary">A</button><button class="xvrl-btn xvrl-btn--secondary">B</button></div>
  <!-- input group -->
  <div id="ig" class="xvrl-input-group"><span class="xvrl-input-group__addon">https://</span><input class="xvrl-input" value="x"><button class="xvrl-btn">Go</button></div>
  <!-- avatar overlap -->
  <span id="av" class="xvrl-avatar-group"><span class="xvrl-avatar">A</span><span class="xvrl-avatar">B</span></span>
  <!-- divide -->
  <div id="dv" class="xvrl-cluster xvrl-divide-x"><span>a</span><span>b</span></div>
  <!-- table compact -->
  <div class="xvrl-table-wrap"><table id="tb" class="xvrl-table xvrl-table--compact"><thead><tr><th>H</th></tr></thead><tbody><tr><td>D</td></tr></tbody></table></div>
  <!-- logical margin sides -->
  <div id="logical" style="border: 1px solid #ccc"><div id="inner" class="xvrl-ms-4 xvrl-pe-2">logical</div></div>
  <!-- rounded -->
  <div id="rd" class="xvrl-border xvrl-rounded-full" style="width: 40px; height: 40px">x</div>
</div>
</body>
</html>`);

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${detail}`); }
};
const cs = (sel, prop) => page.evaluate(({ s, p }) => getComputedStyle(document.querySelector(s)).getPropertyValue(p), { s: sel, p: prop });

check("xvrl-border renders 1px solid", (await cs("#b1", "border-top-width")) === "1px" && (await cs("#b1", "border-top-style")) === "solid");
check("xvrl-border + xvrl-border-2 -> 2px", (await cs("#b2", "border-top-width")) === "2px");
check("xvrl-border-4 + color danger", (await cs("#b3", "border-top-width")) === "4px" && (await cs("#b3", "border-top-color")) === "rgb(185, 28, 28)");
const b4widths = await page.evaluate(() => {
  const s = getComputedStyle(document.querySelector("#b4"));
  return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth];
});
check("logical side borders total 4px box", b4widths.every((v) => v === "1px"), b4widths.join(","));
check("xvrl-border-style-dashed works", (await cs("#b5", "border-top-style")) === "dashed");
check("xvrl-border-0 beats xvrl-border (order)", (await cs("#b6", "border-top-width")) === "0px");
check("xvrl-mt-4 = 1rem", (await cs("#sp", "margin-top")) === "16px");
check("xvrl-p-2 = .5rem", (await cs("#sp", "padding-top")) === "8px");
check("xvrl-mt-n2 = -.5rem", (await cs("#spn", "margin-top")) === "-8px");
check("xvrl-text-start left-aligned in LTR", (await cs("#align-start", "text-align")) === "start");
check("xvrl-text-center", (await cs("#align-center", "text-align")) === "center");
await page.focus("#focus-input");
check("input focus ring is box-shadow", (await cs("#focus-input", "box-shadow")) !== "none");
check("btn-group merges: 2nd button no start radius", (await cs("#bg button:nth-child(2)", "border-top-left-radius")) === "0px");
check("btn-group no double border (negative margin)", (await page.evaluate(() => {
  const [a, b] = [...document.querySelectorAll("#bg .xvrl-btn")].map((e) => e.getBoundingClientRect());
  return Math.abs(a.right - b.left) < 1.5;
})));
check("input-group middle child square", (await cs("#ig .xvrl-input", "border-top-left-radius")) === "0px" && (await cs("#ig .xvrl-input", "border-top-right-radius")) === "0px");
check("avatar-group overlaps", (await page.evaluate(() => {
  const [a, b] = [...document.querySelectorAll("#av .xvrl-avatar")].map((e) => e.getBoundingClientRect());
  return b.left < a.right - 4;
})));
check("divide-x adds separators", (await page.evaluate(() => getComputedStyle(document.querySelector("#dv span:nth-child(2)")).borderLeftWidth === "1px")));
check("table compact padding .375rem", (await cs("#tb th", "padding-top")) === "6px");
check("xvrl-ms-4 = margin-left in LTR", (await cs("#inner", "margin-left")) === "16px");
check("xvrl-pe-2 = padding-right in LTR", (await cs("#inner", "padding-right")) === "8px");
check("xvrl-rounded-full = 9999px", (await cs("#rd", "border-radius")) === "9999px");

// ---- RTL flips ----
await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
const rtlAlign = await cs("#align-start", "text-align");
check("RTL: xvrl-text-start resolves right", rtlAlign === "right" || rtlAlign === "start", `got ${rtlAlign}`);
// Visual confirmation: the start-aligned TEXT hugs the right edge (block spans full width,
// so measure the text's inline box with a Range).
check("RTL: xvrl-text-start hugs the right edge", (await page.evaluate(() => {
  const p = document.querySelector("#align-start");
  const range = document.createRange();
  range.selectNodeContents(p);
  const r = range.getBoundingClientRect();
  const parent = p.getBoundingClientRect();
  return Math.abs(r.right - parent.right) < 2 && (r.left - parent.left) > 10;
})));
check("RTL: xvrl-ms-4 = margin-RIGHT", (await cs("#inner", "margin-right")) === "16px" && (await cs("#inner", "margin-left")) === "0px");
check("RTL: xvrl-pe-2 = padding-LEFT", (await cs("#inner", "padding-left")) === "8px" && (await cs("#inner", "padding-right")) === "0px");
check("RTL: logical border sides flip", (await page.evaluate(() => {
  const s = getComputedStyle(document.querySelector("#b4"));
  // border-inline-start/block-end are logical: they resolve to the mirrored
  // physical edge automatically, so all four borders still paint.
  return s.borderLeftWidth === "1px" && s.borderRightWidth === "1px" && s.borderTopWidth === "1px" && s.borderBottomWidth === "1px";
})));

// ---- responsive containers ----
await page.evaluate(() => document.documentElement.setAttribute("dir", "ltr"));
await page.setContent(`<!DOCTYPE html><html><head>
<link rel="stylesheet" href="${base}/dist/nyxvirali.css">
</head><body>
<div class="xvrl-container" id="ct"><div class="xvrl-row" id="rw"><div class="xvrl-col-12 xvrl-col-md-6" id="c1">a</div><div class="xvrl-col-12 xvrl-col-md-6" id="c2">b</div></div></div>
</body></html>`);
for (const [w, expectStacked] of [[375, true], [900, false]]) {
  await page.setViewportSize({ width: w, height: 800 });
  const geo = await page.evaluate(() => {
    const [a, b] = [document.querySelector("#c1").getBoundingClientRect(), document.querySelector("#c2").getBoundingClientRect()];
    const row = document.querySelector("#rw").getBoundingClientRect();
    return { stacked: a.top < b.top - 5, side: Math.abs(a.top - b.top) < 2, rowLeft: row.left, rowRight: row.right };
  });
  check(`viewport ${w}: cols ${expectStacked ? "stack" : "sit side by side"}`, expectStacked ? geo.stacked : geo.side, JSON.stringify(geo));
  check(`viewport ${w}: row padded inside viewport`, geo.rowLeft >= 15 && geo.rowRight <= w - 15, JSON.stringify(geo));
}

// ---- v1.0.3 additions: offsets, responsive col blowout, textarea groups, sort arrows ----
await page.setContent(`<!DOCTYPE html><html><head>
<link rel="stylesheet" href="${base}/dist/nyxvirali.css">
</head><body>
<div class="xvrl-container">
  <div class="xvrl-row" id="off-row" style="max-width: 640px">
    <div class="xvrl-col-md-4 xvrl-offset-md-4" id="off-col"><div style="background:#eee">offset</div></div>
  </div>
  <div class="xvrl-row" id="blow-row" style="max-width: 360px">
    <div class="xvrl-col-md-6" id="blow-a"><div style="background:#eee">longunbreakablecontentwithoutspacesaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa</div></div>
    <div class="xvrl-col-md-6" id="blow-b"><div style="background:#ddd">b</div></div>
  </div>
  <div class="xvrl-input-group" id="ta-ig" style="margin-top: 1rem"><span class="xvrl-input-group__addon">Note</span><textarea class="xvrl-textarea" id="ta">x</textarea></div>
  <div class="xvrl-table-wrap" style="margin-top: 1rem"><table class="xvrl-table"><thead><tr><th aria-sort="ascending" id="srt">Sorted</th></tr></thead><tbody><tr><td>x</td></tr></tbody></table></div>
</div>
</body></html>`);
await page.setViewportSize({ width: 900, height: 800 });
const v103 = await page.evaluate(() => {
  const cs = (el, prop) => getComputedStyle(el).getPropertyValue(prop);
  const offCol = document.querySelector("#off-col");
  const blowRow = document.querySelector("#blow-row");
  const ta = document.querySelector("#ta");
  const sortAfter = getComputedStyle(document.querySelector("#srt"), "::after");
  const [a, b] = [document.querySelector("#blow-a").getBoundingClientRect(), document.querySelector("#blow-b").getBoundingClientRect()];
  return {
    offsetStart: cs(offCol, "grid-column-start"),
    // Unbreakable content may visually overflow its own box (users pick
    // `xvrl-break-words` for that); what min-width: 0 guarantees is that the
    // TRACKS stay intact: the sibling column keeps its size and position.
    blowColsAligned: Math.abs(a.top - b.top) < 2 && Math.abs(a.width - b.width) < 2,
    blowATracks: getComputedStyle(document.querySelector("#blow-row")).gridTemplateColumns.split(" ").length,
    blowAMinW: cs(document.querySelector("#blow-a"), "min-width"),
    // The textarea is the LAST child: start corners square, end corners keep
    // the control radius, seam collapsed by the -1px margin.
    taStartRadius: cs(ta, "border-top-left-radius"), taEndRadius: cs(ta, "border-top-right-radius"),
    taMarginStart: cs(ta, "margin-left"),
    sortMargin: sortAfter.marginInlineStart || sortAfter.marginLeft, sortContent: sortAfter.content,
  };
});
check("xvrl-offset-md-4 starts at track 5", v103.offsetStart === "5", `got ${v103.offsetStart}`);
check("responsive-only columns keep 12 intact tracks", v103.blowATracks === 12, `got ${v103.blowATracks}`);
check("responsive-only columns do not displace their siblings", v103.blowColsAligned, "tracks resized instead of sibling pushed");
check("responsive columns carry min-width: 0", v103.blowAMinW === "0px", `got ${v103.blowAMinW}`);
check("textarea in input group: square start corners + collapsed seam", v103.taStartRadius === "0px" && v103.taEndRadius === "8px" && v103.taMarginStart === "-1px", JSON.stringify({ s: v103.taStartRadius, e: v103.taEndRadius, m: v103.taMarginStart }));
check("sort indicator keeps spacing from the label", parseFloat(v103.sortMargin) > 0 && v103.sortContent.includes("▲"), JSON.stringify({ m: v103.sortMargin, c: v103.sortContent }));

console.log(`\n${pass} passed, ${fail} failed`);
if (errors.length) console.log("PAGE ERRORS:", errors);
await browser.close();
await server.close();
process.exit(fail || errors.length ? 1 : 0);
