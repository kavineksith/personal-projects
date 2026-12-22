# API Reference — Ixmiqora Calc

The calculator's **math engine** is a pure TypeScript module in `engine/`. It has **no DOM, no
jQuery, no browser globals** — so it can be imported and unit-tested in Node directly.

```ts
import { calculate, safeEvaluate, tokenize, parseExpression } from './engine';

const r = calculate('2 + 3 * 4');      // { ok: true, display: '14', value: Decimal }
const r2 = calculate('1 / 0');         // { ok: false, error: MathError }
```

## Top-level — `engine/index.ts`

| Export | Kind | Returns | Notes |
| --- | --- | --- | --- |
| `calculate(expr, options?)` | function | `{ ok, display, value }` or `{ ok: false, error }` | parse + evaluate + format; **never throws** |
| `safeEvaluate(expr, options?)` | function | `{ ok, value }` or `{ ok: false, error }` | evaluate without formatting |
| `evaluateAst(ast, options?)` | function | `Decimal` | evaluate a pre-parsed AST |
| `formatResult(value)` | function | `string` | format a Decimal for display |
| `tokenize(source)` | function | `Token[]` | tokenizer |
| `parseExpression(source)` | function / `Parser` | `AstNode` | precedence-climbing parser |
| `MathError`, `ParseError`, `EvaluationError`, `isMathError` | classes / guard | | typed errors |
| `Decimal` | class | | re-exported from `decimal.js` (arbitrary precision) |
| `CONSTANTS`, `getConstant` | | | π, e, φ, τ, γ |
| `FUNCTIONS`, `getFunction`, `listFunctions` | | | sin/cos/tan/log/ln/factorial/… |

### `EvaluateOptions`

```ts
type EvaluateOptions = {
  angleUnit?: 'deg' | 'rad';              // default 'rad'
  variables?: Record<string, Decimal>;     // named variable bindings
  implicitMultiplication?: boolean;       // allow "2 3" / "2pi" (INT-02)
};
```

## Advanced mode helpers — `engine/advanced/`

| Export | Notes |
| --- | --- |
| `numberTheory` | GCD, LCM, isPrime, prime factorization, P(n,k), C(n,k) — BigInt-exact; inputs are capped at the 10^1000 magnitude envelope (1001 digits) and P/C results at the same cap (`EXPONENT_TOO_LARGE` beyond, rejected before any compute) |
| `statistics` | mean, median, mode, variance, stddev, sum, min, max |
| `programmer` | BIN/OCT/DEC/HEX, bitwise AND/OR/XOR/NOT, `<<`, `>>` |
| `fractions` | decimal → fraction, mixed numbers |
| `units` | unit conversion |

## Safety properties

- **No `eval()` / `new Function()`** — the engine is a hand-written tokenizer → parser → AST →
  evaluator. Untrusted expressions cannot execute arbitrary code.
- **Arbitrary precision** — all arithmetic goes through `decimal.js`; integer functions use
  BigInt. There is no floating-point drift.
- **Strict edge cases** — division by zero, √(−1), log(0), overflow, and malformed input
  (`1.2.3`) all return a typed `MathError` rather than throwing or producing `NaN`.

## Versioning

The engine API follows [Semantic Versioning](https://semver.org/). Breaking changes bump the
the engine verbatim (see [MIGRATION.md](MIGRATION.md)).
