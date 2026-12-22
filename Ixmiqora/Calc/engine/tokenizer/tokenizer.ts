// engine/tokenizer/tokenizer.ts
// Converts an expression string into a stream of tokens.
// Supports:
//   - integers, decimals, scientific notation (1.5E3, 2.5e-2)
//   - identifiers (function names / constants) [a-zA-Z_][a-zA-Z0-9_]*
//   - operators: + - * / ^ % ! (unary ! is factorial postfix)
//   - parentheses, commas
//   - implicit multiplication marker handled by parser (e.g. 2(3+1), 2pi)
//
// ENG-07 fix: "1.2.3" used to tokenize as NUMBER(1.2) NUMBER(.3) and silently
// evaluate to 0.36 via implicit multiplication. A number token that *starts*
// with "." directly after another number token is now a tokenize error.
// ENG-08 fix: "2e" used to tokenize as NUMBER(2) IDENTIFIER(e) and silently
// evaluate to 2×e. An 'e'/'E' immediately following digits that cannot form a
// valid exponent is now a tokenize error.

import { Token } from "./token";
import { TokenizeError } from "../parser/errors";

const OPERATORS = new Set(["+", "-", "*", "/", "^", "%", "!"]);

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = source.length;
  let prev: Token | undefined; // last emitted non-EOF token

  while (i < n) {
    const ch = source[i];

    // skip whitespace
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // number — integer, decimal, scientific notation
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(source[i + 1] ?? ""))) {
      // ENG-07: ".3" may not start a number right after another number
      // ("1.2.3" must be an error, not 1.2 × 0.3).
      if (ch === "." && prev?.type === "NUMBER") {
        throw new TokenizeError(
          `Invalid number '.${source[i + 1]}' — a second decimal point or number cannot follow '${prev.value}'`,
          i
        );
      }
      let j = i;
      let sawDot = false;
      let sawE = false;
      while (j < n) {
        const c = source[j];
        if (/[0-9]/.test(c)) {
          j += 1;
          continue;
        }
        if (c === "." && !sawDot && !sawE) {
          sawDot = true;
          j += 1;
          continue;
        }
        if ((c === "e" || c === "E") && !sawE) {
          // peek next to ensure it's exponent
          const next = source[j + 1];
          if (/[0-9]/.test(next ?? "") || ((next === "+" || next === "-") && /[0-9]/.test(source[j + 2] ?? ""))) {
            sawE = true;
            j += 1;
            if (next === "+" || next === "-") j += 1;
            continue;
          }
          break;
        }
        break;
      }
      const value = source.slice(i, j);
      // final validation
      if (!/^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?$/.test(value) && !/^[0-9]+\.?[0-9]*([eE][+-]?[0-9]+)?$/.test(value)) {
        throw new TokenizeError(`Invalid number '${value}'`, i);
      }
      // ENG-08: "2e" / "1e+" — an adjacent 'e'/'E' that could not start a
      // valid exponent is a typo, not implicit multiplication by Euler's e.
      const stop = source[j];
      if (!sawE && (stop === "e" || stop === "E")) {
        throw new TokenizeError(
          `Invalid number '${value}${stop}' — expected exponent digits after '${stop}'`,
          j
        );
      }
      tokens.push({ type: "NUMBER", value, position: i });
      prev = tokens[tokens.length - 1];
      i = j;
      continue;
    }

    // identifier
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < n && /[a-zA-Z0-9_]/.test(source[j])) j += 1;
      const value = source.slice(i, j);
      tokens.push({ type: "IDENTIFIER", value, position: i });
      prev = tokens[tokens.length - 1];
      i = j;
      continue;
    }

    // operators (single-char). Note: "!" handled here as a postfix operator.
    if (OPERATORS.has(ch)) {
      tokens.push({ type: "OPERATOR", value: ch, position: i });
      prev = tokens[tokens.length - 1];
      i += 1;
      continue;
    }

    // multi-char operators: << >>
    if (ch === "<" && source[i + 1] === "<") {
      tokens.push({ type: "OPERATOR", value: "<<", position: i });
      prev = tokens[tokens.length - 1];
      i += 2;
      continue;
    }
    if (ch === ">" && source[i + 1] === ">") {
      tokens.push({ type: "OPERATOR", value: ">>", position: i });
      prev = tokens[tokens.length - 1];
      i += 2;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "LPAREN", value: ch, position: i });
      prev = tokens[tokens.length - 1];
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "RPAREN", value: ch, position: i });
      prev = tokens[tokens.length - 1];
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "COMMA", value: ch, position: i });
      prev = tokens[tokens.length - 1];
      i += 1;
      continue;
    }

    throw new TokenizeError(`Unexpected character '${ch}'`, i);
  }

  tokens.push({ type: "EOF", value: "", position: n });
  return tokens;
}
