import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startSuiteServer } from "./lib/suite-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The suite owns its HTTP server: it serves THIS tree on an OS-assigned
// could silently serve a different checkout).
const server = await startSuiteServer(root);
const page = `${server.base}/tests/fixtures/visual.html`;
const outDir = path.join(root, "tests/fixtures/shots");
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


let totalErrors = 0;

async function shoot(name, { viewport = { width: 1440, height: 1000 }, theme, dir, actions } = {}) {
  const context = await browser.newContext({ viewport });
  const pg = await context.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  pg.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  await pg.goto(page);
  if (theme) await pg.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
  if (dir) await pg.evaluate((d) => document.documentElement.setAttribute("dir", d), dir);
  if (actions) await actions(pg);
  await pg.waitForTimeout(250);
  await pg.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
  if (errors.length) {
    totalErrors += errors.length;
    console.log(`[${name}] JS errors:`, errors.join(" | "));
  } else console.log(`[${name}] no JS errors`);
  await context.close();
}

import { mkdir } from "node:fs/promises";
await mkdir(outDir, { recursive: true });

await shoot("light-desktop");
await shoot("dark-desktop", { theme: "dark" });
await shoot("rtl-desktop", { dir: "rtl", actions: async (pg) => {
  // open the offcanvas in RTL to verify the critical fix
  await pg.click("[data-nyxvirali-offcanvas-open]");
  await pg.waitForTimeout(350);
} });
await shoot("mobile", { viewport: { width: 390, height: 900 } });
await shoot("interactions", { actions: async (pg) => {
  await pg.click("[data-nyxvirali-dropdown-trigger]");
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: path.join(outDir, "dropdown-open.png") });
  await pg.keyboard.press("Escape");
  await pg.click("#toast-btn");
  await pg.waitForTimeout(300);
} });

await browser.close();
await server.close();
console.log("done");
// Quality gate: page JS errors collected in ANY scenario fail the suite
// (previously they were printed but the process still exited 0).
if (totalErrors) {
  console.log(`visual-check: FAIL (${totalErrors} page/console error(s) across scenarios)`);
  process.exit(1);
}
console.log("visual-check: OK (0 page JS errors across all scenarios)");
