// vitest.config.ts
// Test runner configuration for the ported engine suites + new app suites.
// NOTE: "decimal.js" resolves to the OFFLINE VENDOR copy — the same file the
// browser bundle uses — so tests exercise exactly what ships.

import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "decimal.js": fileURLToPath(
        new URL("./vendor/decimal-js/decimal.mjs", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    reporters: "default",
  },
});
