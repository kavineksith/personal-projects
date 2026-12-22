---
title: FAQ
description: Answers to the questions that come up when adopting Nyxvirali CSS — names, builds, browser support, production readiness.
---

## Why do the class prefix and files still say "nyxvirali"?

Nyxvirali CSS continues the source framework's conventions: the `xvrl-` class
prefix, `nyxvirali.css` distribution names, the `Nyxvirali` JS global and the
`--xvrl-*` tokens are **documented, stable public API** carried forward for
migration safety. Renaming them would break every consuming project for
zero functional gain — so the product is called Nyxvirali while the technical
namespaces stay compatible.

## Full build, JIT build or PurgeCSS — which one?

| Build                        | Gzip    | When to use                                                                           |
| ---------------------------- | ------- | ------------------------------------------------------------------------------------- |
| `dist/nyxvirali.min.css`     | ≈ 23 KB | default choice; prototypes and apps using most of the framework                       |
| `dist/nyxvirali.jit.min.css` | ≈ 10 KB | content-scanned subset — configure `nyxvirali.config.mjs` and run `npm run build:jit` |
| `dist/nyxvirali.purged.css`  | ≈ 11 KB | full build passed through PurgeCSS with a safelist                                    |

All three are regenerated and verified in the release pipeline; switching
between them never changes markup.

## Does the JavaScript layer have dependencies?

No. `js/nyxvirali.js` and `js/position.js` are plain ES modules with zero
runtime dependencies, no `eval`, no dynamic `innerHTML`, and they work under
a strict CSP. The CSS-first components also render perfectly with no
JavaScript at all.

## Which browsers are supported?

Modern evergreen browsers. The release battery verifies Chromium and Firefox
(124 automated checks per engine). WebKit verification and a manual
screen-reader audit (NVDA, VoiceOver) remain open environment-limited items —
run them in your target environment before certifying for regulated
accessibility contexts.

## Is it production-ready?

The framework is newly released (v1.x) and **not yet used in production** —
it was built as a personal portfolio project to demonstrate Sass
architecture, a JIT utility system, cross-engine CSS parity and WCAG contrast
engineering. Treat it as an early release: try it, build with it, and send
feedback.

## How do I retheme it?

Override the `--xvrl-*` custom properties — see the
[Theming page](THEMING.md). Every component reads from tokens, so one
override block rebrands the entire UI, in both light and dark themes.

## Does it support RTL?

Yes, by construction. All utilities and components use CSS logical
properties, and a dedicated RTL build (`dist/nyxvirali.rtl.css`) ships in the
package. The browser test matrix covers both directions.

## Can I use only the utilities, without components?

Yes — `@use "./scss/nyxvirali.scss" as *` with layer selection, or import the
utility layer only:

```scss
@use "./scss/utilities/api" as *;
```

The layers (`base`, `layout`, `components`, `forms`, `utilities`) can be
composed freely.

## Where do I report issues?

The project is published for review and reuse — open an issue in the
repository with a reduced test case, the browser/engine pair and the theme
(direction + light/dark) you saw it in.
