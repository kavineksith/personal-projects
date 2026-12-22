// engine/evaluator/constants.ts
// Mathematical constants exposed to expressions.
//
// ENG-08b fix: constants used to be built from Math.* doubles (~16 significant
// digits), fabricating digits beyond position 16 in a "50 internal digits"
// engine. They are now 50-significant-digit string literals (values verified
// against series computation — see scripts/verify_constants.mjs).

import { Decimal } from "../precision/decimal-config";

export interface ConstantDef {
  name: string;
  value: Decimal;
  description: string;
}

export const CONSTANTS: Record<string, ConstantDef> = {
  pi: {
    name: "pi",
    value: new Decimal("3.1415926535897932384626433832795028841971693993751"),
    description: "Ratio of a circle's circumference to its diameter",
  },
  e: {
    name: "e",
    value: new Decimal("2.7182818284590452353602874713526624977572470937"),
    description: "Euler's number, base of natural logarithm",
  },
  phi: {
    name: "phi",
    value: new Decimal("1.6180339887498948482045868343656381177203091798058"),
    description: "Golden ratio",
  },
  tau: {
    name: "tau",
    value: new Decimal("6.2831853071795864769252867665590057683943387987502"),
    description: "2*pi, ratio of circumference to radius",
  },
  gamma: {
    name: "gamma",
    value: new Decimal("0.57721566490153286060651209008240243104215933593992"),
    description: "Euler-Mascheroni constant",
  },
};

export function getConstant(name: string): ConstantDef | undefined {
  return CONSTANTS[name.toLowerCase()];
}
