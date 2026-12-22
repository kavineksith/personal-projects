// src/ts/keyboard.ts
// Global keyboard listener — the v1.x useKeyboard port PLUS the v2.0
// app-level shortcuts.
//
// Calculator keys (v1.x, unchanged):
//   0-9 .  digits/decimal · + - * / % ^ ! ( ) , arithmetic/symbols
//   Enter/= evaluate · Escape all-clear · Backspace delete-last ·
//   Delete clear-entry (INT-06) · p π · e e · m memory recall (MR)
//
// App-level keys (NEW in v2.0):
//   Alt+H open history · Alt+S open settings · Alt+T focus theme picker ·
//   ? or F1 shortcuts help (Settings → Keyboard Shortcuts) ·
//   Ctrl+1/2/3 switch mode
//
// DESIGN NOTE: app-level letters are Alt-prefixed on purpose. The v1.x
// calculator keys already claim p / e / m as single-letter inputs, and
// scientific function names are typed letter-by-letter — a bare "s" for
// settings would make "sin(" impossible to type on any keyboard. Alt+<key>
// never collides with expression typing.
//
// All bindings are ignored while typing in inputs / textareas /
// contenteditable (v1.x rule). Ctrl/Meta shortcuts stay intact (browser
// shortcuts are never hijacked).

import type { CalcStore } from "./stores";

export interface KeyboardActions {
  openHistory(): void;
  openSettings(tab?: string): void;
  focusThemePicker(): void;
  setMode(mode: "standard" | "scientific" | "advanced"): void;
}

export function initKeyboard(calc: CalcStore, actions: KeyboardActions): void {
  $(window).on("keydown", (e: JQuery.KeyDownEvent) => {
    // Don't hijack typing in inputs / textareas / contenteditable.
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
    const k = e.key;

    // ---- v2.0 app-level shortcuts --------------------------------------
    if (e.ctrlKey || e.metaKey) {
      if (k === "1") {
        e.preventDefault();
        actions.setMode("standard");
        return;
      }
      if (k === "2") {
        e.preventDefault();
        actions.setMode("scientific");
        return;
      }
      if (k === "3") {
        e.preventDefault();
        actions.setMode("advanced");
        return;
      }
      return; // never hijack other browser shortcuts
    }

    if (e.altKey) {
      if (k === "h" || k === "H") {
        e.preventDefault();
        actions.openHistory();
        return;
      }
      if (k === "s" || k === "S") {
        e.preventDefault();
        actions.openSettings();
        return;
      }
      if (k === "t" || k === "T") {
        e.preventDefault();
        actions.focusThemePicker();
        return;
      }
      return;
    }
    if (k === "F1" || (k === "?" && e.shiftKey)) {
      e.preventDefault();
      actions.openSettings("shortcuts");
      return;
    }

    // ---- v1.x calculator keys ------------------------------------------
    if (/^[0-9.]$/.test(k)) {
      calc.dispatch({ type: "INPUT", token: k });
      e.preventDefault();
      return;
    }
    if (k === "+" || k === "-" || k === "*" || k === "/") {
      calc.dispatch({ type: "INPUT", token: k });
      e.preventDefault();
      return;
    }
    if (k === "%") {
      calc.dispatch({ type: "INPUT", token: "%" });
      e.preventDefault();
      return;
    }
    if (k === "^") {
      calc.dispatch({ type: "INPUT", token: "^" });
      e.preventDefault();
      return;
    }
    if (k === "!") {
      calc.dispatch({ type: "INPUT", token: "!" });
      e.preventDefault();
      return;
    }
    if (k === "(" || k === ")") {
      calc.dispatch({ type: "INPUT", token: k });
      e.preventDefault();
      return;
    }
    if (k === ",") {
      calc.dispatch({ type: "INPUT", token: "," });
      e.preventDefault();
      return;
    }
    if (k === "Enter" || k === "=") {
      calc.dispatch({ type: "EVALUATE" });
      e.preventDefault();
      return;
    }
    if (k === "Escape") {
      calc.dispatch({ type: "CLEAR_ALL" });
      e.preventDefault();
      return;
    }
    if (k === "Backspace") {
      calc.dispatch({ type: "BACKSPACE" });
      e.preventDefault();
      return;
    }
    // INT-06: Delete is the keyboard Clear-Entry shortcut.
    if (k === "Delete") {
      calc.dispatch({ type: "CLEAR_ENTRY" });
      e.preventDefault();
      return;
    }
    if (k === "p" || k === "P") {
      calc.dispatch({ type: "INPUT", token: "pi" });
      e.preventDefault();
      return;
    }
    if (k === "e" || k === "E") {
      // 'E' could be a scientific-notation marker mid-number; the tokenizer
      // handles that. As a standalone key, treat as the constant.
      calc.dispatch({ type: "INPUT", token: "e" });
      e.preventDefault();
      return;
    }
    if (k === "m" || k === "M") {
      calc.dispatch({ type: "MEMORY_OP", op: "MR" });
      e.preventDefault();
      return;
    }
  });
}

/** The shortcuts table rendered in Settings → Keyboard Shortcuts. */
export const SHORTCUTS: { key: string; action: string }[] = [
  { key: "0-9", action: "Digit input" },
  { key: ".", action: "Decimal point" },
  { key: "+ - * /", action: "Arithmetic operators" },
  { key: "%", action: "Modulo / percentage (Standard mode)" },
  { key: "^", action: "Power" },
  { key: "!", action: "Factorial (postfix)" },
  { key: "( )", action: "Parentheses" },
  { key: ",", action: "Function argument separator" },
  { key: "Enter / =", action: "Evaluate" },
  { key: "Escape", action: "All clear (AC)" },
  { key: "Backspace", action: "Delete last token" },
  { key: "Delete", action: "Clear entry (CE)" },
  { key: "p", action: "Insert π" },
  { key: "e", action: "Insert e" },
  { key: "m", action: "Memory recall (MR)" },
  { key: "Alt+H", action: "Open history panel" },
  { key: "Alt+S", action: "Open settings" },
  { key: "Alt+T", action: "Focus the theme picker" },
  { key: "Ctrl+1 / Ctrl+2 / Ctrl+3", action: "Switch Standard / Scientific / Advanced" },
  { key: "? or F1", action: "This shortcuts reference" },
];
