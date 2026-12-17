# Changelog

All notable changes to Svelix are documented in this file. This project follows [Semantic Versioning 2.0.0](https://semver.org/).

## [0.2.0] - Unreleased

### Changed

- Prepare the first npm publication under `@saku0512/svlix`; update installation examples, package-consumer checks, and release automation for the scoped name.
- Preserve the Svelix project name and the existing `--svelix-*` CSS token API.

## [0.1.0] - Tagged, not published to npm

### Added

- `Button`, `Input`, `Checkbox`, `RadioGroup`, `Radio`, `Label`, and `Separator` Svelte 5 components with typed native-attribute forwarding.
- Shared light and dark theme tokens through the proposed `svelix/styles.css` entry point, with scoped component styles and consumer overrides.
- Native form participation, controlled and uncontrolled state modes, form-reset synchronization, SSR-safe radio names, and SSR/hydration support.
- Browser behavior, accessibility-tree, theme, SSR/hydration, production tree-shaking, package-consumer, and reproducible-build checks.
- Repository documentation for installation, component APIs, theming, accessibility scope, compatibility, contribution, and release preparation.

### Fixed

- Preserve Input placeholder styling through Svelte scoped-CSS compilation.
- Reject stale distribution artifacts when source, package metadata, the dependency lockfile, TypeScript configuration, or built output changes.

### Compatibility

- Svelte 5.59.0 is the verified minimum peer version.
- Node.js 24 LTS is the development and release-check environment.
- Automated browser verification covers Google Chrome on Linux; Firefox, Safari/WebKit, and real assistive technologies remain manual release checks.

The `v0.1.0` Git tag records the original unscoped release candidate. No `svelix@0.1.0` package or GitHub Release was published. See the [v0.2.0 release notes](https://github.com/Saku0512/Svelix/blob/main/docs/releases/v0.2.0.md) for the scoped package plan.
