# Testing

The test suite covers the calculator engine, application state, local database, validation, accessibility, privacy controls, and build tooling. Run it with `npm test`.

## Suite map

| Suite | Tests | Coverage |
| --- | ---: | --- |
| `tests/engine/arithmetic` | 11 | Arithmetic operations and precision |
| `tests/engine/precedence` | 8 | Operator precedence and associativity |
| `tests/engine/scientific` | 20 | Scientific functions and constants |
| `tests/engine/trigonometry` | 15 | Trigonometric functions and angle modes |
| `tests/engine/edge-cases` | 31 | Invalid inputs, limits, and numerical edge cases |
| `tests/engine/number-theory` | 19 | Integer operations and bounded input handling |
| `tests/engine/statistics` | 10 | Statistical functions |
| `tests/engine/programmer` | 9 | Number bases and bitwise operations |
| `tests/engine/regression-v1` | 46 | Core engine behavior |
| `tests/app/consent-engine` | 19 | Consent state and storage permissions |
| `tests/app/db-layer` | 25 | SQLite persistence, history, themes, recovery, and import validation |
| `tests/app/calc-state` | 10 | Calculator state transitions and keyboard behavior |
| `tests/app/engine-contracts` | 16 | Input and configuration validation |
| `tests/app/theme-a11y` | 13 | Theme contrast and accessibility contracts |
| `tests/app/legacy-adoption` | 4 | Existing local database adoption |
| `tests/app/notices` | 7 | Third-party inventory and license-file consistency |
| `tests/tools/check-mirrors` | 27 | Source and compiled-file consistency checks |

## Commands

```bash
npm test            # source/compiled-mirror guard + Vitest suite
npm run test:watch  # Vitest watch mode
npm run typecheck   # TypeScript type checking
npm run build       # build the static application assets
node scripts/verify_constants.mjs  # verify numeric constants
```

`npm test` first checks that compiled JavaScript mirrors do not conflict with TypeScript sources in `engine/`, `src/`, or `tests/`. It then runs the unit and integration suites.

## How the database tests run SQLite

The test loader (`loadVendoredSqlJs()` in `tests/app/db-layer.test.ts`) evaluates the vendored `sql-wasm.js` in a script-like environment and loads the same `sql-wasm.wasm` file used by the browser.

## Browser testing

The browser test suite can be run against the local static server with a supported Chromium installation. It checks application startup, calculator flows, settings, themes, consent controls, keyboard shortcuts, responsive layouts, and offline/PWA behavior.
