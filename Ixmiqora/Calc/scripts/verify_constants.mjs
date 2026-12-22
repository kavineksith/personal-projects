// scripts/verify_constants.mjs — independent verification of the 50-digit
//
// ENG-08b made the constants 50-significant-digit string literals and noted
// "values verified against series computation — see scripts/verify_constants.mjs",
// but no such script shipped. This is that script: it recomputes π, e, φ, τ
// and γ from scratch (series / Newton iteration / Euler–Maclaurin with exact
// Bernoulli numbers) at 80 significant digits using the VENDORED decimal.js
// — the same bytes the app bundles — and compares the leading 50 digits
// with the literals in constants.ts. Exits non-zero on any mismatch.
//
// Usage: node scripts/verify_constants.mjs

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Decimal from "../vendor/decimal-js/decimal.mjs";

Decimal.set({ precision: 80 });
const DIGITS = 50; // significant digits to verify

// --- π (Machin's formula) and τ -------------------------------------------
function atanInverse(x) {
  // atan(1/x) = Σ_{n≥0} (-1)^n / ((2n+1) x^(2n+1))
  let term = new Decimal(1).div(x);
  const x2 = new Decimal(x).times(x);
  let sum = new Decimal(0);
  let n = 0;
  // decimal.js never underflows to zero at these magnitudes (minE −9e15),
  // so stop on an explicit epsilon instead of term.isZero().
  const epsilon = new Decimal("1e-75");
  while (term.abs().gte(epsilon)) {
    sum = sum.plus(term.div(2 * n + 1).times(n % 2 === 0 ? 1 : -1));
    term = term.div(x2);
    n++;
  }
  return sum;
}
const pi = atanInverse(5).times(16).minus(atanInverse(239).times(4));
const tau = pi.times(2);

// --- e (Taylor series) ------------------------------------------------------
let eValue = new Decimal(1);
{
  let fact = new Decimal(1);
  for (let i = 1; i <= 250; i++) {
    fact = fact.times(i);
    eValue = eValue.plus(new Decimal(1).div(fact));
  }
}

// --- φ (Newton iteration on x² − 5) -----------------------------------------
let root5 = new Decimal(2);
for (let i = 0; i < 200; i++) {
  root5 = root5.minus(root5.times(root5).minus(5).div(root5.times(2)));
}
const phi = new Decimal(1).plus(root5).div(2);

// --- γ (Euler–Maclaurin expansion of the harmonic numbers) ------------------
// H_n = ln n + γ + 1/(2n) − Σ_{k≥1} B_{2k} / (2k n^{2k})
// Bernoulli numbers are generated as EXACT rationals (BigInt) via the
// standard recurrence, so no value is trusted from memory.
function bernoulliRationals(count) {
  // B_m as { num, den } BigInt fractions with the recurrence
  // Σ_{k=0}^{m} C(m+1,k) B_k = 0.
  const gcd = (a, b) => (b === 0n ? a : gcd(b, a % b));
  const B = [{ num: 1n, den: 1n }];
  const binom = (n, k) => {
    let r = 1n;
    for (let i = 0n; i < k; i++) r = (r * (n - i)) / (i + 1n);
    return r;
  };
  for (let m = 1; m <= count; m++) {
    let num = 0n;
    let den = 1n;
    for (let k = 0; k < m; k++) {
      // term = C(m+1,k) * B[k] — accumulate fractions over a common denominator
      const c = binom(BigInt(m + 1), BigInt(k));
      num = num * B[k].den + c * B[k].num * den;
      den = den * B[k].den;
    }
    num = -num;
    den = den * BigInt(m + 1);
    const g = gcd(num < 0n ? -num : num, den) || 1n;
    B.push({ num: num / g, den: den / g });
  }
  return B;
}

const N = 1000n; // H_1000 + B-correction terms ⇒ error ≪ 1e-60
let harmonic = new Decimal(0);
for (let i = 1n; i <= N; i++) harmonic = harmonic.plus(new Decimal(1).div(i.toString()));
const bernoullis = bernoulliRationals(20);
let gammaValue = harmonic
  .minus(new Decimal(N.toString()).ln())
  .minus(new Decimal(1).div(2n.toString()).div(N.toString()));
for (let k = 1; k <= 10; k++) {
  const B = bernoullis[2 * k];
  gammaValue = gammaValue.plus(
    new Decimal(B.num.toString()).div(B.den.toString()).div(2 * k).div(new Decimal(N.toString()).pow(2 * k)),
  );
}

// --- compare with the literals in constants.ts ------------------------------
const src = readFileSync(
  fileURLToPath(new URL("../engine/evaluator/constants.ts", import.meta.url)),
  "utf8",
);
const literals = {};
for (const [, name, value] of src.matchAll(
  /name:\s*"(\w+)",\s*value:\s*new Decimal\("([\d.]+)"\)/g,
)) {
  literals[name] = value;
}

const computed = { pi, e: eValue, phi, tau, gamma: gammaValue };
let failed = 0;
for (const [name, literal] of Object.entries(literals)) {
  // The literals are correctly ROUNDED at their own (47–50) significant-digit
  // length — compare apples to apples, not a raw truncation. (Significant
  // digits ignore any leading "0." — γ's literal starts "0.57…".)
  const sigDigits = (literal.replace(/\D/g, "").replace(/^0+/, "")).length;
  const expected = computed[name].toSignificantDigits(sigDigits).toString();
  const ok = expected === literal;
  if (!ok) failed++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name.padEnd(5)} literal ${literal}` +
      (ok ? "" : `\n      computed ${expected}`),
  );
}

if (failed > 0) {
  console.error(`\n${failed} constant(s) FAILED verification`);
  process.exit(1);
}
console.log(
  `\nAll ${Object.keys(literals).length} constants match independent series computation (${DIGITS} significant digits).`,
);
