---
title: Documentation
description: Use Nyxvirali Design Framework from the locally downloaded personal-projects repository.
---

# Nyxvirali Design Framework

The project is included in the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip). Download and extract the archive, then open `Nyxvirali/Design-Framework/`.

The compiled files are included locally and ready to use. The normal use path does not require a package manager or remote asset host.

## Quick start

```html
<link rel="stylesheet" href="./dist/nyxvirali-design.min.css">
<script type="module" src="./js/nyxvirali-design.js"></script>
```

For Sass customization, use the local source entry `./scss/nyxvirali-design` with a Sass compiler already available on your system. For JavaScript customization, edit the project's local source files and compare them with the included distribution output.

## Documentation index

| Document | What it covers |
| --- | --- |
| [Getting started](GETTING-STARTED.md) | Installation paths, build pipeline, project structure |
| [Theming](THEMING.md) | Design tokens, color themes, dark mode |
| [Layout](LAYOUT.md) | Containers, grid, cluster, stack, flow |
| [Utilities](UTILITIES.md) | Complete class reference — spacing, type, color, flex |
| [Components](COMPONENTS.md) | Every component with live examples and markup |
| [Forms](FORMS.md) | Form controls, floating labels, input groups, dropzone |
| [JavaScript](JAVASCRIPT.md) | The Nyxvirali runtime, data attributes and API |
| [Accessibility](ACCESSIBILITY.md) | Contrast, keyboard support, strict CSP |
| [Design principles](DESIGN-PRINCIPLES.md) | The rules this design system is built on |
| [Migration](MIGRATION.md) | Coming from Bootstrap, the v3 → 1.x line |
| [FAQ](FAQ.md) | Frequently asked questions |

The compiled documentation website in `docs-site/site/` mirrors these
Markdown files — open `docs-site/site/index.html` in any browser, or rebuild
it with `node docs-site/build.mjs`.

