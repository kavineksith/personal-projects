# Customizing Nyxvirali Design Framework

Nyxvirali is a Sass-first UI framework: every design token is a single SCSS
variable, and every one of those variables is `!default`-declared in one file —
`scss/abstracts/_custom.scss`. You theme Nyxvirali by editing that file (or
overriding the variables before the framework loads), then recompiling. There
are no runtime theme objects, no CSS-in-JS, and no build-time JSON config to
learn; the customizer is plain Sass, which means it composes with everything
else you already do in Sass — `@use`, `@forward`, `map.merge`, `color.adjust`,
and so on.

The variables you edit are the **raw framework palette names** — `$bone`,
`$ink`, `$panel`, `$nyxdf-tint`, `$font-sans`, `$spacer`, `$radius`, `$shadow-*`,
`$ease`, `$duration`, `$breakpoints`, `$gutter`, `$prefix`, … There are no
`$nyxdf-*` indirection aliases: the same name the rest of the framework reads is
the name you set. Under Sass `@use` a variable may be declared in exactly one
module, so `scss/abstracts/_variables.scss` does `@use "custom" as *;` to bring
these raw names into scope (its `$tokens-light` / `$tokens-dark` maps and
derived tokens like `$primary: $ink`, the `$spacers` map, and the `$fs-*`
aliases reference them directly) without redeclaring a single one.

This document walks through each group of tokens, the design rationale behind
the defaults, and concrete worked examples. Read it alongside
`scss/abstracts/_custom.scss`, which is heavily commented and mirrors the
section order below.

---

## The 60-30-10 color rule

The 60-30-10 rule is a long-standing interior-design heuristic that translates
cleanly to interface color: a balanced UI allocates color by visual *area*,
not by count of shades. **60%** is the *dominant* — the page background, the
single largest surface, kept at the lowest contrast so it recedes. **30%** is
the *secondary* — raised surfaces, cards, panels, borders, and body text;
this layer carries the structure. **10%** is the *accent* — the highest-
contrast color, reserved for primary CTAs, links, focus rings, and the few
elements that must pull the eye. The discipline is not aesthetic only: by
giving the accent a small, defined budget you force yourself to use it for
*meaning* (one action per screen, one link color, one focus treatment) rather
than decoration, which is exactly what accessibility guidelines reward.

Nyxvirali maps the rule directly onto three raw config variables, which are also
the names the rest of the framework reads:

- `$bone` → the 60% *dominant* — page background, the largest area, lowest
  contrast. Emits the `--nyxdf-bone` custom property.
- `$panel` → the 30% *secondary* — raised surfaces, cards, fields. Emits
  `--nyxdf-panel` / `--nyxdf-surface-raised`. The structural 30%.
- `$ink` → the 10% *accent* — text, primary buttons, links, focus rings.
  Emits `--nyxdf-ink` / `--nyxdf-primary`. The 10% that carries intent.

A fourth token, `$nyxdf-tint`, is a decorative accent wash (skeleton shimmer,
switch-off fill, accent surfaces) that is *not* part of the 10% — it is a
low-saturation tint of the dominant hue used for affordances that must be
visible but must not compete with the accent.

### Worked example: navy / coral rebrand

Suppose a brand wants a deep navy canvas with coral CTAs. Edit the raw names
directly in `scss/abstracts/_custom.scss`:

```scss
$bone:   #0f1730 !default;  // 60% — deep navy page background
$panel:  #18203a !default;  // 30% — raised navy panels / cards
$ink:    #ff6b5e !default;  // 10% — coral CTAs, links, focus
$nyxdf-tint: #233056 !default;  // navy tint for skeletons / fills
```

Nyxvirali derives borders (`--nyxdf-line`, `--nyxdf-border-strong`), muted text
(`--nyxdf-text-muted`), hover and inverted states from these roles, so a single
four-line edit re-skins the whole framework. Before shipping, verify
contrast against the new surfaces with a tool such as WebAIM Contrast Checker
or the browser DevTools "contrast" badge: **WCAG 2.2 AA requires ≥4.5:1 for
body text and ≥3:1 for large text and for UI component boundaries** (focus
indicators, form controls, the sole-identifier edges on dropzones, steps, and
rating rings — see `scss/abstracts/_variables.scss` comments on the v3.2.0
boundary re-measure). The coral `#ff6b5e` on navy `#0f1730` clears 4.5:1 for
text; for status colors (`$good`/`$warn`/`$danger`/`$info`) pick dark-enough
steps that pass AA as *text*, not only as fills — Nyxvirali already separates
`$good`/`$good-text` etc. for exactly this reason, so mirror that pattern
when you add brand status steps. Note that the derived semantic fills
(`$good`, `$warn`, …) are themselves raw names in `_custom.scss`, so a full
re-brand edits those in the same file rather than reaching for a separate
`$nyxdf-color-good` alias.

---

## Color theory

The 60-30-10 rule tells you *how much* of each color to use; color theory
tells you *which* colors sit well together. The three schemes you will reach
for most often:

- **Complementary** — two hues directly opposite on the color wheel (e.g.
  navy `#0f1730` and coral `#ff6b5e`, or the framework's `#f2eee8` `$bone`
  with `#111` `$ink`). This is the highest-contrast pairing and is ideal when
  the accent must *pop* against the dominant — landing pages, marketing CTAs,
  and the classic light-page/dark-text editorial look. The risk is vibration
  when both colors are fully saturated and large; mute one (the dominant) and
  keep the accent small (the 10% budget enforces this).
- **Analogous** — two or three hues adjacent on the wheel (e.g. a blue-teal-
  green family). Low tension, calm, good for dashboards and internal tools
  where you want many surfaces to feel related. Nyxvirali's default `$nyxdf-tint:
  #e0ddeb` is an analogous lavender wash of the warm `$bone` dominant, which
  is why skeletons and fills read as "same family" rather than "different
  color".
- **Triadic** — three hues evenly spaced (e.g. red / yellow / blue). Vibrant
  and playful; use it for brands that want energy, but reserve two of the
  three for status colors (`$good`/`$warn`/`$danger`) and keep the third as
  the `$ink` accent so the 10% budget still holds.

### Deriving tints, shades, and borders

You rarely hand-pick every step. Pick the dominant hue once, then derive:
a **tint** (add white / raise lightness) for hover fills, skeletons, and
disabled surfaces; a **shade** (add black / lower lightness) for borders,
pressed states, and text on light surfaces. In Sass this is one line:

```scss
@use "sass:color";
$nyxdf-tint: color.mix($bone, white, 12%);              // 12% toward white
$line:   color.adjust($bone, $lightness: -18%);     // darker shade
$muted:  color.adjust($ink,  $lightness: +28%);     // lighter accent
```

`color.mix` and `color.adjust` keep your palette on a single hue axis, so
borders and muted text always look like *the same brand, darker or lighter*
rather than a separately chosen gray. Nyxvirali's `$line`, `$line-strong`, and
`$muted` are authored this way against the `$bone`/`$ink` pair — when you
redefine `$bone`/`$panel`/`$ink`, audit those derived tokens in
`scss/abstracts/_custom.scss` and re-derive them to match, or you will get a
brand canvas with off-brand gray borders. Because every palette token is a
raw name in the same file, the entire ramp (`$bone`, `$panel`, `$card`,
`$field`, `$fill`, `$line`, `$line-strong`, `$muted`, `$ink`, `$ink-hover`,
`$nyxdf-tint`, plus the semantic `$good`/`$warn`/`$danger`/`$info` and their
`*-text` steps) is editable in one place, and `_variables.scss`'s
`$tokens-light` / `$tokens-dark` maps pick the new values up automatically
through `@use "custom" as *;`.

---

## Typography

Typography is set with two font stacks and one fluid scale:

```scss
$font-sans: "General Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif !default;
$font-mono: "Departure Mono", ui-monospace, sfmono-regular, menlo, monospace !default;
```

Swap the first family in each stack to rebrand — the trailing system fallbacks
ensure the UI never breaks if your web font fails to load. To self-host,
declare an `@font-face` and point the first family at it; Nyxvirali never
hardcodes a font path.

The `$font-sizes` map is a **fluid type scale**: every entry is a CSS
`clamp(min, preferred, max)`. `min` and `max` are in `rem`, so they grow
proportionally when a user raises their browser's default font size — Nyxvirali
never overrides the root font-size preference (see `scss/base/_root.scss`).
The `preferred` value is `Nrem + Mvw`, a linear interpolation between the min
(at the smallest viewport) and the max (at the largest viewport), so text
scales *smoothly* with viewport width rather than jumping at breakpoints:

```scss
"body":    clamp(1rem,      0.9519rem + 0.2404vw, 1.125rem),  // 16px → 18px
"display": clamp(2.5rem,    1.756rem  + 3.048vw,  4.5rem),    // 40px → 72px
```

To extend the scale, add a key to `$font-sizes`; the legacy `$fs-*` aliases
(`$fs-md`, `$fs-body`, …) and the `fs()` helper pick it up automatically.
Vertical rhythm and optical tightening live on scalar tokens rather than a
map: the line-heights `$lh-display: 1`, `$lh-heading: 1.2`, `$lh-text: 1.5`,
`$lh-tight: 1.15`, `$lh-loose: 1.75` tune the leading per role, and the
letter-spacing (tracking) tokens `$track-mono: 0.06em`, `$track-body:
-0.01em`, `$track-title: -0.02em`, `$track-display: -0.04em` tune the optical
tightening — display headings get a tight track and a near-1 line-height for
impact, body copy gets a generous 1.5 line-height and a slightly negative
track for readability, and mono gets a positive track so Departure Mono's
glyphs do not collide. All of these are raw names in `_custom.scss`; edit
them directly and the typography layer re-reads them on the next build.

### How type ties to 60-30-10

Headings are set in the **accent** color (`$ink` → `--nyxdf-ink`) — they are the
10% that signals structure and draws the eye. Body copy is set in a muted
derivative of the accent (the `$muted` token, a lighter shade) so long-form
text stays readable without competing with headings. The dominant and
secondary colors (`$bone`, `$panel`) are the canvas the type sits on. This
keeps the 10% budget honest: if you make *everything* the accent color, you
have no accent left, so reserve `$ink` for headings, CTAs, links, and focus.

---

## Spacing

Spacing is driven by one base unit:

```scss
$spacer: 0.25rem !default;   // 4px at the default 16px root
```

The full `$spacers` scale in `scss/abstracts/_variables.scss` derives every
step from `$spacer` — `1` is `$spacer`, `2` is `$spacer * 2`, `0_5` is
`$spacer * 0.5`, up to `96` (`$spacer * 96`). Because `$spacer` is in `rem`,
**the entire spacing scale scales with the user's root font size**: a visitor
on a 24px root (a common low-vision setting) gets proportionally larger gaps,
padding, and margins, so your layout's whitespace breathes the same way your
type does. This is the single most important reason to avoid `px` for
spacing — a `padding: 16px` is locked to device pixels and ignores the user's
font-size preference, while `padding: 1rem` respects it.

To re-tune the scale, change `$spacer` (e.g. `0.3125rem` for a roomier 5px
base). Every utility (`nyxdf-p-4`, `nyxdf-gap-6`, `nyxdf-m-auto`) and every component
that reads a spacer picks up the new base automatically — there are no
hardcoded padding values in the component layer to chase. The `px` step in
the map (`px: 1px` historically) is retained as a named "one device pixel"
escape hatch for hairlines; it is now `0.0625rem`, which at the default root
renders as one pixel but still scales if the user zooms.

The scale is intentionally Tailwind-compatible in its keys (`0`, `0_5`, `1`,
`1_5`, … `96`) so teams migrating from Tailwind keep their muscle memory:
`nyxdf-p-4` is the same `1rem` as Tailwind's `p-4`. The half-steps (`0_5`,
`1_5`, `2_5`, `3_5`) cover the in-between sizes Tailwind omits, which Nyxvirali
uses for tight component internals (chip padding, badge insets). Beyond the
named steps, components also read `$gutter` (grid column gap, default
`1.5rem`) and `$container-padding` (edge padding, default `1rem`), both in
`rem` and both overridable from `_custom.scss` — so a denser marketing layout
and a roomier editorial layout can share the same component SCSS and differ
only in three spacing tokens.

---

## Fluid units everywhere

Nyxvirali is committed to user-font-relative sizing: **every length in the
compiled CSS is `rem`, `em`, `vh`, `vw`, `%`, or a `clamp()` of those — never
`px`** (verified: the compiled `dist/nyxvirali-design.css` contains zero `px` tokens
outside of `url()` data and `@media` queries). This is enforced in three
places:

1. **Config tokens** — radii, shadows, spacers, font sizes are all `rem` or
   `rem`+`vw` in `scss/abstracts/_custom.scss`.
2. **Component declarations** — borders, outlines, gaps, translates, blur
   radii, and box-shadow offsets are authored directly in `rem` (a `1px`
   border is written as `0.0625rem`), so every declaration scales with the
   root font-size.
3. **Breakpoints** — `$breakpoints` are in `em` (e.g. `sm: 36em`,
   `md: 48em`), not `px`. A user on a 24px root font hits the mobile layout
   at the same *window pixel-width* as a 16px user, instead of being locked
   into the desktop layout past their comfortable reading width. `1em = 16px`
   at the default root.

Viewport-relative heights use `vh` (and `dvh`/`svh` where supported for
mobile browser chrome). The one deliberate exception is the `rem()` and
`fluid()` converter functions in `scss/abstracts/_functions.scss`, which keep
`px` internally as the math baseline they convert *from* — those `px` never
reach the compiled CSS. The net effect is that a user who sets a 24px root
font size (a common low-vision accommodation) sees every dimension — type,
padding, border, gap, shadow offset, radius — scale up by 1.5x together,
preserving your design's proportions instead of breaking them, while a user
on a default 16px root sees the exact pixel values you authored.

---

## How to customize

The workflow is: edit one file, run one (or three) Sass command(s), ship the
compiled CSS.

1. Open `scss/abstracts/_custom.scss`. Every variable is `!default` and uses
   the **raw framework name**, so uncomment a line and change its value to
   override. You edit `$bone`, `$ink`, `$panel`, `$nyxdf-tint`, `$font-sans`,
   `$spacer`, `$radius`, `$shadow-*`, `$ease`, `$duration`, `$gutter`,
   `$container-maxs`, `$breakpoints`, and `$prefix` directly — these are the
   names `_variables.scss`, `_mixins.scss`, `_functions.scss`, and every
   component read. There is no `$nyxdf-*` alias layer to keep in sync.
2. Recompile:
   ```bash
   sass scss/nyxvirali-design.scss dist/nyxvirali-design.css      --style=expanded   --no-source-map   # build:css
   sass scss/nyxvirali-design.scss dist/nyxvirali-design.min.css  --style=compressed --no-source-map   # build:min
   npm run build:jit    # tree-shakes utilities via scripts/jit-scan.mjs → dist/nyxvirali-design.jit.css
   ```
   (These are the `build:css`, `build:min`, and `build:jit` npm scripts in
   `package.json`.)
3. Reload the page. The `--nyxdf-*` custom properties on `:root` update, and
   every component re-skins.

### Before / after

**Before** (default warm-neutral Nyxvirali):

```scss
// scss/abstracts/_custom.scss — defaults
$bone:      #f2eee8 !default;   // bone page background
$panel:     #f6f5f9 !default;   // panel surfaces
$ink:       #111111 !default;   // ink CTAs / text
$font-sans: "General Sans", ui-sans-serif, system-ui, sans-serif !default;
$spacer:    0.25rem !default;
$prefix:    "nyxdf-" !default;
```

**After** (deep navy brand with coral accent and a tighter scale):

```scss
$bone:      #0f1730 !default;
$panel:     #18203a !default;
$ink:       #ff6b5e !default;
$nyxdf-tint:    #233056 !default;
$font-sans: "Söhne", ui-sans-serif, system-ui, sans-serif !default;
$spacer:    0.3125rem !default;   // roomier 5px base
$prefix:    "nyxdf-" !default;
```

Then `npm run build:css && npm run build:min`. The compiled `dist/nyxvirali-design.css`
now emits `--nyxdf-bone: #0f1730; --nyxdf-panel: #18203a; --nyxdf-ink: #ff6b5e;` on
`:root`, and every `.nyxdf-btn`, `.nyxdf-card`, and `.nyxdf-nav-link` picks up the new
palette with no per-component edits. Verify contrast (WCAG 2.2 AA: ≥4.5:1
text, ≥3:1 UI) before shipping the dark variant — Nyxvirali's `$tokens-dark`
map in `scss/abstracts/_variables.scss` may need its derived borders/muted
text re-measured against the new dark surfaces.

A few practical notes. First, because every config variable is `!default`,
you can also override *without* editing `_custom.scss` — `@use` the framework
after declaring your own values, and Sass's `!default` semantics mean yours
win. This is how a product app composes Nyxvirali under its own brand layer
without forking the framework. Second, the JIT build (`npm run build:jit`)
scans your markup for the utility classes you actually use and tree-shakes
the rest, so a customized build is also a smaller build — run it for
production, run the full `build:css` for development so every utility is
available. Third, the JS layer (`js/nyxvirali-design.js`) reads component classes by
their prefixed names (`.nyxdf-modal`, `.nyxdf-tabs`, …), so if you change
`$prefix` you must update the class names used by `demo/index.html` and the
selector strings / `className` / `classList` arguments in
`js/nyxvirali-design.js` in lockstep, then rebuild, so the selectors stay in
sync — the prefix is not purely a compile-time concern.

---

## Class prefix

Every Nyxvirali component and utility class is prefixed `nyxdf-` (e.g. `.nyxdf-btn`,
`.nyxdf-card`, `.nyxdf-flex`, `.nyxdf-p-4`), controlled by:

```scss
$prefix: "nyxdf-" !default;
```

The prefix is applied two ways: **utilities** read `$prefix` (declared in
`_custom.scss` and brought into `_variables.scss`'s scope by `@use "custom"
as *;`) via `#{$prefix}` interpolation, so `.nyxdf-flex`, `.nyxdf-gap-6`, etc. are
generated automatically. **Component classes** (`.nyxdf-btn`, `.nyxdf-card`,
`.nyxdf-modal`, …) are prefixed in the SCSS source itself, and the matching
class attributes in `demo/index.html` and the selector strings / `className` /
`classList` arguments in `js/nyxvirali-design.js` are prefixed in lockstep, so
the JS that queries `.nyxdf-modal` and toggles `.nyxdf-tabs` lines up with
the CSS.

> **Naming caveat — the spacing utilities are the exception.** The spacing
> family (`generate-spacing` in `scss/utilities/_api.scss`) emits **bare,
> unprefixed** class names (`.mt-2`, `.p-4`, `.mx-auto`, …) — it does not
> apply `$prefix`, unlike every other utility family (`.nyxdf-text-center`,
> `.nyxdf-bg-sunken`, `.nyxdf-flex`, … are prefixed). Both live in the same
> utilities layer, so the compiled CSS contains both conventions:
> `.mt-2` (bare) and `.nyxdf-text-center` (prefixed). Check
> `dist/nyxvirali-design.css` (or run `npm run jit` and read
> `scss/_jit-keep.scss`) for the exact name of a utility before relying on
> it.

The prefix exists to avoid collisions when Nyxvirali ships alongside another
framework (Zyrion, Klyra, Bootstrap, Tailwind) on the same page. State and
a11y helper classes — `is-active`, `is-open`, `show`, `collapse`,
`visually-hidden`, `sr-only`, `fade`, `active`, `disabled`, `animate-*`,
`no-js` — are deliberately left *unprefixed* because they are convention
names shared across frameworks and expected by assistive technology and
reduced-motion CSS. To use a different prefix (or none), set `$prefix`,
update the prefixed names in `demo/index.html` and
`js/nyxvirali-design.js` to match, and rebuild; the `nyxdf-` default matches
Zyrion and Klyra so a multi-framework page has consistent, non-colliding
namespaces.

In the compiled CSS the prefix shows up two ways: as the literal selector
`.nyxdf-btn { … }` in the components layer, and as the interpolated selector
`.nyxdf-flex` / `.nyxdf-text-center` in the utilities layer (generated from
`#{$prefix}`) — with the spacing utilities (`.mt-2`, `.p-4`, …) as the
documented bare-name exception above.
The matching custom properties are namespaced `--nyxdf-*` (e.g. `--nyxdf-bone`,
`--nyxdf-btn-height`, `--nyxdf-fs-body`) regardless of the prefix value, because
they are framework-internal and never need to avoid a collision with a third
party. Note that the SCSS config variables themselves use **raw, un-namespaced
names** (`$bone`, `$ink`, `$spacer`, `$radius`, …) rather than a `$nyxdf-*`
prefix: this makes `_custom.scss` read like the rest of the framework and
removes an indirection layer, but it also means that if you `@use` both
Nyxvirali and another Sass framework that declares its own `$spacer` or `$ink`
in the *same* stylesheet namespace, the two can clash. The standard remedy is
to `@use "./scss/abstracts" as xy;` (a named namespace) and reach
the tokens as `xy.$bone`, `xy.$spacer`, …, which keeps each framework's raw
names isolated to its own namespace without forcing the customizer to learn a
parallel set of `$nyxdf-*` aliases.
