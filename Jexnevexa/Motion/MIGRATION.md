# Migration Guide

## Within v2.x

Jexnevexa Motion v2.x is the current line. The public API is stable and follows
[Semantic Versioning](https://semver.org/).

### Public API surface

- The engine default export `JexMotion` with `create`, `init`, `Scene`, `PRESETS`,
  `registerPreset` and `version`.
- The editor default export `JexMotionEditor` (from `./editor`) with `create`, `attachPresets`
  and `version`.
- The data attributes `data-jex-motion`, `data-jex-motion-count` and `data-jex-motion-options`.
- The dev gate `?jex-motion-dev` / `window.__JEXMOTION_DEV__`.

All documented options and their defaults are stable across v2.x. New options may be added in
minor releases; they will be additive and will not change existing defaults.

## Upgrading patch and minor releases

Patch and minor releases are drop-in replacements:

1. Update the dependency in your `package.json` or replace the bundled files.
2. Run your existing tests.

## Current deprecations

None. The v2 line has no deprecated options or methods. See
