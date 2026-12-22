---
title: Migration
description: Coming from Bootstrap 5, upgrading within the v3 line, or moving to the 1.x stable line — what changes and what never does.
---

Nyxvirali Design Framework keeps its public class names Bootstrap-compatible where markup
overlaps, and its own additions stable across releases.

## Compatibility contract

| Surface | Contract |
| --- | --- |
| Component classes (`btn`, `card`, `modal`, …) | Stable within 1.x; Bootstrap-compatible names keep their meaning |
| Utilities (`py-6`, `fs-xl`, `cluster`, …) | Stable; additions are additive |
| Tokens (`--nyxdf-*`) | Stable names — a documented public namespace |
| JS API (`Nyxvirali.*`) | Additive within 1.x |
| `data-toggle` / `data-nyxdf-*` attributes | Stable |

## Coming from Bootstrap 5

The class vocabulary intentionally overlaps Bootstrap's — `btn btn-primary`,
`card`, `alert alert-success`, `form-control`, `modal`, `breadcrumb`,
`pagination`, `list-group`, `nav-tabs` all mean what you expect. Key
differences:

| Bootstrap 5 | Nyxvirali Design Framework |
| --- | --- |
| `d-flex` / `d-grid` | same names, token-driven |
| `text-muted` | same |
| `mb-3` spacing | same pattern, larger scale (to 36) |
| jQuery plugins | zero-dependency ES module (`window.Nyxvirali`), optional jQuery bridges |
| `data-bs-toggle` | `data-toggle` (and `data-nyxdf-*` for exclusive features) |
| SCSS variables | CSS custom properties (`--nyxdf-*`) |

Most Bootstrap markup renders correctly by simply swapping the stylesheet —
then swap the `data-bs-*` prefixes and adopt NYXVIRALI-specific components
(rating, steps, dropzone, menu, tree, empty states) where useful.

## v3.x → 1.0.x

The 1.0.0 stable release re-versioned the package from the 3.7 line and
closed its findings:

- The JS runtime version now matches the package version
  (`Nyxvirali.version === "1.0.1"`).
- `vendor/` and `scripts/` no longer ship in the downloaded repository archive; bring your
  own jQuery if you use the compat layer.
- The rebrand completed: `window.Nyxvirali` (was `window.Lilac`),
  `data-nyxdf-*` attributes, `nyxdf-theme` storage key. The `--nyxdf-*`
  token namespace is kept as documented public API.

## v1.0.0 → v1.0.1

A documentation-and-hygiene patch release — new `docs-site/` documentation
website, dev-only artifacts removed, no CSS/JS behavior changes. Drop-in
replacement.

## Before upgrading

1. Read the changelog.
2. Back up your token overrides.
3. Re-run your visual checks — the browser audit in `tests/` is a good
   template.
