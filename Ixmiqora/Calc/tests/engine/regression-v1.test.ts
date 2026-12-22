// src/engine/__tests__/regression-v1.test.ts
// Each block references the defect ID from the pre-release math-engine

import { describe, it, expect } from "vitest";
import { safeEvaluate, formatResult } from "../../engine/evaluator/evaluator";
import { tokenize } from "../../engine/tokenizer/tokenizer";
import { parseExpression } from "../../engine/parser/parser";
import { toFractionString, toMixedNumberString } from "../../engine/advanced/fractions";
import { describeAll, parseNumberList } from "../../engine/advanced/statistics";
import { numberTheory } from "../../engine/advanced/number-theory";
import { parsePrefixed, toBase } from "../../engine/advanced/programmer";
import Decimal from "../../engine/precision/decimal-config";

const ev = (expr: string, angleUnit: "deg" | "rad" = "rad") =>
  safeEvaluate(expr, { angleUnit });
const text = (expr: string, angleUnit: "deg" | "rad" = "rad") =>
  ev(expr, angleUnit).text;

describe("ENG-01 — fractions (crashed 100% before)", () => {
  it("converts decimals to reduced fractions", () => {
    expect(toFractionString(new Decimal("0.75"))).toBe("3/4");
    expect(toFractionString(new Decimal("2.75"))).toBe("11/4");
    expect(toFractionString(new Decimal("0.125"))).toBe("1/8");
    expect(toFractionString(new Decimal("0.5"))).toBe("1/2");
  });
  it("produces mixed numbers", () => {
    expect(toMixedNumberString(new Decimal("2.75"))).toBe("2 3/4");
    expect(toMixedNumberString(new Decimal("-0.5"))).toBe("-0 1/2");
  });
  it("handles tiny values without throwing", () => {
    expect(typeof toFractionString(new Decimal("1e-40"))).toBe("string");
  });
});

describe("ENG-02 — exact big-integer arithmetic (no float64 leakage)", () => {
  it("isprime is exact beyond 2^53", () => {
    expect(text("isprime(1000000000000000003)")).toBe("1"); // prime
    expect(text("isprime(1000000000000000001)")).toBe("0"); // composite
  });
  it("pfact factors the RIGHT number", () => {
    const r = ev("pfact(1000000000000000005)");
    // either exact (product of factors) or honest "too large" refusal —
    // never a factorization of a DIFFERENT (rounded) number
    expect(
      r.ok &&
        (r.value!.toString() === "1000000000000000005" ||
         r.error?.message.includes("too large")),
    ).toBe(true);
  });
  it("p/c are exact beyond 2^53", () => {
    expect(ev("p(1000000000000000, 2)").value!.toString()).toBe(
      "999999999999999000000000000000",
    );
    expect(ev("c(10000000000000001, 2)").value!.toString()).toBe(
      "50000000000000005000000000000000",
    );
  });
  it("gcd/lcm are exact beyond 2^53", () => {
    expect(ev("gcd(9007199254740993, 2)").value!.toString()).toBe("1");
    expect(ev("lcm(1000000000000000003, 2)").value!.toString()).toBe(
      "2000000000000000006",
    );
  });
  it("factorial is exact (30!)", () => {
    expect(ev("30!").value!.toString()).toBe(
      "265252859812191058636308480000000",
    );
  });
});

describe("ENG-03 — odd roots of negative numbers", () => {
  it("root/nthroot return real negative results", () => {
    expect(text("root(-8,3)")).toBe("-2");
    expect(text("nthroot(-27,3)")).toBe("-3");
  });
  it("even roots of negatives still error", () => {
    expect(ev("root(-16,4)").ok).toBe(false);
  });
  it("zeroth root errors", () => {
    expect(ev("root(5,0)").ok).toBe(false);
  });
});

describe("ENG-04/ENG-12 — statistics display", () => {
  it("does not truncate exponents (3e20 stays 3e20)", () => {
    expect(describeAll([1e20, 2e20]).sum).toBe("3e+20");
    expect(describeAll([5e19, 5e19]).sum).toBe("1e+20");
    expect(describeAll([1.5e21, 1]).mean).toBe("7.5e+20");
  });
  it("single-value dataset: sample variance is null, not NaN", () => {
    const s = describeAll([42]);
    expect(s.varianceSample).toBeNull();
    expect(s.stddevSample).toBeNull();
    expect(s.variancePopulation).toBe("0");
  });
  it("parseNumberList rejects non-decimal junk", () => {
    expect(() => parseNumberList("0x10")).toThrow();
    expect(parseNumberList("1 2.5 -3")).toEqual([1, 2.5, -3]);
  });
});

describe("ENG-05 — trig poles and exact angles", () => {
  it("tan errors at 90°/270° (no 1.6e16 garbage)", () => {
    expect(ev("tan(90)", "deg").ok).toBe(false);
    expect(ev("tan(270)", "deg").ok).toBe(false);
  });
  it("sin/cos/tan are exact at standard angles in DEG", () => {
    expect(text("sin(180)", "deg")).toBe("0");
    expect(text("cos(90)", "deg")).toBe("0");
    expect(text("tan(180)", "deg")).toBe("0");
    expect(text("tan(45)", "deg")).toBe("1");
  });
  it("RAD-mode poles are detected", () => {
    expect(ev(`tan(${Math.PI / 2})`).ok).toBe(false);
    expect(text(`sin(${Math.PI})`)).toBe("0");
  });
});

describe("ENG-06 — gamma poles", () => {
  it("negative integers are undefined, not garbage", () => {
    expect(ev("gamma(-1)").ok).toBe(false);
    expect(ev("gamma(-2)").ok).toBe(false);
    expect(ev("gamma(0)").ok).toBe(false);
  });
  it("valid values still work", () => {
    expect(ev("gamma(5.5)").ok).toBe(true);
    expect(text("gamma(-0.5)")).toMatch(/^-3\.54490770181/);
  });
});

describe("ENG-07/ENG-08 — tokenizer rejects typos", () => {
  it("malformed decimals error instead of evaluating", () => {
    expect(ev("1.2.3").ok).toBe(false);
    expect(ev("1.2.3.4").ok).toBe(false);
    expect(ev("3 .5").ok).toBe(false);
  });
  it("bare exponent markers error instead of ×e", () => {
    expect(ev("2e").ok).toBe(false);
    expect(ev("1e+").ok).toBe(false);
  });
  it("valid scientific notation still works", () => {
    expect(text("2e5")).toBe("200000");
    expect(ev("2e-5").ok).toBe(true);
    expect(text("1.5e3")).toBe("1500");
  });
});

describe("ENG-08b — constants carry 50 significant digits", () => {
  it("pi/e/phi/tau/gamma start with 50-digit literals", () => {
    expect(ev("pi").value!.toString()).toMatch(/^3\.1415926535897932384626433832795028841971693993751/);
    expect(ev("e").value!.toString()).toMatch(/^2\.71828182845904523536028747135266249775724709(37|369996)/);
    expect(ev("phi").value!.toString()).toMatch(/^1\.61803398874989484820458683436563811772030917980(58|57)/);
  });
});

describe("ENG-10 — fact on non-integers uses Γ(x+1)", () => {
  it("fact(20) is exactly 20!", () => {
    expect(ev("fact(20)").value!.toString()).toBe("2432902008176640000");
  });
  it("fact(20.5) differs from fact(20)", () => {
    expect(ev("fact(20.5)").value!.toString()).not.toBe(
      ev("fact(20)").value!.toString(),
    );
  });
  it("fact(0.5) ≈ √π/2·… (0.8862…)", () => {
    expect(text("fact(0.5)")).toMatch(/^0\.88622692545/);
  });
});

describe("ENG-11 — display formatting strips scientific-notation zeros", () => {
  it("10^15 renders as 1e+15 (not 1.00000000000e+15)", () => {
    expect(text("10^15")).toBe("1e+15");
    expect(text("10^16")).toBe("1e+16");
    expect(text("1e-10")).toBe("1e-10");
    expect(text("1.5*10^15")).toBe("1.5e+15");
  });
  it("plain notation is unaffected", () => {
    expect(text("0.1+0.2")).toBe("0.3");
    expect(text("1/3")).toBe("0.333333333333");
  });
});

describe("ENG-13 — implicit multiplication precedence", () => {
  it("1/2 3 = 1.5 (implicit × binds like explicit ×, not tighter)", () => {
    expect(text("1/2 3")).toBe("1.5");
  });
  it("2 3 and 2pi still work", () => {
    expect(text("2 3")).toBe("6");
    expect(ev("2pi").ok).toBe(true);
  });
  it("implicit multiplication can be disabled (INT-02)", () => {
    expect(safeEvaluate("2 3", { implicitMultiplication: false }).ok).toBe(false);
    expect(safeEvaluate("2 3", { implicitMultiplication: true }).ok).toBe(true);
  });
});

describe("ENG-16 — nesting depth cap", () => {
  it("5000-deep parens give a friendly error, not a stack overflow", () => {
    const deep = "(".repeat(5000) + "1" + ")".repeat(5000);
    const r = ev(deep);
    expect(r.ok).toBe(false);
    expect(r.error?.message).toContain("nested too deeply");
  });
  it("150-deep parens still evaluate", () => {
    const ok = "(".repeat(150) + "1" + ")".repeat(150);
    expect(ev(ok).ok).toBe(true);
  });
});

describe("ENG-09 — number-theory helpers accept strings (no Number() round-trip)", () => {
  it("isPrime/gcd exact for >2^53 string inputs", () => {
    expect(numberTheory.isPrime("1000000000000000003")).toBe(true);
    expect(numberTheory.gcd("9007199254740993", "2")).toBe("1");
  });
  it("perm/comb exact for string inputs", () => {
    expect(numberTheory.perm("1000000000000000", "2")).toBe(
      "999999999999999000000000000000",
    );
    expect(numberTheory.comb("10000000000000001", "2")).toBe(
      "50000000000000005000000000000000",
    );
  });
  it("factorisation groups repeated factors", () => {
    expect(numberTheory.primeFactorizationString("360")).toBe("2^3 × 3^2 × 5");
  });
});

describe("UI-16 — programmer round-trip", () => {
  it("unsigned hex input maps to its signed value", () => {
    expect(parsePrefixed("0xFFFFFFFF")).toBe(-1);
    expect(parsePrefixed("0x7FFFFFFF")).toBe(2147483647);
    expect(toBase(-1, 16)).toBe("FFFFFFFF");
  });
  it("unsigned binary input round-trips", () => {
    expect(parsePrefixed("0b" + "1".repeat(32))).toBe(-1);
  });
});

describe("INT-02 — display formatting options", () => {
  it("displayPrecision is honored", () => {
    expect(formatResult(new Decimal("1").div(3), { displayPrecision: 6 })).toBe("0.333333");
    expect(formatResult(new Decimal("1").div(3), { displayPrecision: 15 })).toBe("0.333333333333333");
  });
  it("sciNotation always/never", () => {
    expect(formatResult(new Decimal("1000"), { sciNotation: "always" })).toBe("1e+3");
    expect(formatResult(new Decimal("1e20"), { sciNotation: "never" })).toBe("100000000000000000000");
  });
  it("thousandsSeparator groups integers", () => {
    expect(formatResult(new Decimal("1234567.89"), { thousandsSeparator: true })).toBe("1,234,567.89");
    expect(formatResult(new Decimal("-9876543"), { thousandsSeparator: true })).toBe("-9,876,543");
  });
});

describe("Regressions — verified-correct behaviors must not break", () => {
  it("arithmetic core", () => {
    expect(text("0.1+0.2")).toBe("0.3");
    expect(text("1/3*3")).toBe("1");
    expect(text("-2^2")).toBe("-4");
    expect(text("2^3^2")).toBe("512");
    expect(text("2^-2")).toBe("0.25");
  });
  it("modulo semantics", () => {
    expect(text("8 mod 3")).toBe("2");
    expect(text("-8 mod 3")).toBe("1");
    expect(text("-8 % 3")).toBe("-2");
  });
  it("bitwise words and shifts", () => {
    expect(text("1<<2")).toBe("4");
    expect(text("10>>1")).toBe("5");
    expect(text("not 5")).toBe("-6");
  });
  it("tokenizer/parser basics", () => {
    const toks = tokenize("1.5e3 + sin(x");
    expect(toks[0]).toEqual({ type: "NUMBER", value: "1.5e3", position: 0 });
    expect(() => tokenize("1 $ 2")).toThrow();
    expect(() => parseExpression("2+")).toThrow();
  });
  it("logb and logs", () => {
    expect(text("logb(8,2)")).toBe("3");
    expect(text("logb(0.25,0.5)")).toBe("2");
    expect(text("log10(1000)")).toBe("3");
  });
});
