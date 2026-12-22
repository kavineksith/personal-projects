# Customizing Nyxvirali UI Framework

Nyxvirali UI Framework is a Sass-first design system: every visual token (color, type, spacing, radius, shadow, motion, layout) is a Sass variable with a `!default` flag, so you can override any value by editing one file and rebuilding. This document is the complete guide to theming Nyxvirali. The single file you edit is [`src/scss/config/_custom.scss`](src/scss/config/_custom.scss); it defines the raw framework token names directly — `$themes`, `$font-sizes`, `$font-families`, `$spacing`, `$radii`, `$shadows`, `$durations`, `$easings`, `$breakpoints`, and the rest. `src/scss/config/_settings.scss` and `src/scss/config/_themes.scss` both begin with `@forward "custom";`, so every variable defined in `_custom.scss` is re-exported as `settings.*` and `theme-config.*` and consumed unchanged by `tokens/_index.scss` and the rest of the framework. After any change, rebuild the distribution CSS with the Sass commands in [How to customize](#how-to-customize). Nothing else in the framework needs to be touched for a visual rebrand.

The sections below cover the 60-30-10 color rule Nyxvirali is built around, the supporting color theory, typography, spacing, the fluid-unit philosophy that runs through every measurement, the concrete edit-and-rebuild workflow, the `xvrlui-` class prefix, and the runtime theme system.

---

## The 60-30-10 color rule

The 60-30-10 rule is a classic interior-design proportion that translates cleanly to UI design: it forces you to commit to a dominant field, a secondary surface, and a single restrained accent, instead of scattering equal-weight colors across the screen. In Nyxvirali the breakdown maps onto the colour _roles_ inside each theme palette in the `$themes` map:

- **60% dominant** — the page background. In the default `visual-qr` theme this is the `'bone'` and `'surface'` roles (`'bone': #f2eee8`, `'surface': #f6f5f9`). This is the color the user sees the most, so it should be the quietest.
- **30% secondary** — cards, panels, borders, and body text surfaces. This is the `'panel'` role (`'panel': #f6f5f9`), a near-neutral that supports the dominant field without competing with it. The `'card'`, `'field'`, and `'line'` roles are tints and shades that orbit the panel value.
- **10% accent** — calls to action, links, focus rings, and active states. This is the `'accent'` and `'focus'` roles (`'accent': #7565a8`, `'focus': #7565a8`). Because it appears rarely, even a saturated accent reads as deliberate rather than loud.
- **Ink** (`'ink': #111111`) is the high-contrast text color that sits on top of the 60% field; it is technically part of the 10% but is treated as a structural constant because every screen needs legible text.
- **Semantic colors** `'good'`, `'warn'`, `'danger'` carry status meaning and are used only on alerts, badges, and validation states, so they never threaten the 60-30-10 balance.

Nyxvirali maps these onto its **default theme, `visual-qr`**, defined as an entry in the `$themes` map in `src/scss/config/_custom.scss`. The palette values are **literal hex**, not references to other variables: to rebrand you edit the `'bone'`, `'surface'`, `'panel'`, `'accent'`, `'focus'`, `'ink'`, `'good'`, `'warn'`, and `'danger'` entries of the `visual-qr` map directly. The `dark` and `ocean` entries are alternative themes kept as their own literal hex values; you can add a fourth theme by appending another map entry to `$themes` in `_custom.scss`.

### Worked example — rebranding to a teal/charcoal palette

Suppose a product team wants to shift Nyxvirali from its default warm-bone/lilac palette to a cool teal-on-charcoal identity while keeping WCAG 2.2 AA contrast. Open `src/scss/config/_custom.scss` and edit the `$themes` `'visual-qr'` entry's colour roles directly:

```scss
// BEFORE (default visual-qr palette inside $themes)
'visual-qr': (
  'bone': #f2eee8, 'surface': #f6f5f9, 'panel': #f6f5f9,
  'ink': #111111, 'accent': #7565a8, 'focus': #7565a8,
  'good': #1f7a45, 'warn': #7d5200, 'danger': #b82c38,
  // …remaining roles unchanged
),

// AFTER (teal/charcoal rebrand — edit the roles in place)
'visual-qr': (
  'bone': #f4f6f7, 'surface': #ffffff, 'panel': #ffffff,   // 60% cool bone, 30% white panels
  'ink': #1f2937, 'accent': #0f766e, 'focus': #0f766e,      // charcoal text, deep teal CTAs/focus
  'good': #15803d, 'warn': #b45309, 'danger': #b91c1c,
  // …remaining roles unchanged
),
```

Then rebuild (`sass src/scss/nyxui.scss dist/css/nyxui.css`). The default `visual-qr` theme now resolves `--xvrlui-color-bone`, `--xvrlui-color-panel`, `--xvrlui-color-accent`, `--xvrlui-color-focus`, `--xvrlui-color-ink`, `--xvrlui-color-good`, `--xvrlui-color-warn`, and `--xvrlui-color-danger` to the new hex values, and every component that references those custom properties (`xvrlui-btn`, `xvrlui-card`, `xvrlui-alert`, focus rings, form fields) repaints with no markup changes. To ship a second palette alongside the default instead of replacing it, copy the `visual-qr` block inside `$themes`, rename the key to `'brand'`, and set `$default-theme: 'brand'` in `_settings.scss` (or configure it through a custom entry — see [How to customize](#how-to-customize)).

---

## Color theory

Choosing the palette values is a color-theory exercise, not a taste exercise. The accent lives in a hue family, and the dominant/secondary pair are tints or shades of a neutral that harmonises with it. The three most useful schemes for a UI are **monochromatic** (one hue, varied lightness — safest, very legible), **analogous** (neighbouring hues on the wheel, e.g. teal + blue-green — calm, low-tension), and **complementary** (opposite hues, e.g. teal + coral — high-contrast, use the complement only as the 10% accent). Nyxvirali's default `visual-qr` palette is roughly analogous: a warm bone dominant, a lilac-tinted secondary, and a muted-purple accent, all sitting in the red-violet corner of the wheel.

**Tints and shades** are how you keep the 60-30-10 proportion legible without introducing new hues. A _tint_ is a hue mixed with white (raises lightness); a _shade_ is a hue mixed with black (lowers lightness). For the dominant and secondary fields you almost always want tints of a near-neutral, so the accent can be a more saturated version of the same hue. Concretely: if the `visual-qr` `'accent'` is `#0f766e` (deep teal), good `'bone'`/`'surface'`/`'panel'` choices are tints of a teal-grey such as `#f4f6f7` and `#eef2f3`, not pure white-on-white, because a faint tint of the accent hue ties the whole interface together.

**Contrast** is the non-negotiable constraint. Nyxvirali targets WCAG 2.2 AA: at least 4.5:1 for body text against its background and at least 3:1 for UI components and focus indicators. The accent only needs 3:1 against the surface it sits on when it is a border or icon, but it needs 4.5:1 when it carries text (e.g. a link inside body copy). The `'ink'` value must clear 4.5:1 against `'bone'`. The default `visual-qr` values are tuned to clear these thresholds: `#111111` on `#f2eee8` is roughly 17:1, and `#7565a8` on `#f2eee8` clears 4.5:1 for accent-colored text. When you rebrand, re-check with a contrast tool before shipping. Keep the three semantic colors (`'good'`/`'warn'`/`'danger'`) perceptually distinct from the accent so a danger badge never reads as "just another accent button".

---

## Typography

Nyxvirali's type system is split across four raw config maps in `_custom.scss`: `$font-families`, `$font-sizes`, `$line-heights`, and `$letter-spacings`.

`$font-families` is a map of two stacks. `'sans'` is `('General Sans', ui-sans-serif, system-ui, sans-serif)` — General Sans is the intended brand face, with the OS sans as the no-font-installed fallback. `'mono'` is `('Departure Mono', ui-monospace, SFMono-Regular, monospace)` for code and numeric data. To adopt your own brand face, replace the first list item in each stack; keep the system fallbacks so the UI still renders before your web font loads and on systems that block external fonts.

`$font-sizes` is a fluid clamp scale, not a fixed ramp. Each of the nine steps (`xs`, `sm`, `base`, `lg`, `xl`, `2xl`, `3xl`, `4xl`, `display`) is a `clamp(min, preferred, max)` triple where the _preferred_ middle value is a linear expression in `vw`. For example `'base': clamp(1rem, 0.9519rem + 0.2404vw, 1.125rem)` means: never smaller than 1rem (16px), never larger than 1.125rem (18px), and between those bounds scale smoothly with viewport width. The `vw` coefficient is derived from the min/max and the min/max viewport widths Nyxvirali assumes (22.5rem to 90rem), so the scale is internally consistent: every step grows at the same rate, so headings and body text stay in proportion at every breakpoint. Because the bounds are in `rem`, a user who raises their browser default font-size still gets a larger floor and ceiling — the scale is fluid _and_ accessibility-safe.

`$line-heights` provides four named rhythms: `'tight': 1` (display headlines), `'heading': 1.2` (section titles), `'body': 1.5` (paragraphs — the WCAG-recommended minimum for long-form text), and `'loose': 1.75` (generous reading mode). `$letter-spacings` tightens display type (`'display': -0.03em`, `'title': -0.02em`) and leaves body and mono at `0` so that wide letter-spacing never hurts legibility. Together these four maps feed the `--xvrlui-font-size-*`, `--xvrlui-line-height-*`, and `--xvrlui-track-*` custom properties that the typography layer consumes.

---

## Spacing

`$spacing` is a 21-step rem-based scale, the backbone of every margin, padding, and gap in Nyxvirali. The keys are `'0'`, `'px'`, `'0-5'`, `'1'`, `'1-5'`, `'2'`, `'2-5'`, `'3'`, `'3-5'`, `'4'`, `'5'`, `'6'`, `'7'`, `'8'`, `'9'`, `'10'`, `'12'`, `'14'`, `'16'`, `'20'`, `'24'`. The numeric suffix is the step in units of 0.25rem (4px at the default 16px root), so `'4'` = 1rem, `'8'` = 2rem, `'24'` = 6rem. Half-steps (`'0-5'`, `'1-5'`, `'2-5'`, `'3-5'`) give fine control for component-internal padding. The `'px'` key is the hairline spacer `0.0625rem` (the converted 1px) used for 1-pixel borders and dividers; `'0'` is the literal zero.

Every value is in `rem`, which is the whole point of the scale. Because `rem` is resolved against the browser root font-size, a user who sets their browser default to 20px gets every spacer scaled by 1.25× automatically — padding, gaps, and component dimensions all grow together, so the layout's visual rhythm is preserved instead of collapsing. This is why Nyxvirali never uses `px` for spacing in its compiled output. The scale is emitted as `--xvrlui-space-*` custom properties on `:root` by `src/scss/tokens/_index.scss`, so utilities like `.xvrlui-p-4` and components like `.xvrlui-card` both resolve to the same `var(--xvrlui-space-4)`.

`$gutters` controls container gutters: `'default': 1.5rem` and `'compact': 1rem`. To retune the whole spacing rhythm — say, a denser data-heavy product — shrink the larger steps proportionally (e.g. `'8': 1.75rem`, `'12': 2.5rem`) and the rest of the system follows, because every component and utility reads the same custom properties rather than hard-coding its own padding.

---

## Fluid units everywhere

Nyxvirali is built so that no measurement is locked to a single pixel value. The framework uses four length units deliberately, each where it is most appropriate:

- **`rem`** for everything that should scale with the user's root font-size: spacing, padding, border widths, radii, shadow offsets, component dimensions. This is the default unit throughout `_custom.scss` and the compiled CSS. A user who raises their browser default font-size gets a proportionally larger UI, preserving contrast and tap-target sizes.
- **`em`** for media-query breakpoints. `$breakpoints` is `('xs': 0em, 'sm': 36em, 'md': 48em, 'lg': 64em, 'xl': 80em, '2xl': 90em)`. Using `em` (not `px`) for breakpoints means the layout switches at the same _character-width_ regardless of the user's root font-size: a user at 20px hits the mobile layout at the same number of characters-per-line as a user at 16px, instead of being stuck on the desktop layout longer. Nyxvirali never overrides the root font-size, so the user's choice always wins.
- **`vw`** for fluid type scaling, inside the `clamp()` preferred values in `$font-sizes`. The viewport-width coefficient drives the smooth growth between the `rem` floor and ceiling.
- **`clamp(min, preferred, max)`** as the wrapper that makes type fluid _and_ bounded. The `min` and `max` are `rem` (so they respect the root font-size), the `preferred` middle value mixes `rem` and `vw` so the text scales with the viewport but never escapes the bounds.

Other modern units appear where they are the right tool: `dvh` for dialog max-height (`min(90dvh, 52rem)`) so dialogs fit the dynamic viewport on mobile browsers with collapsing toolbars; `%` for stretch-to-parent layouts; and `aspect-ratio: 1` for square icon buttons and spinners instead of hard-coded pixel dimensions. The rule of thumb Nyxvirali follows: if a value would survive a user doubling their root font-size, it is allowed to be a `rem`; if it must respond to viewport width, it lives in a `clamp()`; if it must respond to a parent, it is `%` or `aspect-ratio`. Hard-coded `px` is reserved for rare hairline values (such as 1px-class borders) where sub-`rem` precision is required.

---

## How to customize

The customization workflow is intentionally minimal: edit one file, run one command.

1. **Edit** `src/scss/config/_custom.scss`. Every token is `!default`, so simply change the right-hand value. For a full rebrand you edit the `$themes` `'visual-qr'` palette's colour roles (`'bone'`, `'panel'`, `'accent'`, `'ink'`, `'good'`, `'warn'`, `'danger'`, …) and optionally the `$font-families` stacks; for a spacing or motion tweak you edit the relevant raw map (`$spacing`, `$durations`, `$easings`, …). For a programmatic override at build time (without editing `_custom.scss`), use a custom entry that configures the modules with `@use ... with (...)` — see the template at `src/scss/nyxui.custom.template.scss`.
2. **Rebuild** the distribution CSS. From the `Nyxvirali/UI-Framework/` project directory, run the exact commands declared in `package.json` under `build:css`:

   ```bash
   # expanded, human-readable (matches package.json build:css first half)
   sass --no-error-css --style=expanded --no-source-map src/scss/nyxui.scss dist/css/nyxui.css
   # minified, production (matches package.json build:css second half)
   sass --no-error-css --style=compressed --no-source-map src/scss/nyxui.scss dist/css/nyxui.min.css
   ```

   Or simply `npm run build:css`, which runs both. `--no-error-css` keeps invalid CSS out of the output, `--no-source-map` keeps the file size down for production, and `--style=expanded`/`--style=compressed` toggle readability versus byte size.

3. **Ship** the two files `dist/css/nyxui.css` and `dist/css/nyxui.min.css` to your application. The JavaScript bundle is unaffected by CSS customization, so `dist/js/nyxui.bundle.js` does not need rebuilding for a visual change.

### Before/after example

A common request is "make the body text one step larger and the corners softer". In `_custom.scss`, edit the `$font-sizes` `'base'` entry and the `$radii` map directly:

```scss
// BEFORE
$font-sizes: (
  "base": clamp(1rem, 0.9519rem + 0.2404vw, 1.125rem), // …rest unchanged
) !default;
$radii: (
  "none": 0,
  "xs": 0.25rem,
  "sm": 0.5rem,
  "md": 1rem,
  "lg": 1.5rem,
  "full": 62.5rem,
) !default;

// AFTER — bump base floor to 1.0625rem and raise md/lg radii
$font-sizes: (
  "base": clamp(1.0625rem, 1rem + 0.3vw, 1.1875rem), // …rest unchanged
) !default;
$radii: (
  "none": 0,
  "xs": 0.375rem,
  "sm": 0.75rem,
  "md": 1.25rem,
  "lg": 2rem,
  "full": 62.5rem,
) !default;
```

After rebuilding, `--xvrlui-font-size-base` and every `--xvrlui-radius-*` token reflect the new values, and all components that read them (buttons, cards, inputs, dialogs) pick up the change with zero markup edits. Because `$font-sizes` and `$radii` are the raw knobs defined directly in `_custom.scss` (and only re-exported by `_settings.scss` via `@forward`), there is exactly one place to edit and no risk of the two layers drifting apart.

---

## Prefix

Every class, custom property, and data attribute Nyxvirali emits is namespaced with the `xvrlui-` prefix. This is **hard-coded** — there is no `$prefix` variable to reconfigure, by design: a fixed prefix guarantees that Nyxvirali's selectors never collide with your application's own classes or with another framework loaded on the same page, and it makes Nyxvirali's styles trivially greppable in a larger codebase. The classes you will use day-to-day include layout and utility classes (`.xvrlui-container`, `.xvrlui-grid`, `.xvrlui-flex`, `.xvrlui-p-4`, `.xvrlui-text-center`), surface classes (`.xvrlui-card`, `.xvrlui-panel`, `.xvrlui-divider`), action classes (`.xvrlui-btn`, `.xvrlui-btn--primary`, `.xvrlui-icon-btn`, `.xvrlui-badge`, `.xvrlui-chip`), form classes (`.xvrlui-input`, `.xvrlui-label`, `.xvrlui-switch`, `.xvrlui-range`, `.xvrlui-file`), overlay classes (`.xvrlui-dialog`, `.xvrlui-popover`, `.xvrlui-drawer`, `.xvrlui-toast`, `.xvrlui-dropdown`), navigation classes (`.xvrlui-tabs`, `.xvrlui-accordion`, `.xvrlui-pagination`), and feedback classes (`.xvrlui-alert`, `.xvrlui-progress`, `.xvrlui-spinner`).

The CSS custom properties follow the same convention: `--xvrlui-color-*` for theme colors, `--xvrlui-space-*` for spacing, `--xvrlui-font-size-*` for type, `--xvrlui-radius-*` for radii, `--xvrlui-shadow-*` for shadows, `--xvrlui-line-height-*`, `--xvrlui-track-*`, `--xvrlui-duration-*`, and `--xvrlui-ease-*` for motion. You can read any of these directly from your own CSS with `var(--xvrlui-space-4)` and so on. On the JavaScript side the prefix is mirrored in the global API names `window.NyxUI` and `window.NyxThemeManager`. If you genuinely need a different prefix, the supported path is a find-and-replace across `src/` followed by a rebuild — but in practice the fixed `xvrlui-` prefix is the safer choice and should be left alone.

---

## The theme system

Nyxvirali ships with three built-in color palettes defined as entries in the `$themes` map in `src/scss/config/_custom.scss`: `visual-qr` (the light, warm-bone default), `dark` (a deep-violet dark mode), and `ocean` (a cool blue-green light variant). The default theme — the one applied at `:root` with no explicit attribute — is controlled by `$default-theme` in `src/scss/config/_settings.scss`, which is set to `'visual-qr'`. You can change it to `'dark'` or `'ocean'` to make a different palette the site-wide default, or to a custom theme key you have added to the `$themes` map.

At runtime, every theme is emitted as a CSS rule keyed on the `data-xvrlui-theme` attribute. The selector `[data-xvrlui-theme="dark"]` carries the dark palette, `[data-xvrlui-theme="ocean"]` carries the ocean palette, and so on. To switch themes on a page or a subtree, set the attribute on any ancestor element (`<html data-xvrlui-theme="dark">` for the whole page, or `<section data-xvrlui-theme="ocean">` for a single region) and the nested subtree repaints instantly with no JavaScript. Nyxvirali also respects the OS: when the user's system prefers dark mode and no explicit `data-xvrlui-theme` is set, the `dark` palette is applied at `:root` via a `prefers-color-scheme: dark` media query, so the framework follows the user's preference without requiring JS. Themes listed in `$dark-themes` (just `'dark'` by default) additionally advertise `color-scheme: dark` so native form controls and scrollbars render in their dark variant.

For programmatic control, the JavaScript `NyxThemeManager` (exposed as `window.NyxThemeManager`) sets and persists the `data-xvrlui-theme` attribute and can query the available theme names. The full theme API is: read the current theme, set a theme by name (which writes the attribute and dispatches a theme-change event the CSS reacts to), and enumerate the keys of `$themes`. To add a new built-in theme, append a map entry to `$themes` in `_custom.scss` with all the required color roles (`ink`, `bone`, `panel`, `accent`, `focus`, `surface`, `good`, `warn`, `danger`, and the supporting roles like `line`, `card`, `field`, `chip`, `muted`, `lilac`, `text`, `text-muted`, `border`, `on-accent`, `on-danger`, `control-border`), rebuild the CSS, and the new theme is immediately available both via `data-xvrlui-theme="your-name"` and via the theme manager.
