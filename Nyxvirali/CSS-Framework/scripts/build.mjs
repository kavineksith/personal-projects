import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import postcss from "postcss";
import autoprefixer from "autoprefixer";
import cssnano from "cssnano";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const rtlOnly = process.argv.includes("--rtl-only");
await mkdir(dist, { recursive: true });

async function compile(input, output, minified = false) {
  const source = path.join(root, input);
  const destination = path.join(dist, output);
  const compiled = await sass.compileAsync(source, {
    style: "expanded",
    sourceMap: false,
    quietDeps: true,
  });
  // No overrideBrowserslist: the package.json `browserslist` field is the
  // single source of truth for prefixing targets (verified to produce the
  // same output as the previous inline override — "last 2 versions",
  // "not dead" — for this codebase).
  const plugins = [autoprefixer()];
  // cssnano 10 runs the default preset automatically when `preset` is omitted;
  // passing a preset name now throws (it expects a preset function, not a string).
  if (minified) plugins.push(cssnano());
  const result = await postcss(plugins).process(compiled.css, {
    from: source,
    to: destination,
    map: false,
  });
  await writeFile(destination, result.css);
  return { output: destination, bytes: Buffer.byteLength(result.css) };
}

const outputs = [];
if (!rtlOnly) {
  outputs.push(await compile("scss/nyxvirali.scss", "nyxvirali.css"));
  outputs.push(await compile("scss/nyxvirali.scss", "nyxvirali.min.css", true));
  outputs.push(await compile("scss/nyxvirali.rtl.scss", "nyxvirali.rtl.min.css", true));
}
outputs.push(await compile("scss/nyxvirali.rtl.scss", "nyxvirali.rtl.css"));
for (const item of outputs) {
  console.log(`${path.relative(root, item.output)}  ${(item.bytes / 1024).toFixed(1)} KiB`);
}
