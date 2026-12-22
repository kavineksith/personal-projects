// engine/evaluator/evaluator.ts
// Walks an AST and produces a Decimal result.

import { Decimal } from "../precision/decimal-config";
import { AstNode } from "../parser/ast";
import { parseExpression } from "../parser/parser";
import {
  EvaluationError,
  MathError,
  ParseError,
  isMathError,
} from "../parser/errors";
import { applyBinary, applyUnary, AngleUnit, MAX_EXPONENT } from "./operators";
import { getFunction, factorialOrGamma } from "./functions";
import { getConstant } from "./constants";
import {
  PRECISION_CONFIG,
} from "../precision/decimal-config";

export interface EvaluateOptions {
  angleUnit?: AngleUnit;
  variables?: Record<string, Decimal>;
  /** INT-02: parser option — allow "2 3" / "2pi" implicit multiplication. */
  implicitMultiplication?: boolean;
}

export interface EvaluateResult {
  value: Decimal;
  ok: true;
}

/** Evaluate an AST node. */
export function evaluateAst(node: AstNode, options: EvaluateOptions = {}): Decimal {
  const unit: AngleUnit = options.angleUnit ?? "rad";

  switch (node.type) {
    case "Number": {
      try {
        return new Decimal(node.value);
      } catch {
        throw new EvaluationError(
          "INVALID_ARGUMENT",
          `Invalid number literal '${node.value}'`
        );
      }
    }
    case "Constant": {
      const c = getConstant(node.name);
      if (!c) {
        throw new EvaluationError(
          "UNKNOWN_CONSTANT",
          `Unknown constant '${node.name}'`
        );
      }
      return c.value;
    }
    case "Variable": {
      const v = options.variables?.[node.name];
      if (v === undefined) {
        throw new EvaluationError(
          "UNKNOWN_VARIABLE",
          `Unknown variable '${node.name}'`
        );
      }
      return v;
    }
    case "UnaryOp": {
      const operand = evaluateAst(node.operand, options);
      return applyUnary(node.op, operand);
    }
    case "BinaryOp": {
      const left = evaluateAst(node.left, options);
      const right = evaluateAst(node.right, options);
      return applyBinary(node.op, left, right);
    }
    case "PostfixOp": {
      // ENG-02 fix: shared BigInt-exact factorial (was a duplicated float64
      // loop here). Non-integers go through Γ(x+1). (The only postfix op is "!".)
      const operand = evaluateAst(node.operand, options);
      return factorialOrGamma(operand);
    }
    case "FunctionCall": {
      const def = getFunction(node.name);
      if (!def) {
        throw new EvaluationError(
          "UNKNOWN_FUNCTION",
          `Unknown function '${node.name}'`
        );
      }
      const allowedArities = Array.isArray(def.arity) ? def.arity : [def.arity];
      if (!allowedArities.includes(node.args.length)) {
        throw new EvaluationError(
          "ARITY_MISMATCH",
          `Function '${node.name}' expects ${formatArity(def.arity)} argument(s), got ${node.args.length}`
        );
      }
      const argValues = node.args.map((a) => evaluateAst(a, options));
      return def.apply(argValues, unit);
    }
  }
}

function formatArity(a: number | number[]): string {
  if (Array.isArray(a)) return a.join(" or ");
  return String(a);
}

export interface SafeEvaluateResult {
  ok: boolean;
  value?: Decimal;
  text?: string; // formatted display string (alias for outcome.text used by /api/evaluate)
  error?: MathError;
}

/** Parse + evaluate, catching all engine errors. Never throws. */
export function safeEvaluate(
  expression: string,
  options: EvaluateOptions = {}
): SafeEvaluateResult {
  try {
    const ast = parseExpression(expression, {
      implicitMultiplication: options.implicitMultiplication,
    });
    const value = evaluateAst(ast, options);
    if (!value.isFinite()) {
      return {
        ok: false,
        error: new EvaluationError("UNDEFINED_RESULT", "Result is not finite"),
      };
    }
    // "finite" with a 9-digit base-10 exponent; formatting such a value to
    // plain strings builds megabyte-scale rows for history/DB. Cap the
    // display magnitude the same way the ^ operator cap does, so no
    // huge-exponent value silently reaches formatResult.
    const exp = value.isZero() ? 0 : (value as unknown as { e: number }).e;
    if (Math.abs(exp) > MAX_EXPONENT) {
      return {
        ok: false,
        error: new EvaluationError(
          "EXPONENT_TOO_LARGE",
          "Result magnitude is too large to display",
        ),
      };
    }
    return { ok: true, value, text: formatResult(value) };
  } catch (e) {
    if (isMathError(e)) return { ok: false, error: e };
    return {
      ok: false,
      error: new EvaluationError(
        "INVALID_EXPRESSION",
        e instanceof Error ? e.message : "Unknown error"
      ),
    };
  }
}

/** Options for display formatting (INT-02: driven by user settings). */
export interface FormatOptions {
  /** Significant digits to show (default: PRECISION_CONFIG.displayPrecision). */
  displayPrecision?: number;
  /** "auto" (thresholds), "always", or "never" use scientific notation. */
  sciNotation?: "auto" | "always" | "never";
  /** Group integer digits with thousands separators (e.g. 1,234,567.89). */
  thousandsSeparator?: boolean;
}

function groupInteger(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Format a Decimal result for display. */
export function formatResult(value: Decimal, opts: FormatOptions = {}): string {
  if (value.isNaN()) return "NaN";
  if (!value.isFinite()) return value.isNegative() ? "-Infinity" : "Infinity";

  const precision = Math.max(1, Math.min(20, opts.displayPrecision ?? PRECISION_CONFIG.displayPrecision));

  // Use scientific notation for very large / very small magnitudes.
  // Decimal.js stores the base-10 exponent of the most significant digit in `e`.
  const exp = value.isZero() ? 0 : (value as unknown as { e: number }).e;
  const useSci =
    opts.sciNotation === "always"
      ? true
      : opts.sciNotation === "never"
        ? false
        : exp < PRECISION_CONFIG.sciLowerExp || exp > PRECISION_CONFIG.sciUpperExp;

  if (useSci) {
    // ENG-11 fix: strip trailing zeros from the mantissa in scientific
    // notation too ("1.00000000000e+15" -> "1e+15").
    const str = value.toExponential(precision - 1);
    return str
      .replace(/(\.\d*?)0+(?=[eE])/, "$1")
      .replace(/\.(?=[eE])/, "");
  }
  // Otherwise: regular notation with up to `precision` significant digits
  let str: string;
  if (opts.sciNotation === "never") {
    // Force plain notation: toSignificantDigits + toString (toString never
    // uses exponential form because toExpPos is configured to 1e9).
    str = value.toSignificantDigits(precision).toString();
  } else {
    str = value.toPrecision(precision);
  }
  // ENG-11 fix: strip trailing zeros — also in the mantissa when toPrecision
  // itself emits exponential form (which happens for 16+ digit values, e.g.
  // 10^15 -> "1.00000000000e+15" -> "1e+15").
  if (str.includes("e") || str.includes("E")) {
    return str
      .replace(/(\.\d*?)0+(?=[eE])/, "$1")
      .replace(/\.(?=[eE])/, "");
  }
  if (str.includes(".")) {
    str = str.replace(/\.?0+$/, "") || "0";
  }
  if (opts.thousandsSeparator) {
    const neg = str.startsWith("-");
    const body = neg ? str.slice(1) : str;
    const [intPart, fracPart] = body.split(".");
    const grouped = groupInteger(intPart!);
    return (neg ? "-" : "") + grouped + (fracPart ? `.${fracPart}` : "");
  }
  return str;
}

export { ParseError, MathError };
