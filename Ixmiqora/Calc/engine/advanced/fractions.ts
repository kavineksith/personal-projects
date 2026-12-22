// engine/advanced/fractions.ts
// Convert a decimal to a fraction using continued-fraction expansion.
// Independent of React/Next/Prisma/browser.

import Decimal from "../precision/decimal-config";
import { EvaluationError } from "../parser/errors";

const MAX_DENOMINATOR = 1_000_000;

/** Convert a Decimal to a {numerator, denominator} pair (reduced). */
export function toFraction(d: Decimal): { numerator: string; denominator: string } {
  if (!d.isFinite()) {
    throw new EvaluationError("DOMAIN_ERROR", "Cannot convert infinity/NaN to fraction");
  }
  const sign = d.isNegative() ? -1 : 1;
  const abs = d.abs();
  const intPart = abs.floor();
  const fracPart = abs.minus(intPart);

  // Continued fraction expansion of the fractional part f = [0; a1, a2, ...].
  // Seeds are the standard convergent recurrences p(-2)=0, p(-1)=1, q(-2)=1,
  // q(-1)=0, pre-advanced past the leading a0=0 term: p0=0, q0=1.
  // (The original seeds computed the reciprocal — e.g. 0.75 -> "4/3".)
  let h0 = 1n, h1 = 0n;
  let k0 = 0n, k1 = 1n;
  let x = fracPart;
  for (let i = 0; i < 30; i++) {
    if (x.isZero()) break;
    const inv = new Decimal(1).div(x);
    const a = BigInt(inv.floor().toString());
    const h = a * h1 + h0;
    const k = a * k1 + k0;
    h0 = h1; h1 = h;
    k0 = k1; k1 = k;
    if (k > BigInt(MAX_DENOMINATOR)) {
      // Back off — use the previous best
      h1 = h0; k1 = k0;
      break;
    }
    x = inv.minus(inv.floor());
  }

  const denom = k1 === 0n ? 1n : k1;
  const whole = BigInt(intPart.toString());
  // ENG-01 fix: sign must be a BigInt — `sign * (whole * denom + h1)` mixed
  // a JS number with BigInt and threw "Cannot mix BigInt and other types"
  // on every single call (the fractions feature crashed 100% of the time).
  const num = (sign < 0 ? -1n : 1n) * (whole * denom + h1);
  return {
    numerator: num.toString(),
    denominator: denom.toString(),
  };
}

export function toFractionString(d: Decimal): string {
  const { numerator, denominator } = toFraction(d);
  if (denominator === "1") return numerator;
  return `${numerator}/${denominator}`;
}

export function toMixedNumberString(d: Decimal): string {
  const sign = d.isNegative() ? "-" : "";
  const abs = d.abs();
  const whole = abs.floor();
  const frac = abs.minus(whole);
  if (frac.isZero()) return d.toString();
  const { numerator, denominator } = toFraction(frac);
  return `${sign}${whole.toString()} ${numerator}/${denominator}`;
}

export const fractions = {
  toFraction,
  toFractionString,
  toMixedNumberString,
};
