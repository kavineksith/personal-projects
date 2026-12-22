// src/ts/ui/calculator.ts
// The calculator card: display + mode tabs + the active keypad + state
// wiring. A faithful port of v1.x Calculator/CalculatorDisplay/LcdDisplay/
// ErrorRibbon/StandardCalculator/ScientificCalculator.
//
// Carried-over fixes:
//   UI-02  result sound/TTS react to the EVALUATED state, not the pre-dispatch
//          snapshot (announcedRef dedupe key).
//   UI-09  no aria-live in the display — the single polite LiveRegion (set by
//          app.ts) announces results and errors only.
//   INT-02 display settings are consumed: showExpressionLine, appearance,
//          largeText, reducedMotion.
//   SEC-05 recovery snapshot: localStorage fast path (400ms debounce), DB
//          write debounced at 2.5s.
//   v1.2.0 responsive: mode-aware card widths via calc-mode-* classes (see
//          _card.scss) and short-landscape compaction (_responsive.scss).

import { calcKey, prettyExpr, esc } from "./components";
import type { CalcStore, SettingsStore, ConsentStore } from "../stores";
import { writeRecoverySnapshot } from "../stores";
import type { AudioController } from "../audio";
import type { IxmiqoraDb } from "../core/db";
import { createHistoryRepo } from "../core/repo-history";
import { renderAdvancedBody } from "./advanced";

export type Mode = "standard" | "scientific" | "advanced";

export interface CalculatorDeps {
  calc: CalcStore;
  settings: SettingsStore;
  consent: ConsentStore;
  audio: AudioController;
  db: () => IxmiqoraDb | null;
  announce: (message: string) => void;
  animate: <T extends HTMLElement>(targets: T | T[], props: Record<string, unknown>) => void;
  reducedMotion: () => boolean;
}

let announcedKey: string | null = null;
let recoveryLocalTimer: ReturnType<typeof setTimeout> | null = null;
let recoveryDbTimer: ReturnType<typeof setTimeout> | null = null;

export function renderCalculator(root: JQuery<HTMLElement>, deps: CalculatorDeps): void {
  const { calc, settings, audio } = deps;

  const card = $(
    `<div class="calc-card calc-mode-standard" style="background: var(--calc-surface); border-color: var(--calc-border); font-family: var(--calc-font);">
      <div class="calc-display-wrap"></div>
      <div class="calc-tabs" role="tablist" aria-label="Calculator mode"></div>
      <div class="calc-body"></div>
    </div>`,
  );

  // ---------------- display ----------------
  const displayWrap = card.find(".calc-display-wrap");

  const renderDisplay = () => {
    const s = calc.get();
    const cfg = settings.get();
    const hasMemory = s.memory !== "0";
    const showError = !!s.error;
    const showExpressionLine = cfg.display.showExpressionLine;

    const typing = !s.justEvaluated && s.expression.length > 0;
    const preview = calc.preview();

    const secondary = showError
      ? s.error
      : s.justEvaluated
        ? `${prettyExpr(s.expression)} =`
        : typing && preview && !preview.error && preview.value !== s.expression
          ? preview.value
          : "";

    const primary = showError ? "Error" : typing ? prettyExpr(s.expression) : s.result;

    const len = primary.length;
    const sizeClass =
      len <= 9 ? "size-lg" : len <= 14 ? "size-md" : len <= 22 ? "size-sm" : "size-xs";

    displayWrap.empty();
    if (showError) {
      displayWrap.append(
        `<div class="error-ribbon" role="alert">
          <i class="bi bi-exclamation-triangle error-ribbon__icon" aria-hidden="true"></i>
          <span class="error-ribbon__text">${esc(s.error)}</span>
          <button type="button" class="error-ribbon__dismiss" aria-label="Dismiss error" data-tip="Dismiss error"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </div>`,
      );
      displayWrap
        .find(".error-ribbon__dismiss")
        .on("click", () => calc.dispatch({ type: "CLEAR_ERROR" }));
    }
    displayWrap.append(
      `<div class="calc-display" role="region" aria-label="Calculator display" style="background: var(--calc-display-bg); color: var(--calc-display-fg); border-color: var(--calc-border); font-family: var(--calc-display-font);">
        <div class="calc-status-row">
          <div class="calc-status-row__memory">${
            hasMemory ? `<span aria-label="Memory in use">M</span>` : ""
          }</div>
          <div class="calc-status-row__right">
            <span>${esc(s.angleUnit)}</span>
            <span>${
              s.mode === "scientific" ? "SCI" : s.mode === "advanced" ? "ADV" : "STD"
            }</span>
            ${showError ? `<span class="calc-status-row__err">ERR</span>` : ""}
          </div>
        </div>
        ${
          showExpressionLine
            ? `<div class="calc-secondary-line">${secondary ? esc(secondary) : "&nbsp;"}</div>`
            : ""
        }
        <div class="calc-main-line calc-result-line ${sizeClass}${showError ? " is-error" : ""}" tabindex="0"></div>
      </div>`,
    );
    const mainLine = displayWrap.find(".calc-main-line");
    mainLine.text(primary);
    // Keep the tail of a long entry visible while typing (calculator-typical).
    mainLine[0]!.scrollLeft = mainLine[0]!.scrollWidth;
  };

  // ---------------- tabs ----------------
  const tabs = card.find(".calc-tabs");
  const MODES: { id: Mode; label: string; icon: string }[] = [
    { id: "standard", label: "Standard", icon: "calculator" },
    { id: "scientific", label: "Scientific", icon: "sigma" },
    { id: "advanced", label: "Advanced", icon: "flask" },
  ];
  for (const m of MODES) {
    const tab = $(
      `<button type="button" role="tab" aria-label="${m.label}" data-tip="Switch to ${m.label} mode" data-tip-kbd="Ctrl+${
        m.id === "standard" ? "1" : m.id === "scientific" ? "2" : "3"
      }"><i class="bi bi-${m.icon}" aria-hidden="true"></i><span class="hide-below-sm">${m.label}</span></button>`,
    );
    tab.on("click", () => {
      audio.click();
      setMode(m.id);
    });
    tabs.append(tab);
  }

  const body = card.find(".calc-body");

  const setMode = (mode: Mode) => {
    if (calc.get().mode === mode) return;
    calc.dispatch({ type: "SET_MODE", mode });
  };

  // ---------------- keypad builders ----------------

  const input = (token: string, variant?: "number" | "operator" | "function") => {
    calc.dispatch({ type: "INPUT", token });
    if (variant === "operator") audio.operatorSound();
    else audio.click();
  };
  const fn = (name: string, wrap = true) => {
    calc.dispatch({ type: "APPLY_FUNCTION", name, wrap });
    audio.click();
  };

  function standardKeypad(): JQuery<HTMLElement> {
    const grid = $(`<div class="calc-keypad calc-keypad-standard"></div>`);
    const mem = (op: "MC" | "MR" | "M+" | "M-", label: string, aria: string) =>
      calcKey({
        label,
        ariaLabel: aria,
        variant: "memory",
        tipKbd: op === "MR" ? "M" : undefined,
      }).on("click", () => {
        calc.dispatch({ type: "MEMORY_OP", op });
        audio.click();
      });
    grid.append(mem("MC", "MC", "Memory clear"));
    grid.append(mem("MR", "MR", "Memory recall"));
    grid.append(mem("M+", "M+", "Memory plus"));
    grid.append(mem("M-", "M-", "Memory minus"));

    grid.append(
      calcKey({ label: "AC", ariaLabel: "All clear", variant: "destructive", tipKbd: "Esc" }).on(
        "click",
        () => {
          calc.dispatch({ type: "CLEAR_ALL" });
          audio.click();
        },
      ),
    );
    grid.append(
      calcKey({ label: "CE", ariaLabel: "Clear entry", variant: "function", tipKbd: "Del" }).on(
        "click",
        () => {
          calc.dispatch({ type: "CLEAR_ENTRY" });
          audio.click();
        },
      ),
    );
    grid.append(
      calcKey({ label: "&#9003;", ariaLabel: "Backspace", variant: "function", tipKbd: "Backspace" }).on(
        "click",
        () => {
          calc.dispatch({ type: "BACKSPACE" });
          audio.click();
        },
      ),
    );
    grid.append(
      calcKey({ label: "&#247;", ariaLabel: "Divide", variant: "operator", tipKbd: "/" }).on(
        "click",
        () => input("/", "operator"),
      ),
    );

    const digit = (d: string, aria: string) =>
      calcKey({ label: d, ariaLabel: aria, tipKbd: d.length === 1 ? d : undefined }).on("click", () =>
        input(d),
      );
    grid.append(digit("7", "Seven")).append(digit("8", "Eight")).append(digit("9", "Nine"));
    grid.append(
      calcKey({ label: "&#215;", ariaLabel: "Multiply", variant: "operator", tipKbd: "*" }).on(
        "click",
        () => input("*", "operator"),
      ),
    );

    grid.append(digit("4", "Four")).append(digit("5", "Five")).append(digit("6", "Six"));
    grid.append(
      calcKey({ label: "&#8722;", ariaLabel: "Subtract", variant: "operator", tipKbd: "-" }).on(
        "click",
        () => input("-", "operator"),
      ),
    );

    grid.append(digit("1", "One")).append(digit("2", "Two")).append(digit("3", "Three"));
    grid.append(
      calcKey({ label: "+", ariaLabel: "Add", variant: "operator", tipKbd: "+" }).on("click", () =>
        input("+", "operator"),
      ),
    );

    grid.append(
      calcKey({ label: "&#177;", ariaLabel: "Toggle sign" }).on("click", () => {
        calc.dispatch({ type: "TOGGLE_SIGN" });
        audio.click();
      }),
    );
    grid.append(digit("0", "Zero"));
    grid.append(
      calcKey({ label: ".", ariaLabel: "Decimal point", tipKbd: "." }).on("click", () =>
        input("."),
      ),
    );
    grid.append(
      calcKey({ label: "%", ariaLabel: "Percent", variant: "function", tipKbd: "%" }).on(
        "click",
        () => input("%", "function"),
      ),
    );

    grid.append(
      calcKey({ label: "x&#178;", ariaLabel: "Square", variant: "function" }).on("click", () =>
        fn("sqr"),
      ),
    );
    grid.append(
      calcKey({ label: "&#8730;x", ariaLabel: "Square root", variant: "function" }).on(
        "click",
        () => fn("sqrt"),
      ),
    );
    grid.append(
      calcKey({ label: "1/x", ariaLabel: "Reciprocal", variant: "function" }).on("click", () =>
        fn("inv"),
      ),
    );
    grid.append(
      calcKey({ label: "MS", ariaLabel: "Memory store", variant: "operator" }).on("click", () => {
        calc.dispatch({ type: "MEMORY_OP", op: "MS" });
        audio.click();
      }),
    );

    grid.append(
      calcKey({
        label: "=",
        ariaLabel: "Equals",
        variant: "operator",
        cls: "calc-eq",
        tipKbd: "Enter",
      }).on("click", () => calc.dispatch({ type: "EVALUATE" })),
    );
    return grid;
  }

  function scientificKeypad(): JQuery<HTMLElement> {
    const wrap = $(`<div></div>`);
    // DEG/RAD + clears row
    const row = $(`<div class="calc-keypad-sci-row"></div>`);
    const angleBtn = calcKey({ label: "DEG", ariaLabel: "Toggle angle unit", tip: "Toggle DEG / RAD angle unit" });
    angleBtn.addClass("calc-angle-toggle");
    angleBtn.on("click", () => {
      calc.dispatch({ type: "SET_ANGLE", unit: calc.get().angleUnit === "deg" ? "rad" : "deg" });
      audio.click();
    });
    row.append(angleBtn);
    row.append(
      calcKey({ label: "AC", ariaLabel: "All clear", variant: "destructive", tipKbd: "Esc" }).on(
        "click",
        () => {
          calc.dispatch({ type: "CLEAR_ALL" });
          audio.click();
        },
      ),
    );
    row.append(
      calcKey({ label: "&#9003;", ariaLabel: "Backspace", variant: "function", tipKbd: "Backspace" }).on(
        "click",
        () => {
          calc.dispatch({ type: "BACKSPACE" });
          audio.click();
        },
      ),
    );
    row.append(
      calcKey({ label: "=", ariaLabel: "Equals", variant: "operator", tipKbd: "Enter" }).on(
        "click",
        () => calc.dispatch({ type: "EVALUATE" }),
      ),
    );
    wrap.append(row);

    const panels = $(
      `<div class="calc-keypad-sci-panels"></div>`,
    );
    // Functions grid (UI-08: every button has an aria label)
    const fns = $(
      `<div class="calc-keypad calc-keypad-functions"></div>`,
    );
    const fbtn = (
      label: string,
      aria: string,
      handler: () => void,
    ) => fns.append(calcKey({ label, ariaLabel: aria, variant: "function" }).on("click", handler));

    fbtn("&#8730;", "Square root", () => fn("sqrt"));
    fbtn("&#8731;", "Cube root", () => fn("cbrt"));
    fbtn("&#8319;&#8730;", "Nth root", () => fn("nthroot", false));
    fbtn("x^y", "Power", () => input("^", "function"));
    fbtn("x&#178;", "Square", () => fn("sqr"));

    fbtn("x&#179;", "Cube", () => fn("cube"));
    fbtn("n!", "Factorial", () => fn("fact"));
    fbtn("|x|", "Absolute value", () => fn("abs"));
    fbtn("1/x", "Reciprocal", () => fn("inv"));
    fbtn("mod", "Modulo", () => input(" mod ", "function")); // UI-11: word operator, not "%"

    fbtn("sin", "Sine", () => fn("sin"));
    fbtn("cos", "Cosine", () => fn("cos"));
    fbtn("tan", "Tangent", () => fn("tan"));
    fbtn("sin&#8315;&#185;", "Arc sine", () => fn("asin"));
    fbtn("cos&#8315;&#185;", "Arc cosine", () => fn("acos"));

    fbtn("tan&#8315;&#185;", "Arc tangent", () => fn("atan"));
    fbtn("sinh", "Hyperbolic sine", () => fn("sinh"));
    fbtn("cosh", "Hyperbolic cosine", () => fn("cosh"));
    fbtn("tanh", "Hyperbolic tangent", () => fn("tanh"));
    fbtn("log&#8345;", "Logarithm with base", () => fn("logb", false)); // UI-01: logb, not log

    fbtn("log&#8321;&#8320;", "Base 10 logarithm", () => fn("log10"));
    fbtn("ln", "Natural logarithm", () => fn("ln"));
    fbtn("e&#748;", "E to the power", () => fn("exp"));
    fbtn("&#960;", "Pi constant", () => input("pi")); // keyboard: p
    fns.append(
      calcKey({ label: "e", ariaLabel: "Euler's number", tipKbd: "e" }).on("click", () => input("e")),
    );

    fbtn("&#966;", "Golden ratio", () => input("phi"));
    fbtn("&#947;", "Euler-Mascheroni constant", () => input("gamma"));
    fbtn("(", "Open parenthesis", () => input("(", "function"));
    fbtn(")", "Close parenthesis", () => input(")", "function"));
    fbtn(",", "Comma", () => input(",", "function"));

    // Digits + operators grid
    const digits = $(
      `<div class="calc-keypad calc-keypad-digits"></div>`,
    );
    const dig = (d: string, aria: string) =>
      digits.append(calcKey({ label: d, ariaLabel: aria, tipKbd: d.length === 1 ? d : undefined }).on("click", () => input(d)));
    dig("7", "Seven"); dig("8", "Eight"); dig("9", "Nine");
    digits.append(
      calcKey({ label: "&#247;", ariaLabel: "Divide", variant: "operator", tipKbd: "/" }).on(
        "click",
        () => input("/", "operator"),
      ),
    );
    dig("4", "Four"); dig("5", "Five"); dig("6", "Six");
    digits.append(
      calcKey({ label: "&#215;", ariaLabel: "Multiply", variant: "operator", tipKbd: "*" }).on(
        "click",
        () => input("*", "operator"),
      ),
    );
    dig("1", "One"); dig("2", "Two"); dig("3", "Three");
    digits.append(
      calcKey({ label: "&#8722;", ariaLabel: "Subtract", variant: "operator", tipKbd: "-" }).on(
        "click",
        () => input("-", "operator"),
      ),
    );
    dig("0", "Zero");
    digits.append(
      calcKey({ label: ".", ariaLabel: "Decimal point", tipKbd: "." }).on("click", () => input(".")),
    );
    digits.append(
      calcKey({ label: "&#177;", ariaLabel: "Toggle sign" }).on("click", () => {
        calc.dispatch({ type: "TOGGLE_SIGN" });
        audio.click();
      }),
    );
    digits.append(
      calcKey({ label: "+", ariaLabel: "Add", variant: "operator", tipKbd: "+" }).on("click", () =>
        input("+", "operator"),
      ),
    );

    panels.append(fns).append(digits);
    wrap.append(panels);
    return wrap;
  }

  // ---------------- body switching ----------------
  let lastMode: Mode | null = null;

  const renderBody = (animate: boolean) => {
    const mode = calc.get().mode;
    if (mode !== lastMode) {
      card
        .removeClass(`calc-mode-${lastMode ?? "standard"}`)
        .addClass(`calc-mode-${mode}`);
      tabs.find("button").each(function () {
        const isActive = (this.getAttribute("aria-label") ?? "").toLowerCase() === mode;
        this.classList.toggle("is-active", isActive);
        this.setAttribute("aria-selected", String(isActive));
      });
      body.empty();
      if (mode === "standard") body.append(standardKeypad());
      else if (mode === "scientific") body.append(scientificKeypad());
      else body.append(renderAdvancedBody(deps));
      // angle button label follows state
      updateAngleBtn();
      lastMode = mode;
      if (animate && !deps.reducedMotion()) {
        deps.animate(body[0]!, {
          translateY: [6, 0],
          opacity: [0, 1],
          duration: 180,
          easing: "easeOutQuad",
        });
      }
    }
  };

  const updateAngleBtn = () => {
    card
      .find(".calc-angle-toggle span")
      .text(calc.get().angleUnit === "deg" ? "DEG" : "RAD");
  };

  // ---------------- state subscription ----------------
  const applyGlobalAttributes = () => {
    const cfg = settings.get();
    document.documentElement.setAttribute(
      "data-display-appearance",
      cfg.display.appearance,
    );
    document.documentElement.setAttribute(
      "data-large-text",
      String(cfg.accessibility.largeText),
    );
    document.documentElement.setAttribute(
      "data-reduce-motion",
      String(cfg.accessibility.reducedMotion),
    );
    // Global UI opacity (Settings -> Display): composes with the active
    // theme's transparency on .calc-card (see _card.scss). Applied on <html>
    // so it also survives mode/body re-renders.
    document.documentElement.style.setProperty(
      "--ui-opacity",
      String(cfg.display.uiOpacity),
    );
  };

  calc.onChange((s) => {
    renderBody(true); // no-op when the mode is unchanged (early return)
    renderDisplay();
    updateAngleBtn();

    // UI-02: side effects fire when the NEW result lands — the dedupe key
    // prevents double announcements for the same evaluation.
    if (s.justEvaluated) {
      const key = `${s.expression}=${s.result}`;
      if (announcedKey !== key) {
        announcedKey = key;
        audio.resultSound();
        if (!s.error) audio.speak(s.result);
        else audio.errorSound();
      }
    }

    // LiveRegion (single polite channel): results and errors only.
    if (settings.get().accessibility.announceResults) {
      const message = s.error
        ? `Error: ${s.error}`
        : s.justEvaluated
          ? `Result: ${s.result}`
          : "";
      if (message) deps.announce(message);
    }

    // History save on evaluate (INT-02 + v1.1.0 consent gates).
    if (s.justEvaluated && s.expression && !s.error) {
      void saveToHistory(s.expression, s.mode, s.angleUnit);
    }

    // Recovery snapshot: localStorage fast path + DB write (SEC-05 timings).
    const payload = {
      expression: s.expression,
      result: s.result,
      mode: s.mode,
      angleUnit: s.angleUnit,
      memory: { M: s.memory },
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    if (recoveryLocalTimer) clearTimeout(recoveryLocalTimer);
    if (recoveryDbTimer) clearTimeout(recoveryDbTimer);
    recoveryLocalTimer = setTimeout(() => {
      if (!deps.consent.allows("history")) return;
      try {
        localStorage.setItem("calc.recovery", JSON.stringify(payload));
      } catch {
        /* ignore */
      }
    }, 400);
    recoveryDbTimer = setTimeout(() => {
      if (!deps.consent.allows("history")) return;
      writeRecoverySnapshot(payload, true);
    }, 2500);
  });

  const saveToHistory = async (expression: string, mode: string, angleUnit: string) => {
    const cfg = settings.get();
    if (
      !deps.consent.allows("history") ||
      !cfg.privacy.saveHistory ||
      !cfg.general.autoSaveHistory
    )
      return;
    const expr = expression.trim();
    if (!expr) return;
    const db = deps.db();
    if (!db) return;
    // v1.x POSTed to /api/history, whose server re-evaluated and stored.
    createHistoryRepo(db).evaluateAndStore(expr, mode as "standard", angleUnit);
  };

  settings.onChange(() => {
    applyGlobalAttributes();
    renderDisplay(); // expression line visibility, appearance, large text
  });

  applyGlobalAttributes();
  renderBody(false);
  renderDisplay();
  root.append(card);
}
