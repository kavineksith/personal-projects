---
title: FAQ
description: Answers to the questions that come up when adopting Nyxvirali Design Framework — Bootstrap parity, the token prefix, jQuery, builds and production readiness.
---

## Why do CSS custom properties start with `--nyxdf-*`?

The `--nyxdf-*` namespace is a **documented, stable public API** carried
forward from the framework's earlier identity. Renaming it would break
every consuming theme for zero functional gain. The product and package are
Nyxvirali (`nyxvirali-design-framework`, `window.Nyxvirali`, `data-nyxdf-*`); the token prefix is
compatibility.

## How Bootstrap-compatible is it really?

The shared vocabulary — buttons, cards, alerts, forms, modals, nav,
pagination, tables, badges — keeps Bootstrap's names and markup shapes, so
most Bootstrap markup renders correctly by swapping the stylesheet. The
differences: SCSS variables become `--nyxdf-*` custom properties, jQuery
plugins become a zero-dependency module, and NYXVIRALI adds components
Bootstrap doesn't have (rating, steps, dropzone, menu, tree, empty states,
callouts).

## Is JavaScript required?

No. Every component renders with CSS alone; the runtime adds interaction.
Import the module and it self-initializes — no constructor calls needed.

## Does the runtime depend on jQuery?

No. jQuery is *supported*, not required — when it is present the module
attaches `nyxviraliValidate` / `nyxviraliModal` / `nyxviraliOffcanvas` bridges.
Consumers bring their own jQuery.

## Full build or JIT build?

`dist/nyxvirali-design.min.css` ships everything; `npm run build:jit` scans your
templates and emits `dist/nyxvirali-design.jit.css` with only the classes you use.
Same markup, same tokens — switch anytime.

## Which browsers are supported?

Modern evergreen browsers (Chromium, Firefox, Safari). WebKit engine
verification and the manual screen-reader audit were not completed in the
release environment; run the browser checks in your target environment
before relying on them.

## Does it work with a strict CSP?

Yes — the runtime is free of `eval`, `new Function` and dynamic
`innerHTML`, verified by 358 automated strict-CSP checks. The only inline
script a page needs is the one-line anti-FOUC theme guard, which can be
hash-pinned.

## Is it production-ready?

Nyxvirali Design Framework is newly released (v1.x) and **not yet used in production** — it
was built as a personal portfolio project to demonstrate Sass architecture,
accessible component design, browser-engine parity work and front-end
engineering practice. Treat it as an early release.

## Where do I report issues?

Open an issue in the repository with a reduced test case, the theme and
direction you saw it in, and whether the runtime was active.
