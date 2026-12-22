// tests/app/calc-state.test.ts
// Regression tests for the ported calculator state machine — pinning the

import { describe, it, expect } from "vitest";
import { reduceCalc, INITIAL_CALC_STATE, findLastTopLevelOperator, type CalcState } from "../../src/ts/calc/state";

const base = (over: Partial<CalcState> = {}): CalcState => ({
  ...structuredClone(INITIAL_CALC_STATE),
  ...over,
});

describe("calculator state machine (v1.x behavior parity)", () => {
  it("digits build an expression; operators continue from the result", () => {
    let s = base();
    for (const t of ["2", "+", "3"]) s = reduceCalc(s, { type: "INPUT", token: t });
    expect(s.expression).toBe("2+3");
    s = reduceCalc(s, { type: "EVALUATE" });
    expect(s.result).toBe("5");
    expect(s.justEvaluated).toBe(true);
    // operator after "=" continues from the result (UI-13 family behavior)
    s = reduceCalc(s, { type: "INPUT", token: "+" });
    expect(s.expression).toBe("5+");
  });

  it("repeat-equals re-applies the last operation (ENG-14: tokenizer-based)", () => {
    let s = base();
    for (const t of ["5", "+", "3"]) s = reduceCalc(s, { type: "INPUT", token: t });
    s = reduceCalc(s, { type: "EVALUATE" });
    expect(s.result).toBe("8");
    s = reduceCalc(s, { type: "EVALUATE" });
    expect(s.expression).toBe("8+3");
    expect(s.result).toBe("11");
  });

  it("repeat-equals finds the real operator inside 1e-5 (ENG-14 regression)", () => {
    const last = findLastTopLevelOperator("2e-5");
    expect(last).toBeNull(); // the "-" is part of the number, not an operator
    const last2 = findLastTopLevelOperator("2+1e-5");
    expect(last2?.op).toBe("+");
    expect(last2?.operand).toBe("1e-5");
  });

  it("error input starts fresh (UI-13)", () => {
    let s = base();
    for (const t of ["1", "/", "0"]) s = reduceCalc(s, { type: "INPUT", token: t });
    s = reduceCalc(s, { type: "EVALUATE" });
    expect(s.error).toBeTruthy();
    s = reduceCalc(s, { type: "INPUT", token: "5" });
    expect(s.expression).toBe("5");
  });

  it("percentage semantics in standard mode (ENG-18)", () => {
    let s = base({ mode: "standard" });
    for (const t of ["2", "0", "0", "+", "1", "0"]) s = reduceCalc(s, { type: "INPUT", token: t });
    s = reduceCalc(s, { type: "INPUT", token: "%" });
    expect(s.expression).toBe("200+20"); // 10% of 200
  });

  it("± unwraps balanced -( … ) only (ENG-15)", () => {
    let s = base();
    for (const t of ["-", "(", "5", ")"]) s = reduceCalc(s, { type: "INPUT", token: t });
    s = reduceCalc(s, { type: "TOGGLE_SIGN" });
    expect(s.expression).toBe("5");
    // unbalanced: -(5)*(3) must NOT unwrap to the corrupted 5)*(3
    s = base({ expression: "-(5)*(3)", justEvaluated: false });
    s = reduceCalc(s, { type: "TOGGLE_SIGN" });
    expect(s.expression).toBe("-(-(5)*(3))");
  });

  it("memory arithmetic is exact on long decimals (ENG-17)", () => {
    let s = base({ result: "0.12345678901234567890123456789", justEvaluated: true });
    s = reduceCalc(s, { type: "MEMORY_OP", op: "MS" });
    expect(s.memory).toBe("0.12345678901234567890123456789");
    s = reduceCalc(s, { type: "MEMORY_OP", op: "M+" });
    expect(s.memory.startsWith("0.24691357802469135780246913578")).toBe(true);
  });

  it("CE consumes an incomplete exponent (UI-12)", () => {
    let s = base({ expression: "2+3e" });
    s = reduceCalc(s, { type: "CLEAR_ENTRY" });
    expect(s.expression).toBe("2+");
  });

  it("MR appends to the expression, or replaces it after =", () => {
    let s = base({ expression: "5+", memory: "42" });
    s = reduceCalc(s, { type: "MEMORY_OP", op: "MR" });
    expect(s.expression).toBe("5+42");
    s = reduceCalc(s, { type: "EVALUATE" });
    s = reduceCalc(s, { type: "MEMORY_OP", op: "MR" });
    expect(s.expression).toBe("42");
  });
});

describe("v2.0 audit fixes", () => {
  it("AF-01: AC preserves the engine options (angle unit no longer reverts to radians)", () => {
    let s = base();
    s = reduceCalc(s, { type: "SET_ANGLE", unit: "deg" });
    s = reduceCalc({
      ...s,
      expression: "sin(100)",
      engineOpts: { ...s.engineOpts, displayPrecision: 20 },
    }, { type: "EVALUATE" });
    expect(s.result).toBe("0.984807753012208"); // sin(100°), ~16-digit transcendental precision (documented)
    s = reduceCalc(s, { type: "CLEAR_ALL" });
    // v1.x BUG: engineOpts silently reverted to radians + precision 12
    expect(s.angleUnit).toBe("deg");
    expect(s.engineOpts.angleUnit).toBe("deg");
    expect(s.engineOpts.displayPrecision).toBe(20);
  });
});
