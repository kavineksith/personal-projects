import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { PurgeCSS } from "purgecss";
import postcss from "postcss";
import autoprefixer from "autoprefixer";
import cssnano from "cssnano";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = path.join(root, "nyxvirali.config.mjs");
const config = (await import(configPath)).default;
const supported = new Set(config.extensions ?? [".html", ".htm", ".js", ".mjs", ".ts", ".jsx", ".tsx", ".vue", ".svelte", ".php", ".md", ".mdx"]);
const rootOrCwd = [root, process.cwd()];

// Content entries must stay inside the project root: an absolute path or a
// `../` traversal in the config would read files outside the package.
function resolveInsideRoots(entry) {
  const target = path.resolve(root, String(entry));
  const boundary = rootOrCwd.find((base) => target === base || target.startsWith(base + path.sep));
  if (!boundary) {
    throw new Error(`Nyxvirali purge content path escapes the project root: ${entry} (resolved ${target}). Keep content entries inside the project.`);
  }
  return target;
}

async function collect(entry, output = []) {
  const target = resolveInsideRoots(entry);
  let info;
  try { info = await stat(target); } catch { return output; }
  if (info.isFile()) {
    if (supported.has(path.extname(target))) output.push(target);
    return output;
  }
  if (!info.isDirectory()) return output;
  const ignored = new Set(config.ignore ?? ["node_modules", ".git", "dist", "coverage"]);
  for (const item of await readdir(target, { withFileTypes: true })) {
    if (item.isDirectory() && ignored.has(item.name)) continue;
    await collect(path.relative(root, path.join(target, item.name)), output);
  }
  return output;
}

const contentFiles = [];
for (const entry of config.content ?? []) await collect(entry, contentFiles);
const uniqueContentFiles = [...new Set(contentFiles)];
if (!uniqueContentFiles.length) {
  throw new Error("Nyxvirali JIT scan found no content files. Add at least one existing file/directory to content in nyxvirali.config.mjs.");
}

const cssPath = path.join(root, "dist", "nyxvirali.css");
try { await stat(cssPath); } catch {
  const build = spawnSync(process.execPath, [path.join(root, "scripts", "build.mjs")], { cwd: root, stdio: "inherit" });
  if (build.status !== 0) throw new Error("Nyxvirali CSS build failed before content scanning.");
}
const css = await readFile(cssPath, "utf8");
// PurgeCSS v6 only reads content from `{ raw, extension }` objects or plain
// path strings — `{ path, extension }` entries are silently treated as raw
// sources and contribute nothing. Pass absolute path strings so the files
// are actually read.
const safelist = config.safelist ?? [
  /^xvrl-(?:is-|has-)/, /^(?:is|has)-/,
  /^xvrl-(?:toast|modal|offcanvas|dropdown|combobox|tabs|navbar|carousel|tree|accordion|spinner|skeleton|placeholder)(?:__|--|-)/,
  /^xvrl-visually-hidden$/,
  /^xvrl-(?:sm|md|lg|xl|2xl)-/,
  /^(?:hover|focus|active|rtl|ltr|motion-reduce|print):/,
];
const purge = await new PurgeCSS().purge({
  content: uniqueContentFiles,
  css: [{ raw: css }],
  // The extractor can receive `undefined` for empty sources; coerce first.
  defaultExtractor: (content) => String(content ?? "").match(/[A-Za-z0-9_:/@.%+-]+/g) ?? [],
  safelist: { standard: safelist },
  // Keep every @keyframes rule: several are referenced only from classes the
  // runtime creates (e.g. toasts), so pruning by content scan would strip
  // animations that are actually used.
  keyframes: false,
  fontFace: false,
  variables: false,
});
const output = path.join(root, "dist", "nyxvirali.purged.css");
// cssnano 10 runs the default preset automatically when `preset` is omitted.
const processed = await postcss([autoprefixer(), cssnano()]).process(purge[0].css, {
  from: cssPath,
  to: output,
  map: false,
});
await writeFile(output, processed.css);
console.log(`Scanned ${uniqueContentFiles.length} content file(s).`);
console.log(`Wrote ${path.relative(root, output)} (${(Buffer.byteLength(processed.css) / 1024).toFixed(1)} KiB).`);
