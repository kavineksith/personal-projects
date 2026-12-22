//
// Verifies that every foreground/background token pair the components
// actually combine passes WCAG AA:
//   - body / muted / subtle text on surfaces ......... >= 4.5:1 (normal text)
//   - button label on filled backgrounds ............. >= 4.5:1
//   - status text on subtle tints (alerts, badges) ... >= 4.5:1
//   - focus indicator against surfaces ............... >= 3.0:1 (non-text, 1.4.11)
//
// always reflects the real source of truth (scss/abstracts/_variables.scss).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function tokens(mapName) {
  const entry = `
    @use "scss/abstracts" as *;
    tok { @each $name, $value in $${mapName} { #{$name}: #{$value}; } }
  `;
  const result = await sass.compileString(entry, { loadPaths: [root], style: "expanded" });
  const out = {};
  for (const line of result.css.split("\n")) {
    const match = line.match(/^\s*([a-z0-9-]+):\s*(.+);$/);
    if (match) out[match[1]] = match[2].trim();
  }
  return out;
}

function parseColor(value) {
  const hex = value.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return [r, g, b];
  }
  const rgb = value.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// [description, foreground token, background token, minimum ratio]
const PAIRS = [
  ["body text on surface", "text", "surface", 4.5],
  ["muted text on surface", "text-muted", "surface", 4.5],
  ["muted text on sunken surface", "text-muted", "surface-sunken", 4.5],
  ["subtle text on surface", "text-subtle", "surface", 4.5],
  ["primary button label", "primary-contrast", "primary", 4.5],
  ["success button label", "text-inverted", "success", 4.5],
  ["danger button label", "text-inverted", "danger", 4.5],
  ["primary badge/alert text", "primary", "primary-subtle", 4.5],
  ["success badge/alert text", "success", "success-subtle", 4.5],
  ["warning badge/alert text", "warning", "warning-subtle", 4.5],
  ["danger badge/alert text", "danger", "danger-subtle", 4.5],
  ["info badge/alert text", "info", "info-subtle", 4.5],
  ["inverse text on surface (toasts)", "text-inverted", "text", 4.5],
  ["focus ring on surface (non-text)", "focus", "surface", 3.0],
  ["primary link on surface", "primary", "surface", 4.5],
  ["primary link on sunken surface", "primary", "surface-sunken", 4.5],
];

const light = await tokens("xvrl-tokens-light");
const dark = await tokens("xvrl-tokens-dark");

let failures = 0;
const rows = [];
for (const [mode, map] of [["light", light], ["dark", dark]]) {
  for (const [description, fgToken, bgToken, minimum] of PAIRS) {
    const fg = parseColor(map[fgToken]);
    const bg = parseColor(map[bgToken]);
    if (!fg || !bg) {
      failures += 1;
      rows.push([mode, description, "PARSE ERROR", `${fgToken} or ${bgToken} not a plain color`, "FAIL"]);
      continue;
    }
    const ratio = contrast(fg, bg);
    const ok = ratio >= minimum;
    if (!ok) failures += 1;
    rows.push([mode, description, `${ratio.toFixed(2)}:1`, `needs >= ${minimum}:1`, ok ? "ok" : "FAIL"]);
  }
}

const width = Math.max(...rows.map((r) => r[1].length));
for (const [mode, description, ratio, requirement, status] of rows) {
  const flag = status === "ok" ? "  ok  " : "FAIL  ";
  console.log(`${flag}[${mode.padEnd(5)}] ${description.padEnd(width)}  ${ratio.padStart(9)}  (${requirement})`);
}

console.log(`\n${rows.length - failures} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
