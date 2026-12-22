// engine/advanced/statistics.ts
// Pure helpers for the Advanced calculator's Statistics section.
//
// ENG-04 fix: display formatting now goes through the engine's formatResult()
// which guards the trailing-zero strip against exponents (the old local fmt()
// turned 3e20 into "3.00000000000e+2" — wrong by 18 orders of magnitude).
// ENG-12 fix: sample variance/stddev of a single-value dataset return null
// (rendered as "—") instead of NaN.
// UI-14 fix: parseNumberList only accepts strict decimal notation (no more
// silent Number("0x10") = 16).

import Decimal from "../precision/decimal-config";
import { formatResult } from "../evaluator/evaluator";
import { EvaluationError } from "../parser/errors";

export interface DatasetStats {
  count: number;
  sum: string;
  mean: string;
  median: string;
  mode: string;
  min: string;
  max: string;
  range: string;
  varianceSample: string | null;
  stddevSample: string | null;
  variancePopulation: string;
  stddevPopulation: string;
}

const STRICT_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

export function parseNumberList(input: string): number[] {
  const parts = input
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const xs: number[] = [];
  for (const p of parts) {
    if (!STRICT_NUMBER.test(p)) {
      throw new EvaluationError("INVALID_ARGUMENT", `Not a number: '${p}'`);
    }
    const n = Number(p);
    if (!Number.isFinite(n)) {
      throw new EvaluationError("INVALID_ARGUMENT", `Not a number: '${p}'`);
    }
    xs.push(n);
  }
  if (xs.length === 0) {
    throw new EvaluationError("INVALID_ARGUMENT", "Empty dataset");
  }
  return xs;
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1]! + s[mid]!) / 2 : s[mid]!;
}

function mode(xs: number[]): string {
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let maxCount = 0;
  for (const c of counts.values()) if (c > maxCount) maxCount = c;
  const modes = [...counts.entries()].filter(([, c]) => c === maxCount).map(([v]) => v);
  return modes.join(", ");
}

function variance(xs: number[], sample: boolean): number | null {
  if (sample && xs.length < 2) return null; // ENG-12
  const m = mean(xs);
  const ss = xs.reduce((acc, x) => acc + (x - m) ** 2, 0);
  return ss / (sample ? xs.length - 1 : xs.length);
}

export function describeAll(xs: number[]): DatasetStats {
  const count = xs.length;
  const sum = xs.reduce((a, b) => a + b, 0);
  const mn = mean(xs);
  const med = median(xs);
  const mo = mode(xs);
  const min = xs.reduce((a, b) => Math.min(a, b), Infinity);
  const max = xs.reduce((a, b) => Math.max(a, b), -Infinity);
  const vSample = variance(xs, true);
  const vPop = variance(xs, false)!;
  // ENG-04/ENG-04b fix: single consistent formatter for every output —
  // the engine's own formatResult (exponent-guarded, trailing-zero-stripped).
  const fmt = (n: number) => {
    try {
      return formatResult(new Decimal(n));
    } catch {
      return String(n);
    }
  };
  return {
    count,
    sum: fmt(sum),
    mean: fmt(mn),
    median: fmt(med),
    mode: mo,
    min: fmt(min),
    max: fmt(max),
    range: fmt(max - min),
    varianceSample: vSample === null ? null : fmt(vSample),
    stddevSample: vSample === null ? null : fmt(Math.sqrt(vSample)),
    variancePopulation: fmt(vPop),
    stddevPopulation: fmt(Math.sqrt(vPop)),
  };
}

export const statistics = {
  parseNumberList,
  describeAll,
};
