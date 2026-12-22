---
title: FAQ
description: Questions that come up when adopting Nyxvirali UI Framework — themes, the runtime, jQuery, browser support and production readiness.
---

## Do I need JavaScript to use Nyxvirali UI Framework?

No. Every component renders correctly with the stylesheet alone — the
runtime only adds interaction (dialogs, dropdowns, tabs, accordion, toast,
form behaviors). You can ship CSS-only and adopt the runtime later,
per-component.

## How do the four themes work?

Themes are semantic token sets applied via `data-xvrlui-theme` on `<html>` or
any subtree. Switch at runtime with the `NyxThemeManager` — it applies the
attribute, persists the choice, and every component follows instantly. See
[Theming](THEMING.md).

## Is jQuery required?

No — the runtime has zero dependencies. An optional adapter
(`./src/js/adapters/jquery.js`) bridges the controllers into jQuery plugins for legacy
codebases; consumers bring their own jQuery.

## Which browsers are supported?

Modern evergreen browsers. The repository test suite
(`npm test`) covers the runtime logic under Node; WebKit verification and a
manual screen-reader audit remain open environment-limited items — run them
in your target environment before certifying for regulated accessibility
contexts.

## How big is it?

`nyxui.min.css` is ≈ 17 KB gzipped (gate budget: ≤ 60 KB). The JavaScript
runtime is modular — you can import only the controllers you use.

## Is it production-ready?

Nyxvirali UI Framework is newly released (v1.x) and **not yet used in production** — it was
built as a personal portfolio project to demonstrate Sass architecture,
token-driven theming, accessible component design and cross-browser QA
engineering. Treat it as an early release.

## Can I add my own theme?

Yes — copy `src/scss/nyxui.custom.template.scss`, remap the semantic roles
and compile it alongside the framework. Keep accent/on-accent pairs
contrast-safe.

## Why `!important` on utilities?

Utilities are meant to win against component defaults regardless of source
order — the same strategy Tailwind uses for its utilities. Components
themselves never fight back; if you need to override a utility, use another
utility or a token override.

## Where do I report issues?

Open an issue in the repository with a reduced test case, the theme(s) and
viewport where it appeared, and whether the JavaScript runtime was active.
