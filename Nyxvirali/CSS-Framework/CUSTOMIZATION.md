# Customizing Nyxvirali CSS

Nyxvirali CSS is a Sass-first framework: every visual decision — color, type, spacing,
radius, motion, layout — flows from a single editable file,
[`scss/abstracts/_custom.scss`](scss/abstracts/_custom.scss). That file declares the
framework's RAW design-token names directly (`$xvrl-tokens-light`, `$xvrl-font-family-sans`,
`$xvrl-spacer`, `$xvrl-radius`, `$xvrl-breakpoints`, …), each with `!default` and a literal
value. There is no longer a separate `$xvrl-base-*` / `$xvrl-color-*` config layer that
`_variables.scss` re-derives — the developer edits the framework's own token names in
place, and `scss/abstracts/_variables.scss` does `@use "custom" as *;` so the raw names
are in scope for the derived logic that stays there (the `$xvrl-spacers` scale that
multiplies `$xvrl-spacer`, the `$xvrl-font-weight` / `$xvrl-line-height` / `$xvrl-letter-spacing`
typographic constants, the `$xvrl-grid-columns` / `$xvrl-z` / `$xvrl-touch-target` constants).
Because every value carries `!default`, you override by re-declaring with your own value
before the framework reads it — never edit the framework files themselves.

Under Sass `@use` a variable or map may live in EXACTLY ONE module, so the raw
definitions stay in `_custom.scss` alone and are NOT re-declared in `_variables.scss`.
`scss/abstracts/_index.scss` keeps `@forward "custom";` as its first line so the raw
names re-export through the `abstracts` namespace for any downstream
`@use "../abstracts" as *;` consumer (every component partial does this).

This document explains the design system behind the config so you can theme Nyxvirali
with intent rather than by guesswork. Each section maps a token name to the CSS it
produces and gives a concrete, copy-pasteable example.

---

## 1. The 60-30-10 color rule

The 60-30-10 rule is the classical interior-design proportion applied to interface
color: 60 % of the visible canvas is one **dominant** color (the page background,
the largest area at the lowest contrast), 30 % is a **secondary** color (surfaces,
cards, borders and body text — the structural layer), and 10 % is an **accent**
color (calls-to-action, links, focus rings, highlights — the highest-contrast
layer that draws the eye). The proportion is not decorative: it is what makes a
layout feel calm rather than busy, because the eye has a clear hierarchy to follow.
When the ratio inverts — too much accent, too little dominant — interfaces start to
feel aggressive and users cannot tell which element is the primary action.

Nyxvirali maps the rule directly onto its token maps, so the three 60-30-10 roles become
three map entries inside `$xvrl-tokens-light` (and the mirrored `$xvrl-tokens-dark`):

| 60-30-10 role  | Map entry in `$xvrl-tokens-light` / `$xvrl-tokens-dark` | CSS custom property                                                 |
| -------------- | ------------------------------------------------------- | ------------------------------------------------------------------- |
| 60 % Dominant  | `"surface"`, `"surface-raised"`, `"surface-overlay"`    | `--xvrl-surface`, `--xvrl-surface-raised`, `--xvrl-surface-overlay` |
| 30 % Secondary | `"surface-sunken"`                                      | `--xvrl-surface-sunken`                                             |
| 10 % Accent    | `"primary"`, `"focus"`                                  | `--xvrl-primary`, `--xvrl-focus`                                    |
| Accent hover   | `"primary-hover"`                                       | `--xvrl-primary-hover`                                              |

Semantic status colors live in the same maps as the `"success"` / `"warning"` /
`"danger"` / `"info"` entries. The `$xvrl-tokens-light` and `$xvrl-tokens-dark` maps hold
LITERAL hex values (no `$xvrl-color-*` indirection), so a developer edits the map entry
directly: change `"primary": #2563eb` to `"primary": #059669` and every
`--xvrl-primary`, `.xvrl-btn` background, link color and focus ring flips. `light-dark()`
in `scss/base/_root.scss` pairs each light entry with its dark counterpart and swaps
them automatically per `prefers-color-scheme` (or `[data-theme]`). When you choose
values, verify WCAG 2.2 AA: at least 4.5:1 for body text and 3:1 for non-text UI
against the surface it sits on. Nyxvirali ships `scripts/contrast-audit.mjs` to check
this mechanically — run `npm run test:contrast` after a rebrand.

### Worked example — emerald / slate brand

The default brand is blue (`#2563eb`) on near-white slate neutrals. To rebrand to an
emerald accent on slate neutrals, open `scss/abstracts/_custom.scss` and edit the
`"surface"` / `"surface-sunken"` / `"primary"` / `"primary-hover"` / `"focus"` /
`"success"` entries directly inside `$xvrl-tokens-light` and `$xvrl-tokens-dark` (the
slate neutrals stay because they are the neutral canvas; only the accent family and
the success status flip to emerald):

```scss
// ── $xvrl-tokens-light — Before (default blue brand) ──
"surface": #ffffff,          // 60% slate-50 page bg
"surface-sunken": #f8fafc,   // 30% slate-100 surfaces
"primary": #2563eb,          // 10% blue-600 CTAs / links / focus
"primary-hover": #1d4ed8,    // blue-700
"focus": #2563eb,
"success": #15803d,

// ── $xvrl-tokens-light — After (emerald-on-slate brand) ──
"surface": #ffffff,          // 60% slate-50 page bg (unchanged)
"surface-sunken": #f1f5f9,   // 30% slate-100 surfaces
"primary": #059669,          // 10% emerald-600 CTAs / links
"primary-hover": #047857,    // emerald-700
"focus": #059669,            // focus ring reuses the accent
"success": #047857,          // emerald-700 (status aligned with accent)

// ── $xvrl-tokens-dark — Before (default blue brand) ──
"surface": #0f172a,          // slate-900 dark page bg
"surface-sunken": #020617,   // slate-950 dark surfaces
"primary": #60a5fa,          // blue-400 dark accent
"primary-hover": #93c5fd,    // blue-300 dark hover
"focus": #93c5fd,

// ── $xvrl-tokens-dark — After (emerald-on-slate brand) ──
"surface": #0f172a,          // slate-900 dark page bg (unchanged)
"surface-sunken": #020617,   // slate-950 dark surfaces (unchanged)
"primary": #34d399,          // emerald-400 dark accent
"primary-hover": #6ee7b7,    // emerald-300 dark hover
"focus": #6ee7b7,            // dark focus ring reuses dark hover
```

Rebuild (`sass scss/nyxvirali.scss dist/nyxvirali.css`) and every `--xvrl-primary`,
`--xvrl-focus`, `.xvrl-btn` background, link color and focus ring flips to emerald,
while the slate neutrals keep the 60-30-10 ratio intact. The emerald-600 on white
is ~4.6:1 (passes AA for text); emerald-400 on slate-900 is ~9.2:1 (passes AAA),
so both modes stay accessible without further work. Because the maps hold literals,
the rebrand is visible in one diff — no `$xvrl-color-*` variables to cross-reference.

---

## 2. Color theory — schemes, tints and shades

A brand color is never a single hex value; it is a _family_ — a tonal scale from a
near-white tint (50) through the pure hue (500) to a near-black shade (950). Nyxvirali
stores these families in `$xvrl-palette` inside `scss/abstracts/_custom.scss`:
`neutral`, `brand`, `success`, `warning`, `danger`, `info`, each on the standard
50–950 step scale. The 500 step is the pure hue; 50–400 are tints (hue mixed with
white) and 600–950 are shades (hue mixed with black). The token maps pick specific
steps: light mode uses the 700 step for semantic text colors (`#15803d` green-700,
`#b45309` amber-700) because 700 passes AA on white; dark mode uses the 400 step
(`#4ade80` green-400) because 400 passes AA on dark surfaces. This is why the dark
semantic literals in `$xvrl-tokens-dark` are NOT wired to a `$xvrl-color-*-dark`
variable — they are already the bright step the dark canvas needs, and re-deriving
them from a single accent would break contrast. Edit them as literal map entries
when you rebrand.

Three color schemes cover most brands. **Monochromatic** uses one hue across all
steps (Nyxvirali's default `brand` family is monochromatic blue); it is the safest
choice and reads as calm, corporate, trustworthy. **Analogous** uses three adjacent
hues on the wheel (e.g. emerald → teal → sky) for a richer but still harmonious
feel; pick the middle hue as the accent (`"primary"`) and the neighbors as
`"success"` / `"info"`. **Complementary** uses two opposite hues (e.g. blue +
orange, or emerald + rose) for maximum energy and contrast; reserve the complement
for the `"danger"` entry so destructive actions visibly detach from the brand.
Avoid putting two high-chroma complements in the 60 % or 30 % roles — that fights
the 60-30-10 ratio and produces visual vibration.

To derive tints and shades mechanically: a tint at step _n_ is the hue blended
toward white by `(500 - n) / 500`, a shade by `(n - 500) / 500` toward black. In
practice, use a tool (the WCAG-aware `scripts/contrast-audit.mjs`, or any palette
generator) and paste the 50–950 ramp into `$xvrl-palette`. The `$xvrl-palette` map is
the _only_ place a tonal scale lives; the token maps and the `xvrl-bg-*`, `xvrl-text-*`
utility families read from it, so editing the palette cascades to every component
without touching individual `.scss` files.

---

## 3. Typography

Type in Nyxvirali is configured through three variables in `_custom.scss`:
`$xvrl-font-family-sans` and `$xvrl-font-family-mono` (the font stacks) and
`$xvrl-font-sizes` (the fluid size scale). `scss/base/_root.scss` emits the
`--xvrl-font-sans`, `--xvrl-font-mono` and `--xvrl-fs-*` custom properties that every
component consumes, reading directly from these Sass vars. The default stacks are
the user agent's native UI fonts (`system-ui, -apple-system, "Segoe UI", Roboto, …`),
which render with zero network cost and match the host platform; to adopt a brand
face, swap `$xvrl-font-family-sans` to `"General Sans", system-ui, sans-serif` and
load the webfont in your HTML `<head>` — the stack falls back to system-ui while the
webfont streams in, so there is no invisible-text flash.

The `$xvrl-font-sizes` map is a fluid `clamp(min, preferred, max)` scale. The
preferred term interpolates with `vw`, so each heading grows smoothly between a
minimum viewport (the clamp's floor) and a maximum viewport (the clamp's ceiling)
instead of jumping at breakpoint boundaries. Body steps pin all three clamp terms
equal (`clamp(1rem, 1rem, 1rem)`) so they stay fixed — body copy should not scale,
only headings. The scale runs `xs` (0.75rem) through `7xl` (clamp(3.5rem → 4.5rem));
the `xvrl-fs()` function in `scss/abstracts/_functions.scss` looks up a key and
returns the clamp verbatim, so `font-size: var(--xvrl-fs-3xl)` resolves to
`clamp(1.625rem, 1.476rem + 0.7212vw, 1.875rem)`. To make headings grow more
aggressively, widen the preferred term's `vw` coefficient; to cap them earlier,
lower the clamp's max.

Line-heights live in `$xvrl-line-height` (`tight` 1.2, `snug` 1.35, `normal` 1.55,
`relaxed` 1.75) and letter-spacing in `$xvrl-letter-spacing` — both in
`_variables.scss`, consumed as `--xvrl-lh-*` and `--xvrl-ls-*`. They are deliberately
_not_ in `_custom.scss` because they are typographic constants, not brand
decisions: 1.55 for body copy is the reading-comfort floor, and 1.2 for large
headings prevents line collision. Override them only if your brand face has
unusual metrics (a tall x-height needs a lower body line-height). Font weights are
the `$xvrl-font-weight` map (normal 400, medium 500, semibold 600, bold 700); match
them to the weights your webfont actually ships, or browsers will synthesize bold
and blur the glyphs.

---

## 4. Spacing

Spacing is built on a single unit, `$xvrl-spacer` (default `1rem`), which
`_variables.scss` expands into the 11-step `$xvrl-spacers` scale: `0: 0, 1: 0.25×,
2: 0.5×, 3: 0.75×, 4: 1×, 5: 1.5×, 6: 2×, 7: 2.5×, 8: 3×, 9: 4×, 10: 5×`. The scale
is a geometric-ish progression (each step roughly 1.25–1.5× the previous) so padding
and gaps feel related rather than arbitrary, and the `$xvrl-gutter` (default `1.5rem`)
feeds the grid column gap and the container side padding via
`$xvrl-container-padding` (default `1rem`). Because every step is a multiplier of
`$xvrl-spacer`, changing that one value rescales the entire spacing system — set it to
`0.875rem` for a denser, more information-rich UI, or `1.125rem` for a more generous,
airy one — without editing individual components. `$xvrl-spacer`, `$xvrl-gutter` and
`$xvrl-container-padding` all live in `_custom.scss`; the derived `$xvrl-spacers` map is
the one thing that stays in `_variables.scss` because it is a scale derived from the
unit, not a brand decision.

The unit is `rem`, not `px`, and this matters for accessibility. `1rem` is the
user's chosen root font-size: at the browser default that is 16px, but a user who
raised the default to 24px (common for low-vision users) gets 24px per rem, so
every padding, gap and margin scales up with the text. A `1px` border would stay
`1px` for that user and visually disappear next to 24px text; a `0.0625rem` border
becomes 1.5px and stays proportional. This is why the hardening pass converted
every `Npx` in the SCSS source to `(N/16)rem` — see the _Fluid units_ section
below. The `xvrl-m*`, `xvrl-p*`, `xvrl-gap-*` utility families and every component's
padding read from `$xvrl-spacers` or `$xvrl-gutter`, so the whole surface area honors
the scale. To add a step, extend the `$xvrl-spacers` map in `_variables.scss` (not
`_custom.scss` — the config file owns the _unit_, the framework file owns the
_scale derived from the unit_).

---

## 5. Fluid units everywhere

Nyxvirali uses relative units exclusively so the entire UI scales with the user's root
font-size and viewport. `rem` is the workhorse for sizing that should track the root
font (padding, margins, gaps, widths, heights, border widths, outline widths,
radii). `em` is used for breakpoints and for properties that should track the
_element's_ own font-size (letter-spacing, the `max-width` boundary in
`xvrl-media-down`). `vh` / `vw` appear only inside `clamp()` preferred terms, where
they interpolate a fluid value between a rem floor and ceiling. `clamp()` is the
preferred fluid primitive over raw `vw` because `vw` alone produces unbounded
growth (text becomes unreadably huge on a 4K monitor, or collapses on a 320px
phone) — `clamp(min, preferred, max)` guarantees a sane floor and ceiling while
still scaling smoothly between them.

Breakpoints are the most important place this matters. `$xvrl-breakpoints` in
`_custom.scss` declares `sm: 30em, md: 48em, lg: 64em, xl: 80em, 2xl: 96em` — all
in `em`, relative to the user root. A user on a 24px root hits the mobile layout at
the same _window pixel width_ as a 16px user (30em × 24px = 720px vs 30em × 16px =
480px — both are the point where their respective text becomes comfortable). If the
breakpoints were in `px`, the 24px-root user would be locked into the desktop
layout at 480px while their text was already crowding the edges — the single most
common accessibility regression in CSS frameworks. The `xvrl-media()` and
`xvrl-media-down()` mixins in `_mixins.scss` read `$xvrl-breakpoints` (now resolved
from `_custom.scss` via `@use "custom" as *;`) and emit `@media (min-width: …em)` /
`@media (max-width: … - 0.01em)`, so every responsive rule in the framework
inherits this property.

The hardening pass (run `python3 scripts/nyxvirali_fluid.py` from the repo that owns
this framework) walked `scss/**/*.scss` and converted every `Npx` display value to
`(N/16)rem`: `1px` → `0.0625rem`, `2px` → `0.125rem`, `9999px` (the pill radius in
`$xvrl-radius`) → `624.9375rem`. It skipped `@media` lines (breakpoints were already
`em`), skipped comment lines, and skipped px inside `clamp()` (the fluid type
scale's preferred term was already `rem + vw`). The only intentional `px` that
remains is inside the unused `xvrl-rem()` / `xvrl-fluid()` helper functions in
`scss/abstracts/_functions.scss`, which use `1px` / `16px` as the conversion base
for their own px-to-rem math. Container max-widths (`$xvrl-container-max`) are in
`rem` too, so a raised root font grows the layout cap alongside the text.

---

## 6. How to customize

The workflow is always: edit `scss/abstracts/_custom.scss`, rebuild, ship the
generated `dist/` files. Never edit `_variables.scss`, `_mixins.scss`, `_root.scss`
or the component partials directly — `_variables.scss` `@use`s `_custom.scss` as its
first line and derives the few things that still derive (the `$xvrl-spacers` scale,
the typographic constants, the z-index stack), so your edits there would be silently
overwritten on the next re-derivation and would break the upgrade path. Because
every config var is `!default`, you can also override a value from your own app's
Sass entry without forking `_custom.scss`: `@use "./scss/nyxvirali.scss" with
($xvrl-spacer: 0.875rem);` — the `with` clause sets the var before `_custom.scss`'s
`!default` reads it, so the framework picks up your value. Use `_custom.scss` for
site-wide themes and `@use … with (…)` for one-off integrations. Note that the color
maps (`$xvrl-tokens-light` / `$xvrl-tokens-dark`) are whole maps, so a `with` override
must supply the complete map; for partial color edits, fork `_custom.scss` and
change the individual `"surface"` / `"primary"` entries.

To rebuild, run the Sass compiler against the three entry points (the project's
`package.json` wraps these in `npm run build`, `npm run build:rtl` and
`npm run build:jit`, but the underlying commands are plain `sass`):

```bash
# Expanded + minified core bundle
sass scss/nyxvirali.scss      dist/nyxvirali.css      --style=expanded   --no-source-map
sass scss/nyxvirali.scss      dist/nyxvirali.min.css  --style=compressed --no-source-map
# On-demand utility (JIT) bundle — run scripts/jit-scan.mjs first to populate the keep-list
sass scss/nyxvirali.jit.scss  dist/nyxvirali.jit.css  --style=expanded   --no-source-map
sass scss/nyxvirali.jit.scss  dist/nyxvirali.jit.min.css --style=compressed --no-source-map
# RTL add-on — include after nyxvirali.css; the core already uses logical properties
sass scss/nyxvirali.rtl.scss  dist/nyxvirali.rtl.css  --style=expanded   --no-source-map
sass scss/nyxvirali.rtl.scss  dist/nyxvirali.rtl.min.css --style=compressed --no-source-map
```

A worked before/after: to enlarge the default body type scale, change the `lg`
step in `$xvrl-font-sizes`:

```scss
// Before
"lg":clamp(1.0625rem, 1.0240rem + 0.1923vw, 1.125rem), // After — lift the floor and ceiling one notch
"lg": clamp(1.125rem, 1.0865rem + 0.1923vw, 1.1875rem);
```

Rebuild and every `.xvrl-text-lg`, `.xvrl-alert`, `.xvrl-badge` and form label that reads
`var(--xvrl-fs-lg)` grows by one step with no other edit. After any rebuild, run
`npm run test:contrast` to confirm the new palette still meets WCAG 2.2 AA, and
`npm run check` to syntax-check the JS bundle. The classic (non-ESM) demo bundle
`js/nyxvirali.bundle.js` is regenerated by
`node /home/z/my-project/scripts/build-classic-bundles.js` whenever the ES-module
sources in `js/` change.

---

## 7. The `xvrl-` prefix

Every class, custom property and Sass identifier in Nyxvirali is namespaced with the
`xvrl-` / `xvrl-` / `$xvrl-` prefix so the framework never collides with your app's own
styles or with other libraries. The class prefix is the `$xvrl-prefix` variable
(`"xvrl-"` by default), now declared in `scss/abstracts/_custom.scss`; component
partials build selectors with `.#{$xvrl-prefix}btn`, `.#{$xvrl-prefix}card`, etc., so a
`.xvrl-btn` never matches your app's `.btn`. The CSS custom properties use the `--xvrl-*`
namespace (`--xvrl-surface`, `--xvrl-primary`, `--xvrl-fs-base`, `--xvrl-radius-md`) and the
global JS object is `window.Nyxvirali` (set in `js/nyxvirali.js`, exported by the classic
bundle `js/nyxvirali.bundle.js`). The SCSS token namespace is `--xvrl-*`, emitted in
`scss/base/_root.scss` from the `$xvrl-tokens-light` / `$xvrl-tokens-dark` maps.

To rename the prefix — for example because your app already uses `xvrl-` for something
else — set `$xvrl-prefix: "nx-"` via `@use … with ($xvrl-prefix: "nx-")` and rebuild;
every selector, every `--xvrl-*` custom property alias consumed by components, and
every `data-xvrl-*` attribute flips to `nx-`. The internal Sass variables (`$xvrl-*`)
keep their names regardless, because they are compile-time only and never reach the
browser. The `window.Nyxvirali` global is set in `js/_instances.js` / `js/nyxvirali.js`; if
you need a different global name, edit the attach line in `js/nyxvirali.js` and re-run
`node /home/z/my-project/scripts/build-classic-bundles.js` to regenerate the classic
bundle. Keeping the prefix consistent across CSS, JS and HTML data attributes is what
lets Nyxvirali coexist peacefully inside any host page.
