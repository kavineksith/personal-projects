# Migration Guide

## Within v1.x

Jexnevexa Particles v1.x is the first release of this line under the new identity. The public API is
stable and follows [Semantic Versioning](https://semver.org/).

### Public API surface

The default export is the `JexParticles` class. Static methods (`create`, `scan`,
`registerShape`, `registerPreset`), instance methods (`update`, `pause`, `resume`, `destroy`)
and the full options object are all considered public and stable across v1.x.

### Options

All documented options and their defaults are stable. New options may be added in minor
releases; they will be additive and will not change existing defaults.

## Upgrading patch and minor releases

Patch and minor releases are drop-in replacements:

1. Update the dependency in your `package.json` or replace the bundled file.
2. Run your existing tests.

## Current deprecations

for the deprecation policy.
