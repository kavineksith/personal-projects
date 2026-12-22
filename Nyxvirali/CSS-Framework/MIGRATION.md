# Migration Guide

## Within v1.x

Nyxvirali CSS Framework v1.x is the current line. The public API — the `xvrl-` class prefix, the
`--xvrl-*` custom properties, the `data-nyxvirali-*` attributes, the `@layer nyxvirali.*`
cascade layers, the `Nyxvirali` JS global and the `nyxvirali:` event namespace — is stable
and follows [Semantic Versioning](https://semver.org/).

### Upgrading patch and minor releases

Patch and minor releases are drop-in replacements:

1. Update the dependency in your `package.json` or replace the bundled CSS/JS.
2. Rebuild any Sass that `@use`s the framework.
3. Run your existing tests and visual checks.

### Adding new components

New components and utilities may be added in minor releases; they are additive and do not
change existing class names, custom properties or data attributes.

## Re-configuring the prefix

If the default `xvrl-` prefix conflicts with your application, set a custom prefix before
`@use`:

```scss
@use "./scss/nyxvirali.scss" with (
  $xvrl-prefix: "nx-"
);
```

See [CUSTOMIZATION.md](CUSTOMIZATION.md) for the full details, including how the
`--xvrl-*` custom-property aliases and `data-nyxvirali-*` attributes follow the prefix.

## Current deprecations

None. The v1 line has no deprecated classes, attributes or APIs. See
