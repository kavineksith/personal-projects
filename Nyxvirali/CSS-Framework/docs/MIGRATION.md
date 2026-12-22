---
title: Migration
description: Moving between Nyxvirali CSS versions, and the compatibility contract that keeps upgrades boring — including the Nyxvirali CSS lineage and the xvrl- namespace policy.
---

Nyxvirali CSS treats **public API stability** as a release requirement: the
`xvrl-` class prefix, the `Nyxvirali` JavaScript global, the `--xvrl-*` token namespace
and every `data-nyxvirali-*` attribute are documented, stable public API. An
upgrade should never force a mechanical rename across your codebase.

## Compatibility policy

| Surface                                              | Contract                                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Component classes (`xvrl-btn`, `xvrl-card__body`, …) | Stable within a major version                                                             |
| Utility classes (`xvrl-p-4`, `xvrl-md-col-6`, …)     | Stable; new steps/families are additive                                                   |
| Tokens (`--xvrl-*`)                                  | Stable names; values may be refined in minor releases                                     |
| JS API (named exports + `Nyxvirali` global)          | Additive only within a major version                                                      |
| `data-nyxvirali-*` attributes                        | Stable                                                                                    |
| Markup structure of components                       | Element/modifier slots (`__body`, `--lg`) are stable; internal DOM details may be refined |

## Upgrading minor versions

1. Read the changelog — breaking changes are flagged and
   rare.
2. Bump the version in `package.json` and reinstall.
3. If you compile from Sass, rebuild and check for deprecation warnings —
   the test suite compiles with `--fatal-deprecation` settings so the
   sources stay clean.
4. Re-run your visual checks. The coverage matrix in the repo
   (`scripts/matrix-check.mjs`) is a good template for your own.

## Coming from the earlier Nyxvirali CSS source

Nyxvirali CSS v1.0.0 continues the component conventions of the earlier source. In practice:

- **No class renames needed** — the `xvrl-` prefix is identical.
- **No JavaScript API rewrite needed** — use the local runtime at `./js/nyxvirali.js`.
- **No token renames** — `--xvrl-*` custom properties are unchanged.
- **Distribution files** are included under `dist/` in this project folder.

```html
<link rel="stylesheet" href="./dist/nyxvirali.min.css">
<script type="module" src="./js/nyxvirali.js"></script>
```

```js
import { init } from "./js/nyxvirali.js";
init();
```

## v1.0.0 → v1.0.1

A documentation-and-hygiene patch release:

- Documentation expanded and rewritten in `docs/*.md` (the shipped
  Markdown sources are the documentation).
- Development-only artifacts (branding notes, build/test tracking docs)
  removed from the tree.
- No CSS, JS or token changes — drop-in replacement.

## Before upgrading

1. Back up your Sass entry point and theme overrides.
2. Compare the old and new package metadata.
3. Update asset paths only where the changelog says a distribution file name
   changed.
4. Keep existing component class names and data attributes unless a specific
   migration note says otherwise.
5. Rebuild and run your project's visual and interaction tests.
