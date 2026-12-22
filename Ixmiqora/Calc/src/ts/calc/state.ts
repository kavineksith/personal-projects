// src/ts/calc/state.ts
// Central calculator state machine — a faithful port of v1.x's
// CalculatorContext reducer (React → pure TypeScript; zero behavior change).
//
// Carried-over fixes documented in the original:
//   INT-02  settings are consumed (angle unit, precision, sci-notation,
//           thousands separators, repeat-equals, implicit multiplication,
//           rounding mode).
//   ENG-14  repeat-equals finds the last top-level operator using the
//           engine's tokenizer (not a char scanner).
//   ENG-15  ± unwraps "-(...)" only when the parens are balanced.
//   ENG-17  memory register stored as a string, computed in Decimal.
//   ENG-18  "%" in Standard mode applies percentage semantics.
//   UI-12   CE consumes an incomplete exponent / trailing identifier.
//   UI-13   after an ERROR, any input starts fresh.

import {
  tryEvaluate,
  formatDecimal,
  tokenize,
  Decimal,
  type AngleUnit,
} from "../../../engine/index";

export type CalcMode = "standard" | "scientific" | "advanced";

export interface EngineOptions {
  angleUnit: AngleUnit;
  implicitMultiplication: boolean;
  /** behavior.repeatedEquals — "=" again re-applies the last op. */
  repeatedEquals: boolean;
  displayPrecision: number;
  sciNotation: "auto" | "always" | "never";
  thousandsSeparator: boolean;
}

export interface CalcState {
  expression: string;
  result: string;
  mode: CalcMode;
  angleUnit: AngleUnit;
  /**
   * Settings-derived engine options (formatting + behavior), kept INSIDE the
   * state so the reducer stays pure.
   */
  engineOpts: EngineOptions;
  /** ENG-17: memory kept as an exact decimal string ("0" when empty). */
  memory: string;
  error: string | null;
  justEvaluated: boolean;
  lastOp: string | null;
  lastOperand: string | null;
}

export type CalcAction =
  | { type: "INPUT"; token: string }
  | { type: "CLEAR_ALL" }
  | { type: "CLEAR_ENTRY" }
  | { type: "BACKSPACE" }
  | { type: "EVALUATE" }
  | { type: "SET_MODE"; mode: CalcMode }
  | { type: "SET_ANGLE"; unit: AngleUnit }
  | { type: "SYNC_ENGINE_OPTS"; opts: Omit<EngineOptions, "angleUnit"> }
  | { type: "MEMORY_OP"; op: "MC" | "MR" | "M+" | "M-" | "MS" }
  | { type: "APPLY_FUNCTION"; name: string; wrap?: boolean }
  | { type: "LOAD_EXPRESSION"; expression: string; result?: string }
  | { type: "TOGGLE_SIGN" }
  | { type: "SET_MEMORY"; value: string }
  | { type: "SET_RESULT"; result: string }
  | { type: "CLEAR_ERROR" };

export const INITIAL_CALC_STATE: CalcState = {
  expression: "",
  result: "0",
  mode: "standard",
  angleUnit: "rad",
  engineOpts: {
    angleUnit: "rad",
    implicitMultiplication: true,
    repeatedEquals: true,
    displayPrecision: 12,
    sciNotation: "auto",
    thousandsSeparator: false,
  },
  memory: "0",
  error: null,
  justEvaluated: false,
  lastOp: null,
  lastOperand: null,
};

const OPERATORS = ["+", "-", "*", "/", "%", "^"];

function isOperatorToken(t: string): boolean {
  return OPERATORS.includes(t);
}

function isDigitToken(t: string): boolean {
  return /^[0-9.]$/.test(t);
}

/** ENG-18: Windows-calculator percentage for Standard mode.
 * Replaces the trailing number X:
 *   - after "+" or "-": the percent OF the left operand (200+10% -> 200+20)
 *   - after "*", "/" or no operator: X/100 (50% -> 0.5, 200*10% -> 200*0.1) */
function applyPercent(expr: string): string {
  const m = expr.match(/(\d+\.?\d*(?:[eE][+-]?\d+)?)$/);
  if (!m) return expr + "%"; // no trailing number — let the engine decide
  const numberText = m[1]!;
  const before = expr.slice(0, expr.length - numberText.length);
  const opMatch = before.match(/[+\-*/]\s*$/);
  try {
    const x = new Decimal(numberText);
    if (opMatch) {
      const op = opMatch[0]!.trim();
      if (op === "+" || op === "-") {
        // left operand = everything before the operator
        const left = before.slice(0, before.length - opMatch[0]!.length).trim();
        if (left) {
          const leftValue = tryEvaluate(left, { angleUnit: "rad" });
          if (leftValue.ok) {
            const pct = leftValue.value!.times(x).div(100);
            return before + pct.toString();
          }
        }
        return before + x.div(100).toString();
      }
    }
    return before + x.div(100).toString();
  } catch {
    return expr + "%";
  }
}

function compute(
  expression: string,
  opts: EngineOptions,
): { value: string; error: string | null } {
  const r = tryEvaluate(expression, {
    angleUnit: opts.angleUnit,
    implicitMultiplication: opts.implicitMultiplication,
  });
  if (r.ok) {
    return {
      value: formatDecimal(r.value!, {
        displayPrecision: opts.displayPrecision,
        sciNotation: opts.sciNotation,
        thousandsSeparator: opts.thousandsSeparator,
      }),
      error: null,
    };
  }
  return { value: "Error", error: r.error?.message ?? "Error" };
}

/**
 * ENG-14: find the last top-level BINARY operator using the engine's own
 * tokenizer, so operators inside number literals ("1e-5") or word operators
 * ("mod", "and", "<<") are classified correctly.
 * Returns { op, operand } or null.
 */
export function findLastTopLevelOperator(
  expr: string,
): { op: string; operand: string } | null {
  let tokens;
  try {
    tokens = tokenize(expr);
  } catch {
    return null;
  }
  // walk from the end, tracking paren depth
  let depth = 0;
  let argDepth = 0;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i]!;
    if (t.type === "RPAREN") {
      depth++;
      continue;
    }
    if (t.type === "LPAREN") {
      depth--;
      if (depth < 0) return null; // unbalanced
      continue;
    }
    if (t.type === "COMMA") {
      argDepth++;
      continue;
    }
    if (depth > 0 || argDepth > 0) continue; // inside parens/function args
    if (t.type === "EOF") continue;
    if (t.type === "OPERATOR" && OPERATORS.includes(t.value)) {
      // skip unary sign: at start, or after another operator/open paren/comma
      if (t.value === "-" || t.value === "+") {
        const prev = tokens[i - 1];
        if (
          !prev ||
          prev.type === "EOF" ||
          (prev.type === "OPERATOR" && OPERATORS.includes(prev.value)) ||
          prev.type === "LPAREN" ||
          prev.type === "COMMA"
        ) {
          continue;
        }
      }
      // operand = the source text after this operator
      const operand = expr.slice(t.position + t.value.length).trim();
      if (!operand) return null;
      return { op: t.value, operand };
    }
    if (t.type === "IDENTIFIER" && ["mod", "and", "or", "xor"].includes(t.value.toLowerCase())) {
      const operand = expr.slice(t.position + t.value.length).trim();
      if (!operand) return null;
      return { op: t.value.toLowerCase(), operand };
    }
  }
  return null;
}

/** The reducer, verbatim port of v1.x CalculatorContext.tsx. */
export function reduceCalc(state: CalcState, action: CalcAction): CalcState {
  switch (action.type) {
    case "INPUT": {
      const token = action.token;
      // ENG-18: "%" in Standard mode = percentage, not modulo.
      if (token === "%" && state.mode === "standard" && !state.justEvaluated) {
        return { ...state, expression: applyPercent(state.expression), error: null };
      }
      if (token === "%" && state.mode === "standard" && state.justEvaluated) {
        // percent of the current result
        const pct = (() => {
          try {
            return new Decimal(state.result).div(100).toString();
          } catch {
            return state.result;
          }
        })();
        return { ...state, expression: pct, result: pct, justEvaluated: false, error: null };
      }
      // If a previous evaluation just completed...
      if (state.justEvaluated) {
        // UI-13: after an ERROR, any input starts fresh — never continue
        // building "Error+5" expressions.
        if (state.error) {
          if (isOperatorToken(token)) {
            return { ...state, expression: `0${token}`, justEvaluated: false, error: null };
          }
          return { ...state, expression: token, justEvaluated: false, error: null };
        }
        if (isOperatorToken(token)) {
          // Continue from the result.
          return {
            ...state,
            expression: state.result + token,
            justEvaluated: false,
            error: null,
          };
        }
        if (isDigitToken(token) || token === "(") {
          // Start a fresh expression.
          return { ...state, expression: token, justEvaluated: false, error: null };
        }
        // Functions / constants: start fresh, prefixed.
        return {
          ...state,
          expression: token,
          justEvaluated: false,
          error: null,
        };
      }
      return { ...state, expression: state.expression + token, error: null };
    }
    case "CLEAR_ALL":
      // silently reverted the angle unit to radians (and precision/separators
      // to defaults) while the display kept showing the old unit — e.g. in
      // DEG mode: AC, then sin(100) computed in RADIANS. Settings-derived
      // engine options now survive All Clear.
      return {
        ...INITIAL_CALC_STATE,
        mode: state.mode,
        angleUnit: state.angleUnit,
        memory: state.memory,
        engineOpts: { ...state.engineOpts, angleUnit: state.angleUnit },
      };
    case "CLEAR_ENTRY": {
      // Remove the trailing number / token group.
      const expr = state.expression;
      if (expr.length === 0) return { ...state, result: "0" };
      // UI-12: the trailing number match must also consume an INCOMPLETE
      // exponent ("2+3e" -> "2+", not "2+e"). Also strip a trailing identifier
      // (function/constant name) so CE behaves like "clear entry".
      const m = expr.match(/(?:\d+(?:\.\d*)?(?:[eE][+-]?)?|\.\d+(?:[eE][+-]?)?|[a-zA-Z_][a-zA-Z0-9_]*|\.)$/);
      if (m && m[0]) {
        return { ...state, expression: expr.slice(0, expr.length - m[0].length) };
      }
      return { ...state, expression: expr.slice(0, -1) };
    }
    case "BACKSPACE": {
      if (state.justEvaluated) {
        return { ...state, justEvaluated: false };
      }
      return { ...state, expression: state.expression.slice(0, -1), error: null };
    }
    case "EVALUATE": {
      const expr = state.expression.trim();
      if (!expr) return state;
      // Repeat-equals: if just evaluated and we have a last op+operand, apply.
      if (state.justEvaluated && state.lastOp && state.lastOperand && state.engineOpts.repeatedEquals) {
        const nextExpr = `${state.result}${state.lastOp}${state.lastOperand}`;
        const { value, error } = compute(nextExpr, state.engineOpts);
        return {
          ...state,
          expression: nextExpr,
          result: value,
          error,
          justEvaluated: true,
        };
      }
      const { value, error } = compute(expr, state.engineOpts);
      // Capture last op + operand for repeat-equals (ENG-14: tokenizer-based).
      const last = findLastTopLevelOperator(expr);
      return {
        ...state,
        result: value,
        error,
        justEvaluated: true,
        lastOp: last?.op ?? null,
        lastOperand: last?.operand ?? null,
      };
    }
    case "SET_MODE":
      return { ...state, mode: action.mode };
    case "SET_ANGLE":
      return {
        ...state,
        angleUnit: action.unit,
        engineOpts: { ...state.engineOpts, angleUnit: action.unit },
      };
    case "SYNC_ENGINE_OPTS":
      return { ...state, engineOpts: { ...state.engineOpts, ...action.opts } };
    case "MEMORY_OP": {
      // ENG-17: memory arithmetic in Decimal on the string register —
      // MS on a 30-digit result no longer truncates to 16 digits.
      const mem = (() => {
        try {
          return new Decimal(state.memory);
        } catch {
          return new Decimal(0);
        }
      })();
      const current = (() => {
        try {
          const d = new Decimal(state.result);
          return d.isFinite() ? d : new Decimal(0);
        } catch {
          return new Decimal(0);
        }
      })();
      switch (action.op) {
        case "MC":
          return { ...state, memory: "0" };
        case "MR":
          return {
            ...state,
            expression: state.justEvaluated
              ? state.memory
              : state.expression + state.memory,
            justEvaluated: false,
          };
        case "M+":
          return { ...state, memory: mem.plus(current).toString() };
        case "M-":
          return { ...state, memory: mem.minus(current).toString() };
        case "MS":
          return { ...state, memory: current.toString() };
        default:
          return state;
      }
    }
    case "APPLY_FUNCTION": {
      const name = action.name;
      if (action.wrap) {
        // Wrap the current expression: name(expr)
        if (state.justEvaluated || !state.expression) {
          return {
            ...state,
            expression: `${name}(${state.result})`,
            justEvaluated: false,
            error: null,
          };
        }
        return {
          ...state,
          expression: `${name}(${state.expression})`,
          error: null,
        };
      }
      // Append a function call with empty args placeholder.
      return {
        ...state,
        expression: (state.justEvaluated ? "" : state.expression) + `${name}(`,
        justEvaluated: false,
        error: null,
      };
    }
    case "LOAD_EXPRESSION":
      return {
        ...state,
        expression: action.expression,
        result: action.result ?? state.result,
        justEvaluated: false,
        error: null,
      };
    case "TOGGLE_SIGN": {
      const expr = state.justEvaluated ? state.result : state.expression;
      // Try to wrap the whole expression in -( ... ) if non-empty.
      if (!expr) return state;
      // ENG-15: only unwrap "-(...)" when the outer parens are BALANCED.
      // ALWAYS 0 — so every "-(" expression was classified "unbalanced" and
      // the unwrap was dead code (± never unwrapped anything). The scan now
      // starts after the leading "-(" and requires the matching ")" at the
      // very end.
      if (expr.startsWith("-(") && expr.endsWith(")")) {
        let depth = 0;
        let balanced = true;
        for (let i = 1; i < expr.length; i++) {
          if (expr[i] === "(") depth++;
          else if (expr[i] === ")") depth--;
          if (depth === 0 && i < expr.length - 1) {
            balanced = false; // outer parens close before the end
            break;
          }
        }
        if (balanced && depth === 0) {
          return { ...state, expression: expr.slice(2, -1), justEvaluated: false };
        }
      }
      return { ...state, expression: `-(${expr})`, justEvaluated: false };
    }
    case "SET_MEMORY":
      return { ...state, memory: action.value };
    case "SET_RESULT":
      return { ...state, result: action.result, justEvaluated: true };
    case "CLEAR_ERROR":
      return { ...state, error: null };
    default:
      return state;
  }
}

/** Live preview value for the current expression (LcdDisplay's secondary
 * line). Returns null when there is nothing useful to preview. */
export function computePreview(
  state: CalcState,
  opts: {
    implicitMultiplication: boolean;
    displayPrecision: number;
    sciNotation: "auto" | "always" | "never";
    thousandsSeparator: boolean;
  },
): { value: string; error: string | null } | null {
  if (state.expression.trim().length === 0 || state.justEvaluated) return null;
  const r = tryEvaluate(state.expression, {
    angleUnit: state.angleUnit,
    implicitMultiplication: opts.implicitMultiplication,
  });
  return r.ok
    ? {
        value: formatDecimal(r.value!, {
          displayPrecision: opts.displayPrecision,
          sciNotation: opts.sciNotation,
          thousandsSeparator: opts.thousandsSeparator,
        }),
        error: null,
      }
    : { value: "", error: r.error?.message ?? "Error" };
}
