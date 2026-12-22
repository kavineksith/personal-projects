import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import postcss from "postcss";
import autoprefixer from "autoprefixer";
import cssnano from "cssnano";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "scss", "nyxvirali.jit.scss");
const dist = path.join(root, "dist");
await mkdir(dist, { recursive: true });
const compiled = await sass.compileAsync(source, {
  style: "expanded",
  sourceMap: false,
  quietDeps: true,
});

async function writeBundle(filename, minified = false) {
  const destination = path.join(dist, filename);
  // No overrideBrowserslist: the package.json `browserslist` field is the
  // single source of truth for prefixing targets (verified to produce the
  // same output as the previous inline override — "last 2 versions",
  // "not dead" — for this codebase).
  const plugins = [autoprefixer()];
  // cssnano 10 runs the default preset automatically when `preset` is omitted.
  if (minified) plugins.push(cssnano());
  const result = await postcss(plugins).process(compiled.css, {
    from: source,
    to: destination,
    map: false,
  });
  await writeFile(destination, result.css);
  console.log(`${path.relative(root, destination)}  ${(Buffer.byteLength(result.css) / 1024).toFixed(1)} KiB`);
}

await writeBundle("nyxvirali.jit.css");
await writeBundle("nyxvirali.jit.min.css", true);
