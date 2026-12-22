// src/ts/ui/advanced.ts
// Advanced calculator body — port of v1.x AdvancedCalculator.tsx: seven
// expandable sections (number theory, statistics, fractions, programmer,
// unit conversion, date diff, random), each a small self-contained form.
//
// Carried-over fixes:
//   ENG-09  number-theory inputs are STRINGS to the BigInt-based helpers.
//   UI-14   date-diff and random inputs are validated (no NaN, no min>max).
//   UI-15   unit conversion uses selects populated per category and resets
//           the unit fields when the category changes.

import { createAccordion } from "./accordion";
import { inputEl, labelEl, button } from "./components";
import { createSelect } from "./select";
import {
  numberTheory,
  statistics,
  programmer,
  fractions,
  units,
  Decimal,
} from "../../../engine/index";
import type { CalculatorDeps } from "./calculator";

type UnitCategory = "length" | "mass" | "temperature";

const UNIT_OPTIONS: Record<UnitCategory, { value: string; label: string }[]> = {
  length: [
    { value: "mm", label: "mm" }, { value: "cm", label: "cm" }, { value: "m", label: "m" },
    { value: "km", label: "km" }, { value: "in", label: "in" }, { value: "ft", label: "ft" },
    { value: "yd", label: "yd" }, { value: "mi", label: "mi" },
  ],
  mass: [
    { value: "mg", label: "mg" }, { value: "g", label: "g" }, { value: "kg", label: "kg" },
    { value: "t", label: "t" }, { value: "oz", label: "oz" }, { value: "lb", label: "lb" },
  ],
  temperature: [
    { value: "C", label: "\u00b0C" }, { value: "F", label: "\u00b0F" }, { value: "K", label: "K" },
  ],
};

const UNIT_DEFAULTS: Record<UnitCategory, { from: string; to: string }> = {
  length: { from: "m", to: "ft" },
  mass: { from: "kg", to: "lb" },
  temperature: { from: "C", to: "F" },
};

function resultBox(label: string, value: string | null): JQuery<HTMLElement> | null {
  if (value === null) return null;
  return $(
    `<div class="advanced-item__result"><span class="advanced-item__result-label">${label}: </span><span class="advanced-item__result-value"></span></div>`,
  ).find(".advanced-item__result-value").text(value).end();
}

/** small helper: labeled input pair in a grid */
function labeledInput(label: string, aria: string, value: string): { wrap: JQuery; input: JQuery } {
  const wrap = $(`<div></div>`);
  const input = inputEl({ value, ariaLabel: aria });
  wrap.append(labelEl(label)).append(input);
  return { wrap, input };
}

export function renderAdvancedBody(deps: CalculatorDeps): JQuery<HTMLElement> {
  const audio = deps.audio;
  const click = () => audio.click();

  // ---- Number theory ----------------------------------------------------
  const nt = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const gcdA = labeledInput("a", "First integer", "12");
  const gcdB = labeledInput("b", "Second integer", "18");
  const ntResult = $(`<div></div>`);
  const ntRun = (key: string, f: () => string) => {
    try {
      const value = f();
      appendResult(ntResult, key, value);
    } catch (e) {
      appendResult(ntResult, key, `Error: ${e instanceof Error ? e.message : e}`);
    }
  };
  const appendResult = (container: JQuery, label: string, value: string) => {
    const box = resultBox(label, value);
    if (box) container.append(box);
  };
  nt.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`).append(
      gcdA.wrap,
      gcdB.wrap,
    ),
  );
  nt.append(
    $(`<div style="display:flex;flex-wrap:wrap;gap:0.5rem"></div>`).append(
      button({ label: "GCD", size: "sm" }).on("click", () => {
        click();
        ntRun("GCD", () => numberTheory.gcd(gcdA.input.val() as string, gcdB.input.val() as string));
      }),
      button({ label: "LCM", size: "sm" }).on("click", () => {
        click();
        ntRun("LCM", () => numberTheory.lcm(gcdA.input.val() as string, gcdB.input.val() as string));
      }),
    ),
  );

  const primeN = labeledInput("n (primality)", "Integer to test for primality", "97");
  nt.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`).append(
      primeN.wrap,
      $(`<div style="display:flex;align-items:flex-end"></div>`).append(
        button({ label: "isPrime", size: "sm" }).on("click", () => {
          click();
          ntRun("isPrime", () =>
            numberTheory.isPrime(primeN.input.val() as string) ? "prime" : "composite",
          );
        }),
      ),
    ),
  );

  const pfN = labeledInput("n (factorisation)", "Integer to factorise", "360");
  nt.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`).append(
      pfN.wrap,
      $(`<div style="display:flex;align-items:flex-end"></div>`).append(
        button({ label: "Factorise", size: "sm" }).on("click", () => {
          click();
          ntRun("prime factorisation", () =>
            numberTheory.primeFactorizationString(pfN.input.val() as string),
          );
        }),
      ),
    ),
  );

  const permN = labeledInput("n", "n for permutations", "5");
  const permK = labeledInput("k", "k for permutations", "2");
  nt.append(
    $(
      `<div class="form-grid" style="grid-template-columns:1fr 1fr auto"></div>`,
    ).append(
      permN.wrap,
      permK.wrap,
      $(`<div style="display:flex;align-items:flex-end;gap:0.5rem"></div>`).append(
        button({ label: "P(n,k)", size: "sm" }).on("click", () => {
          click();
          ntRun("P(n,k)", () =>
            numberTheory.perm(permN.input.val() as string, permK.input.val() as string),
          );
        }),
        button({ label: "C(n,k)", size: "sm" }).on("click", () => {
          click();
          ntRun("C(n,k)", () =>
            numberTheory.comb(permN.input.val() as string, permK.input.val() as string),
          );
        }),
      ),
    ),
  );
  nt.append(ntResult);

  // ---- Statistics --------------------------------------------------------
  const stats = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const statsInput = inputEl({ value: "1 2 3 4 5", ariaLabel: "Statistics values" });
  const statsOut = $(`<div></div>`);
  stats.append(labelEl("Values (comma or space separated)").attr("for", "")).append(statsInput);
  stats.append(
    button({ label: "Compute", size: "sm" }).on("click", () => {
      click();
      statsOut.empty();
      try {
        const xs = statistics.parseNumberList(statsInput.val() as string);
        const s = statistics.describeAll(xs);
        statsOut.append(
          $(`<div class="advanced-stats-grid"></div>`).append(
            $(`<div>count: ${s.count}</div>`),
            $(`<div>sum: ${s.sum}</div>`),
            $(`<div>mean: ${s.mean}</div>`),
            $(`<div>median: ${s.median}</div>`),
            $(`<div>mode: ${s.mode}</div>`),
            $(`<div>min: ${s.min}</div>`),
            $(`<div>max: ${s.max}</div>`),
            $(`<div>range: ${s.range}</div>`),
            // ENG-04b consistent formatter / ENG-12 single-value sample "—"
            $(`<div>var (sample): ${s.varianceSample ?? "\u2014"}</div>`),
            $(`<div>\u03c3 (sample): ${s.stddevSample ?? "\u2014"}</div>`),
            $(`<div>var (pop): ${s.variancePopulation}</div>`),
            $(`<div>\u03c3 (pop): ${s.stddevPopulation}</div>`),
          ),
        );
      } catch (e) {
        appendResult(statsOut, "Error", e instanceof Error ? e.message : String(e));
      }
    }),
  );
  stats.append(statsOut);

  // ---- Fractions ---------------------------------------------------------
  const fr = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const fracInput = inputEl({ value: "0.75", ariaLabel: "Decimal value" });
  const fracOut = $(`<div></div>`);
  fr.append(labelEl("Decimal value")).append(fracInput);
  fr.append(
    button({ label: "Convert", size: "sm" }).on("click", () => {
      click();
      fracOut.empty();
      try {
        const d = new Decimal(fracInput.val() as string);
        appendResult(
          fracOut,
          "result",
          `fraction = ${fractions.toFractionString(d)} | mixed = ${fractions.toMixedNumberString(d)}`,
        );
      } catch (e) {
        appendResult(fracOut, "result", `Error: ${e instanceof Error ? e.message : e}`);
      }
    }),
  );
  fr.append(fracOut);

  // ---- Programmer --------------------------------------------------------
  const pr = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const progValue = inputEl({ value: "255", ariaLabel: "Value with base prefix" });
  const progOut = $(`<div></div>`);
  pr.append(labelEl("Value (supports 0x/0b/0o prefixes)")).append(progValue);
  pr.append(
    button({ label: "Convert to all bases", size: "sm" }).on("click", () => {
      click();
      progOut.empty();
      try {
        const v = programmer.parsePrefixed(progValue.val() as string);
        appendResult(
          progOut,
          "bases",
          `BIN: ${programmer.toBase(v, 2)}\nOCT: ${programmer.toBase(v, 8)}\nDEC: ${programmer.toBase(v, 10)}\nHEX: ${programmer.toBase(v, 16)}`,
        );
      } catch (e) {
        appendResult(progOut, "bases", `Error: ${e instanceof Error ? e.message : e}`);
      }
    }),
  );
  const progA = labeledInput("a", "First bitwise operand", "5");
  const progB = labeledInput("b", "Second bitwise operand", "3");
  pr.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`).append(
      progA.wrap,
      progB.wrap,
    ),
  );
  pr.append(
    $(`<div style="display:flex;flex-wrap:wrap;gap:0.5rem"></div>`).append(
      ["AND", "OR", "XOR"].map((op) =>
        button({ label: `a ${op} b`, size: "sm" }).on("click", () => {
          click();
          try {
            const a = programmer.parsePrefixed(progA.input.val() as string);
            const b = programmer.parsePrefixed(progB.input.val() as string);
            const r =
              op === "AND"
                ? programmer.bitwiseAnd(a, b)
                : op === "OR"
                  ? programmer.bitwiseOr(a, b)
                  : programmer.bitwiseXor(a, b);
            appendResult(progOut, op, `${r} (0x${programmer.toBase(r, 16)}, 0b${programmer.toBase(r, 2)})`);
          } catch (e) {
            appendResult(progOut, op, `Error: ${e instanceof Error ? e.message : e}`);
          }
        }),
      ),
    ),
  );
  pr.append(progOut);

  // ---- Unit conversion (UI-15) --------------------------------------------
  const uc = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const unitVal = inputEl({ value: "1", ariaLabel: "Value to convert" });
  const unitFrom = createSelect({
    ariaLabel: "Convert from unit",
    options: UNIT_OPTIONS.length,
    value: "m",
    onChange: () => undefined,
  });
  const unitTo = createSelect({
    ariaLabel: "Convert to unit",
    options: UNIT_OPTIONS.length,
    value: "ft",
    onChange: () => undefined,
  });
  const unitCat = createSelect({
    ariaLabel: "Unit category",
    options: [
      { value: "length", label: "length" },
      { value: "mass", label: "mass" },
      { value: "temperature", label: "temperature" },
    ],
    value: "length",
    onChange: (cat) => {
      // UI-15: reset the unit fields when the category changes.
      const c = cat as UnitCategory;
      unitFrom.update(UNIT_OPTIONS[c], UNIT_DEFAULTS[c].from);
      unitTo.update(UNIT_OPTIONS[c], UNIT_DEFAULTS[c].to);
    },
  });
  const unitOut = $(`<div></div>`);
  uc.append(
    $(
      `<div class="form-grid" style="grid-template-columns:1fr 1fr 1fr"></div>`,
    )
      .append(
        $(`<div></div>`).append(labelEl("Value")).append(unitVal),
      )
      .append($(`<div></div>`).append(labelEl("From")).append(unitFrom.el))
      .append($(`<div></div>`).append(labelEl("To")).append(unitTo.el)),
  );
  uc.append(unitCat.el);
  uc.append(
    button({ label: "Convert", size: "sm" }).on("click", () => {
      click();
      unitOut.empty();
      try {
        const v = new Decimal(unitVal.val() as string);
        if (!v.isFinite()) throw new Error("Not a number");
        const r = units.convert(
          v.toNumber(),
          unitFrom.getValue(),
          unitTo.getValue(),
          unitCat.getValue() as UnitCategory,
        );
        appendResult(unitOut, "result", `${v.toString()} ${unitFrom.getValue()} = ${r} ${unitTo.getValue()}`);
      } catch (e) {
        appendResult(unitOut, "result", `Error: ${e instanceof Error ? e.message : e}`);
      }
    }),
  );
  uc.append(unitOut);

  // ---- Date diff (UI-14) ---------------------------------------------------
  const dd = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const today = new Date().toISOString().slice(0, 10);
  const dateA = inputEl({ value: today, type: "date", ariaLabel: "Start date" });
  const dateB = inputEl({ value: today, type: "date", ariaLabel: "End date" });
  const dateOut = $(`<div></div>`);
  dd.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`)
      .append($(`<div></div>`).append(labelEl("From")).append(dateA))
      .append($(`<div></div>`).append(labelEl("To")).append(dateB)),
  );
  dd.append(
    button({ label: "Days between", size: "sm" }).on("click", () => {
      click();
      dateOut.empty();
      const a = new Date(dateA.val() as string);
      const b = new Date(dateB.val() as string);
      if (
        !dateA.val() ||
        !dateB.val() ||
        Number.isNaN(a.getTime()) ||
        Number.isNaN(b.getTime())
      ) {
        appendResult(dateOut, "result", "Error: please pick two valid dates");
        return;
      }
      const days = Math.round((b.getTime() - a.getTime()) / 86_400_000);
      appendResult(dateOut, "result", `${days} days between ${dateA.val()} and ${dateB.val()}`);
    }),
  );
  dd.append(dateOut);

  // ---- Random (UI-14) -------------------------------------------------------
  const rnd = $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`);
  const randMin = inputEl({ value: "1", ariaLabel: "Minimum value" });
  const randMax = inputEl({ value: "100", ariaLabel: "Maximum value" });
  const randOut = $(`<div></div>`);
  rnd.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`)
      .append($(`<div></div>`).append(labelEl("Min (inclusive)")).append(randMin))
      .append($(`<div></div>`).append(labelEl("Max (inclusive)")).append(randMax)),
  );
  rnd.append(
    button({ label: "Generate", size: "sm" }).on("click", () => {
      click();
      randOut.empty();
      const lo = Number(randMin.val());
      const hi = Number(randMax.val());
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
        appendResult(randOut, "random", "Error: min and max must be numbers");
        return;
      }
      if (lo > hi) {
        appendResult(randOut, "random", "Error: min must be \u2264 max");
        return;
      }
      const r = Math.floor(Math.random() * (hi - lo + 1)) + lo;
      appendResult(randOut, "random", String(r));
    }),
  );
  rnd.append(randOut);

  return createAccordion(
    [
      { id: "number-theory", title: "Number Theory", content: nt, open: true },
      { id: "statistics", title: "Statistics", content: stats },
      { id: "fractions", title: "Fractions", content: fr },
      { id: "programmer", title: "Programmer", content: pr },
      { id: "units", title: "Unit Conversion", content: uc },
      { id: "date", title: "Date Calculation", content: dd },
      { id: "random", title: "Random Number", content: rnd },
    ],
    { multiple: true },
  );
}
