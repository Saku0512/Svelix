# Svelix v1.0 Roadmap Design

## Status

Approved by the maintainer on 2026-12-27.

## Intent

Svelix v1.0.0 is the first complete and stable expression of the project. It must let a Svelte developer build a broad range of application interfaces while preserving the principles already stated in the README and contributor guidance.

The completed product has three connected parts.

1. A native-first component library that ranges from focused primitives to advanced compound components.
2. A compiler that turns ordinary Svelte usage of Svelix into native HTML with the minimum required CSS and client JavaScript.
3. A GitHub Pages documentation site that explains, demonstrates, and verifies every public component and tool.

Version 1.0 means that these parts form a coherent product with stable public contracts. It does not mean that every possible UI pattern is included or that development stops after the release.

## Product principles

Every roadmap item must be evaluated against the existing Svelix principles.

- **Small by default** means that consumers pay only for the components, variants, styles, and behaviors they use.
- **Simple** means that public APIs use familiar Svelte, HTML, CSS, and TypeScript.
- **Composable** means that advanced components are assembled from independently useful parts instead of one large configuration object.
- **Native first** means that semantic HTML and platform behavior provide the foundation whenever they can satisfy the contract.
- **Compile first** means that deterministic work moves to the build when doing so produces simpler or smaller runtime output.
- **Explicit behavior** means that state ownership, validation, asynchronous work, and theme selection remain visible to the application.
- **Minimal dependencies** means that core runtime code has no dependency when the platform or a focused local implementation is sufficient.
- **Accessible by design** means that semantics, keyboard behavior, focus, and assistive-technology-relevant state are part of each component contract.
- **Svelte compatibility** means that the core works with the supported standard Svelte toolchain and does not patch undocumented Svelte internals.
- **Evidence over claims** means that package output, browser behavior, SSR, hydration, accessibility semantics, and bundle effects are tested and reported.

## Goals

- Cover the major UI capabilities needed for forms, overlays, disclosure, navigation, selection, feedback, dates, data collections, and command interfaces.
- Keep advanced components decomposable into smaller public parts.
- Make the compiler a concrete and valuable part of the v1 product.
- Preserve an ordinary Svelte component path when the compiler is not installed.
- Publish a searchable, runnable reference for every public component, subcomponent, compiler option, CSS token, and supported composition.
- Establish stable SemVer contracts for component APIs, package exports, CSS tokens, compiler transforms, and documented behavior.
- Provide reproducible evidence for supported browsers, Svelte versions, accessibility behavior, SSR, hydration, and output size.

## Non-goals

- Svelix will not become an application framework, router, data-fetching library, form submission system, or general state manager.
- Svelix will not ship application-wide resets, typography, page layouts, fonts, or brand themes.
- Svelix will not add wrappers such as Card, Stack, Grid, Text, or Heading when semantic HTML and ordinary CSS already provide the intended value.
- Svelix will not require Tailwind CSS or another CSS framework.
- Svelix will not introduce a required custom template language for v1.
- Svelix will not claim universal browser support, full WCAG conformance, or zero JavaScript without measured evidence.
- Svelix will not hide network requests, persistence, validation policy, or application business rules inside UI components.

## Anti-goals

The roadmap has failed even if it reaches version 1.0 when any of the following are true.

- Advanced components can only be used through large configuration objects.
- Simple components pull in unrelated behavior or styling.
- The compiler changes runtime semantics when it cannot prove a safe transform.
- A component replaces reliable browser behavior with a larger custom implementation without a documented benefit.
- The documentation site contains examples that do not compile against the published package.
- Public accessibility or performance claims cannot be reproduced.
- The v1 API is declared stable while significant component, compiler, or token contracts remain undefined.

## Approaches considered

### Optimizer-only compiler

This approach would limit the compiler to removing unused CSS, variants, and imports. It aligns with small output and is relatively low risk. Its value overlaps heavily with existing Svelte and bundler tree-shaking, so it would not fulfill the compiler-first product statement by itself.

### Svelix-specific template language

This approach would introduce custom UI syntax and compile it into Svelte or HTML. It could support aggressive transformation, but it would increase conceptual overhead and weaken compatibility with ordinary Svelte tooling. It also works against the current preference for familiar Svelte and HTML.

### Standard-Svelte lowering compiler

This approach accepts ordinary `.svelte` source. It recognizes imports from Svelix, validates known composition rules, lowers safe cases to native HTML, removes unused Svelix behavior and CSS, and preserves normal component behavior when a transform is not safe.

This is the selected approach. It best combines native output, explicit source, standard tooling, and measurable build-time optimization.

## Package and compiler model

The core library remains `@saku0512/svlix`. The compiler should be distributed as a separate development package so compiler dependencies do not increase the core installation or browser graph. The working package name is `@saku0512/svlix-compiler`. Final naming may change before its first public release without changing the architecture.

The compiler integrates through documented Svelte and Vite extension points. It must not patch Svelte or depend silently on undocumented internal AST shapes. If documented APIs cannot support a proposed transform safely, that transform is narrowed or deferred.

Core and compiler versions move together before v1. The compiler declares a compatible peer range for the core package. Version 1.0 establishes the compatibility policy for later releases.

Using the compiler is optional for application correctness and is the recommended path for Svelix's smallest output. This preserves standard Svelte compatibility while making compile-first behavior a first-class product capability.

## Compiler responsibilities

### Import and composition analysis

The compiler resolves direct Svelix imports and statically recognizable compound-component relationships. It records which components, parts, variants, and behaviors are used. Aliases and re-exports are supported only when they can be resolved deterministically.

### Safe native lowering

Static primitives such as Button, Label, and Separator can lower to their native elements when the compiler can preserve forwarded attributes, events, snippets, bindings, scoping, SSR output, and hydration behavior.

Compound components lower into the semantic native structure and the smallest required behavior modules. A DataTable that uses sorting without selection or column resizing must not include those unused behaviors. A DatePicker includes only the field, calendar, overlay, locale, and range behavior selected by its composition.

### CSS and behavior pruning

The compiler removes unused component styles, visual variants, and behavior modules. Public CSS tokens referenced by emitted styles remain available for consumer overrides. Pruning must not change cascade order or make theme overrides unreliable.

### Build-time diagnostics

The compiler reports composition errors and statically provable accessibility problems with file locations and actionable messages. Examples include a Radio outside a supported ownership context or a statically unnamed Dialog. Diagnostics distinguish errors from guidance. Dynamic cases that cannot be proven remain the consumer's responsibility.

### Safe fallback

When analysis is incomplete or a transform cannot preserve behavior, the compiler leaves the ordinary Svelte component path in place. It must never emit an approximate implementation. A build report states which components were lowered, partially optimized, or left unchanged and why.

### Evidence report

The compiler can emit a machine-readable and human-readable report containing used Svelix exports, applied transforms, retained behavior modules, retained CSS, diagnostics, and measured output deltas where the build tool exposes them reliably.

## Compiler quality contract

- Transforms are deterministic and covered by input-to-output fixtures.
- Transformed and untransformed versions pass the same behavioral contract tests.
- SSR HTML, hydration identity, form behavior, focus behavior, and events remain equivalent.
- Static lowering never adds more client JavaScript than the ordinary component path for the same behavior.
- Unsafe or unsupported source falls back without changing application semantics.
- Compiler errors include stable identifiers so documentation and migration guides can reference them.
- Compiler release checks include supported Svelte versions and detect incompatible compiler API changes.
- Numeric build-time and output-size budgets are established from the v0.4 prototype, published on the site, and enforced before v0.9 API freeze.

### Required compiler coverage

The v0.4 proof must fully lower Button, Label, and Separator for their documented public APIs. It must also lower Disclosure as the representative stateful native primitive. Input participates in analysis and reporting even where binding complexity requires fallback. These cases cover attribute and event forwarding, snippets, scoped styling, static semantics, and native state.

By v1, every public export is recognized by the compiler and appears in the build report. Foundation and native-wrapper components must lower for every documented supported composition. Compound and advanced components must lower their semantic structure and slice every documented optional feature module. Each component reference identifies the cases that remain on the ordinary component path and explains why.

Compiler coverage is enforced through a manifest. An export cannot reach v0.9 freeze without analysis coverage, at least one transformed consumer fixture, equivalence evidence, and documented fallback behavior. A component whose behavior is entirely dynamic may retain runtime code, but it may not be silently ignored by the compiler.

## Component architecture

Advanced features use compound components with explicit state ownership. Parts that have standalone value are public exports. Context is local to a compound component and is used only where direct composition requires shared state. Global state is never mandatory.

Controlled and uncontrolled modes are offered only where both can have clear native or Svelte semantics. Asynchronous loading, persistence, server communication, and validation policy remain application-owned.

The catalog defines product capability rather than detailed public APIs. Before implementation begins for each component family, a separately approved contract design must define its part and export names, props, bindings, events, snippets, state ownership, native and form behavior, keyboard and focus behavior, accessibility responsibilities, CSS tokens, compiler handling, and supported compositions. Those family designs may narrow a proposed component when the platform or a smaller composition provides the same capability. They may not remove a capability from the v1 catalog without maintainer review.

The v1 capability catalog is organized by user need.

### Foundation and forms

- Existing Button, Input, Checkbox, Radio, RadioGroup, Label, and Separator
- Select and Textarea
- Field and Fieldset composition for labels, descriptions, errors, and control association
- Switch built on checkbox semantics
- Slider built on native range input where that contract is sufficient
- NumberField with explicit parsing, stepping, and ownership

### Disclosure and overlays

- Dialog built on `<dialog>`
- Popover built on the native popover API
- Disclosure built on `<details>` and `<summary>`
- Tooltip composed from trigger and positioned content with documented timing and input behavior

### Navigation and selection

- Tabs
- Menu and Menubar
- Listbox
- Combobox
- Pagination

### Feedback and status

- Alert
- Toast region and Toast items with application-owned queue state
- Progress and Meter using native elements where their semantics fit

### Date and time

- Calendar and CalendarGrid
- DateField and TimeField
- DatePicker
- DateRangePicker

Version 1 supports Gregorian calendar dates and locale-aware presentation through the platform `Intl` APIs. Public date state uses ISO 8601 calendar-date strings so SSR, form submission, and serialization remain explicit and do not depend on host time zones. TimeField represents a local wall-clock time without an implicit time zone. Date ranges are inclusive and ordered.

The v1 components do not perform natural-language date parsing, time-zone conversion, scheduling, or non-Gregorian calendar arithmetic. Unsupported calendars and time-zone-aware scheduling remain application concerns. The site documents supported BCP 47 locale behavior and reports platform differences rather than shipping locale data in the core runtime.

### Data and command interfaces

- Table primitives
- DataTable with opt-in sorting, filtering, selection, pagination, and column resizing
- TreeView
- CommandPalette composed from Dialog, Input, and selection primitives
- VirtualList as an opt-in performance primitive where measured collection size warrants it

Each advanced component must document which smaller parts it composes, which state the application owns, which behavior remains after compilation, and which features are excluded from its base import.

## Documentation site

The official site is published through GitHub Pages under the repository project path. It is a statically generated Svelte site with correct base-path handling. Site tooling stays outside the runtime package graph.

The first site release happens before the component catalog is complete so every later component is documented through the same system.

### Information architecture

- Home with the product statement, principles, a short native-output example, and current release status
- Getting Started with installation, stylesheet setup, compiler setup, first component, SSR notes, and troubleshooting
- Components grouped by the capability catalog
- Compiler guide covering installation, configuration, transformations, fallback, diagnostics, and reports
- Theming with all public tokens, scope behavior, component overrides, dark mode, forced colors, and motion
- Accessibility with library guarantees, consumer responsibilities, keyboard tables, and manual-test evidence
- Recipes showing supported compositions rather than additional opaque components
- Compatibility with exact Svelte, browser, Node.js, SSR, and compiler ranges
- Releases and migrations with versioned changes and breaking-change guidance
- Playground pages that render real package components and show the source used

### Reference contract

Every public component and compound part has its own page. Each page includes purpose, native foundation, imports, anatomy, props and bindings, events, snippets, controlled and uncontrolled behavior, form behavior, keyboard interaction, accessibility responsibilities, theming hooks, examples, compiler output notes, SSR behavior, and known limits.

Every compiler option, diagnostic, package export, and public CSS token also has a reference entry.

CI compares public exports and tokens with the documentation manifest. A public item without a reference page fails the documentation build. Examples compile against the workspace package and selected examples run as browser tests, preventing stale copy-and-paste snippets.

### Versioning

The site defaults to the latest stable release. Release documentation is preserved for supported stable versions. Pre-release documentation is visibly marked and does not replace the stable default until publication succeeds.

Every stable minor release receives an immutable documentation route. The latest stable minor is the maintained documentation default. Older stable documentation remains available for reference, while fixes and compatibility qualification target the latest stable minor unless a separate maintenance release is explicitly opened.

## v1 compatibility target

The core package supports Svelte `>=5.59.0 <6` for v1. The compiler qualifies the same Svelte range and Vite 8.x through public integration points. Node.js 24 LTS is the supported compiler, documentation, development, and release environment. The core browser runtime does not claim a Node.js requirement.

Release qualification covers the current and previous stable desktop releases of Chromium-based browsers, Firefox, and Safari at the v0.9 freeze date. Mobile qualification covers the current and previous iOS Safari releases and the current stable Chrome release on Android. Automated WebKit coverage supports development but does not substitute for the stated Safari checks.

Svelix does not bundle browser polyfills. When a native foundation is unavailable in a supported target, the component family design must choose one of three explicit outcomes. It may provide a focused fallback, document a consumer-supplied polyfill contract, or mark that component unsupported in that browser. The compatibility site records the outcome per component.

The core and compiler use lockstep major and minor versions. Compiler patch releases may work with any core patch in the same major and minor line. Other combinations are unsupported unless the compatibility table explicitly lists them.

## Release roadmap

### v0.3.0 — Native interaction foundation

Complete the already approved release scope in issues 22 through 28.

- Dialog, Popover, Disclosure, Select, and Textarea
- Required Button typing for native invokers
- Browser, SSR, hydration, accessibility, bundle, package, and documentation checks
- No compiler requirement yet

This release completes the native platform foundation needed by later compound components.

### v0.4.0 — Compiler and documentation foundations

- Publish the first GitHub Pages site with Getting Started, existing component references, theming, accessibility, and compatibility content
- Add documentation coverage checks for every public export and CSS token
- Introduce the compiler package as an experimental opt-in integration
- Lower a representative set of static primitives
- Add safe fallback, diagnostics, input-to-output fixtures, equivalence tests, and a build report
- Measure compile time, JavaScript, and CSS output and set the numeric budgets that later releases must preserve

This milestone proves the compiler architecture before advanced component APIs depend on it.

### v0.5.0 — Navigation and selection

- Tabs, Tooltip, Menu, Menubar, Listbox, Combobox, and Pagination
- Compound-component conventions shared across interactive families
- Compiler analysis for compound composition and behavior slicing
- Complete site references, keyboard tables, recipes, and runnable examples for this release

### v0.6.0 — Forms, feedback, and status

- Field, Fieldset, Switch, Slider, and NumberField
- Alert, Toast, Progress, and Meter
- Explicit validation and asynchronous ownership examples
- Compiler pruning for unused visual variants and optional behaviors
- Expanded forced-colors, reduced-motion, form-reset, and assistive-semantics coverage

### v0.7.0 — Date and time

- Calendar, CalendarGrid, DateField, TimeField, DatePicker, and DateRangePicker
- A documented locale, calendar, parsing, and time-zone support boundary
- Keyboard, touch, SSR, hydration, and form-integration evidence
- Composition-aware compiler lowering for field, overlay, and calendar parts

### v0.8.0 — Data and command interfaces

- Table primitives and DataTable
- TreeView
- CommandPalette
- Opt-in VirtualList
- Feature-level imports and compiler behavior slicing for sorting, filtering, selection, pagination, resizing, virtualization, and command filtering
- Measured large-collection examples and documented performance limits

### v0.9.0 — API freeze and release qualification

- Freeze component, token, package-export, compiler-config, diagnostic, and transform contracts proposed for v1
- Complete compiler coverage for all supported v1 components, with documented fallback cases
- Run compatibility suites across the supported Svelte range and qualified Chromium, Firefox, and WebKit versions
- Complete the manual screen-reader and platform accessibility qualification matrix
- Finish every public reference page, recipe, migration guide, and versioned documentation route
- Enforce performance and output budgets established during v0.4
- Publish release candidates and accept only compatibility fixes after the freeze

### v1.0.0 — Complete stable product

- Release the qualified core, compiler, and documentation site from the same verified revision
- Publish the stable API and compatibility policies
- Verify npm packages, Git tags, GitHub Release artifacts, site deployment, version links, and compiler reports
- Begin SemVer compatibility guarantees for public component APIs, tokens, exports, and compiler contracts

No new component family is introduced during the v1.0 release step. Any failed qualification returns to v0.9 fixes and another release candidate.

## Cross-cutting acceptance gates

Every component release must include implementation, types, direct tests, SSR and hydration coverage where applicable, package-consumer coverage, documentation, and compiler behavior or an explicit compiler deferral.

Every release must pass the locked install, Svelte and TypeScript checks, package build, full tests, clean reproducible package build, dependency audit, documentation build, link checks, example compilation, and whitespace checks.

Interactive components require keyboard and focus tests, Accessibility Tree assertions, forced-colors review, reduced-motion behavior when motion exists, and a documented manual-test boundary.

Advanced components require feature-isolation bundle scenarios showing that unused behaviors are absent. Compiler-enabled and compiler-disabled consumer fixtures must both pass.

Release notes state measured support and remaining limits. Claims do not expand merely because a component is based on a native element.

### Manual accessibility qualification

The v0.9 qualification matrix includes NVDA with Chrome and Firefox on Windows, VoiceOver with Safari on macOS, VoiceOver with Safari on iOS, and TalkBack with Chrome on Android. JAWS is documented as unqualified unless access is available during the release cycle.

Representative flows include form entry and validation, Dialog and Popover opening and dismissal, Disclosure and Tabs navigation, Menu and Combobox selection, Toast announcement, DatePicker entry and calendar navigation, DataTable navigation and selection, TreeView expansion, and CommandPalette search and activation.

A v1 blocker is any issue that prevents completion, traps focus, loses required state or naming, makes a supported interaction unreachable, or produces materially misleading announcements in a qualified combination. Lesser platform differences are documented with their impact and workaround. Manual evidence records the tested operating system, browser, assistive technology, component revision, flow, and result.

## Migration and compatibility policy

During v0.x, breaking changes are allowed when they move the project toward the approved v1 contract. Every such change includes a migration note. Deprecation warnings are preferred when a safe transition is practical.

The v0.9 release freezes the proposed v1 public contracts. Version 1.0 then follows SemVer for components, props, bindings, events, snippets, package exports, CSS tokens, compiler configuration, diagnostic identifiers, and documented transform behavior.

The source component path remains the semantic reference. A compiler optimization may change generated structure only within the documented equivalence contract and cannot remove observable behavior promised by the component API.

After v1, core and compiler releases remain lockstep by major and minor version. Public documentation remains available for every stable minor. Compatibility fixes target the latest stable minor by default. Supporting an older minor requires an explicit maintenance release and does not silently broaden the normal support promise.

## Work left to implementation planning

Implementation planning may choose exact internal modules, test fixture organization, documentation framework configuration, CI job boundaries, and the order of issues within each approved milestone. It may also split a milestone into multiple release-work branches and pull requests.

Planning must not change the capability catalog, compiler safety model, release sequence, public documentation contract, or v1 completion criteria without maintainer review.
