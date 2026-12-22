// tools/watch.mjs — parallel watch mode: SASS + esbuild.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const procs = [
  // SASS: incremental compile with sourcemaps for development
  spawn(
    "npx",
    [
      "sass",
      path.join(root, "src/sass/main.scss"),
      path.join(root, "assets/css/main.css"),
      "--watch",
    ],
    { stdio: "inherit", shell: true },
  ),
  // esbuild: rebuild on every change under src/ts or engine
  spawn("node", [path.join(root, "tools/build.mjs"), "--watch"], {
    stdio: "inherit",
  }),
];

for (const p of procs) {
  p.on("exit", (code) => {
    if (code !== 0 && code !== null) process.exit(code);
  });
}

console.log("[watch] sass + esbuild watching (Ctrl+C to stop)");
