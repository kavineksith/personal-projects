// engine/__tests__/number-theory.test.ts
import { describe, it, expect } from "vitest";
import { calculate } from "../../engine/index";
import {
  numberTheory,
  toBigInt,
  NT_INPUT_DIGIT_LIMIT,
} from "../../engine/advanced/number-theory";
import { EvaluationError } from "../../engine/parser/errors";

describe("number theory", () => {
  it("gcd(12, 18) = 6", () => {
    const r = calculate("gcd(12, 18)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("6");
  });

  it("gcd(12, 18, 24) = 6 (variadic)", () => {
    const r = calculate("gcd(12, 18, 24)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("6");
  });

  it("lcm(4, 6) = 12", () => {
    const r = calculate("lcm(4, 6)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("12");
  });

  it("isprime(7) = 1", () => {
    const r = calculate("isprime(7)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("1");
  });

  it("isprime(8) = 0", () => {
    const r = calculate("isprime(8)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("0");
  });

  it("isprime(2) = 1", () => {
    const r = calculate("isprime(2)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("1");
  });

  it("isprime(1) = 0", () => {
    const r = calculate("isprime(1)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("0");
  });

  it("pfact(12) = 2*2*3 = 12 (product of primes)", () => {
    const r = calculate("pfact(12)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("12");
  });

  it("P(5, 2) = 20 permutations", () => {
    const r = calculate("p(5, 2)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("20");
  });

  it("C(5, 2) = 10 combinations", () => {
    const r = calculate("c(5, 2)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("10");
  });

  it("C(10, 0) = 1", () => {
    const r = calculate("c(10, 0)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("1");
  });

  it("C(10, 10) = 1", () => {
    const r = calculate("c(10, 10)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("1");
  });

  it("C(20, 10) = 184756", () => {
    const r = calculate("c(20, 10)");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe("184756");
  });
});

describe("R3-CALC-001 — number-theory input cap (10^1000)", () => {
  // Exactly at the cap (10^1000 = 1001 digits) and one digit beyond it.
  const atCap = "1" + "0".repeat(NT_INPUT_DIGIT_LIMIT - 1);
  const over = "9".repeat(NT_INPUT_DIGIT_LIMIT + 1);

  /** Assert fn() throws the typed EXPONENT_TOO_LARGE input-cap error. */
  const expectInputCap = (fn: () => unknown) => {
    try {
      fn();
      expect.unreachable("expected EXPONENT_TOO_LARGE");
    } catch (e) {
      expect(e).toBeInstanceOf(EvaluationError);
      expect((e as EvaluationError).code).toBe("EXPONENT_TOO_LARGE");
      expect((e as EvaluationError).message).toContain("too large");
    }
  };

  it("all Advanced-panel number-theory functions reject inputs beyond the cap", () => {
    expectInputCap(() => numberTheory.isPrime(over));
    expectInputCap(() => numberTheory.primeFactorizationString(over));
    expectInputCap(() => numberTheory.gcd(over, "6"));
    expectInputCap(() => numberTheory.gcd("6", over));
    expectInputCap(() => numberTheory.lcm(over, "6"));
    expectInputCap(() => numberTheory.perm(over, "2"));
    expectInputCap(() => numberTheory.comb("6", over));
  });

  it("boundary: 1001-digit inputs are still accepted", () => {
    expect(atCap.length).toBe(NT_INPUT_DIGIT_LIMIT);
    expect(toBigInt(atCap)).toBe(10n ** 1000n);
    // 10^1000 = 2^1000 × 5^1000 — composite, smooth, factors in microseconds.
    expect(numberTheory.isPrime(atCap)).toBe(false);
    expect(numberTheory.primeFactorizationString(atCap)).toBe("2^1000 × 5^1000");
    expect(numberTheory.gcd(atCap, "1")).toBe("1");
    expect(numberTheory.perm(atCap, "1")).toBe(atCap);
    expect(numberTheory.comb(atCap, "1")).toBe(atCap);
  });

  it("one digit beyond the cap is rejected (sign does not count as a digit)", () => {
    expectInputCap(() => toBigInt("9".repeat(NT_INPUT_DIGIT_LIMIT + 1)));
    expectInputCap(() => toBigInt("-" + "9".repeat(NT_INPUT_DIGIT_LIMIT + 1)));
  });

  it("huge garbage input cannot bloat the error message (DOMAIN_ERROR preview is truncated)", () => {
    let msg = "";
    try {
      toBigInt("1x".repeat(50000));
    } catch (e) {
      expect(e).toBeInstanceOf(EvaluationError);
      msg = (e as EvaluationError).message;
    }
    expect(msg).toContain("must be an integer");
    expect(msg.length).toBeLessThan(200);
  });

  it("engine envelope is unchanged: 1000-digit expressions still evaluate", () => {
    const pf = calculate("pfact(1e999)");
    expect(pf.ok).toBe(true);
    if (pf.ok) expect(pf.display).toBe("1e+999");
    const g = calculate("gcd(1e999, 1e998)");
    expect(g.ok).toBe(true);
    if (g.ok) expect(g.display).toBe("1e+998");
    const ip = calculate("isprime(1e999)");
    expect(ip.ok).toBe(true);
    if (ip.ok) expect(ip.value.toString()).toBe("0");
  });

  it("perm/comb result cap still enforced alongside the input cap (CALC-001 regression)", () => {
    const p = calculate("p(999999999999999999, 20000)");
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.error.code).toBe("EXPONENT_TOO_LARGE");
    const c = calculate("c(999999999999999999, 10000)");
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.error.code).toBe("EXPONENT_TOO_LARGE");
  });
});
