# Migration Guide

## Within v1.x

Nyxvirali UI Framework v1.x is the current line. The public API — the `xvrlui-` class prefix, the
`--xvrlui-*` custom properties, the `data-xvrlui-*` attributes, the `NyxUI` and
`NyxThemeManager` JS classes and the `$.fn.nyxUI` jQuery adapter — is stable and follows
[Semantic Versioning](https://semver.org/).

### Upgrading patch and minor releases

Patch and minor releases are drop-in replacements:

1. Update the dependency in your `package.json` or replace the bundled CSS/JS.
2. Rebuild any Sass that `@use`s the framework.
3. Run your existing tests and visual checks.

### Adding new components

New components and utilities may be added in minor releases; they are additive and do not
change existing class names, custom properties or data attributes.

## Re-configuring the prefix

If the default `xvrlui-` prefix conflicts with your application, set a custom prefix in your
Sass config. See [CUSTOMIZATION.md](CUSTOMIZATION.md) for the full details.

## Current deprecations

None. The v1 line has no deprecated classes, attributes or APIs. See
