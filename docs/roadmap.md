# Svelix roadmap

Svelix v1.0.0 will bring together a native-first component library, an optional compiler, and a complete documentation site. The roadmap below describes the planned capabilities and release qualification work. The current published release is v0.2.0; v0.3.0 is the next milestone.

The component catalog describes capabilities, not final APIs. Each component family will have its own approved contract design before implementation begins, covering its public parts and exports, props and state ownership, native and form behavior, keyboard and accessibility behavior, styling, compiler handling, and supported compositions.

## Release sequence

### v0.3.0 — Native interaction foundation

- Dialog, Popover, Disclosure, Select, and Textarea
- Required Button typing for native invokers
- Browser, SSR, hydration, accessibility, bundle, package, and documentation checks
- No compiler requirement yet

This release completes the native platform foundation needed by later compound components.

### v0.4.0 — Compiler and documentation foundations

- First GitHub Pages site, with Getting Started, existing component references, theming, accessibility, and compatibility content
- Documentation coverage checks for every public export and CSS token
- Experimental, opt-in development-only `@saku0512/svlix-compiler` package with lowering for representative static primitives and stateful Disclosure, plus analysis and reporting for Input
- Safe fallback, diagnostics, input-to-output fixtures, equivalence tests, and a build report
- Compile time, JavaScript, and CSS measurements to establish budgets for later releases

### v0.5.0 — Navigation and selection

- Tabs, Tooltip, Menu, Menubar, Listbox, Combobox, and Pagination
- Shared compound-component conventions for interactive families
- Compiler analysis for compound composition and behavior slicing
- Site references, keyboard tables, recipes, and runnable examples for this release

### v0.6.0 — Forms, feedback, and status

- Field, Fieldset, Switch, Slider, and NumberField
- Alert, Toast, Progress, and Meter
- Examples for explicit validation and asynchronous ownership
- Compiler pruning for unused visual variants and optional behaviors
- Expanded forced-colors, reduced-motion, form-reset, and assistive-semantics coverage

### v0.7.0 — Date and time

- Calendar, CalendarGrid, DateField, TimeField, DatePicker, and DateRangePicker
- Documented locale, calendar, parsing, and time-zone support boundaries
- Keyboard, touch, SSR, hydration, and form-integration evidence
- Composition-aware compiler lowering for field, overlay, and calendar parts

### v0.8.0 — Data and command interfaces

- Table primitives and DataTable, TreeView, CommandPalette, and opt-in VirtualList
- Feature-level imports and compiler behavior slicing for sorting, filtering, selection, pagination, resizing, virtualization, and command filtering
- Measured large-collection examples and documented performance limits

### v0.9.0 — API freeze and release qualification

- Freeze the proposed v1 component, token, package-export, compiler-configuration, diagnostic, and transform contracts
- Analyze and report on every public export; meet documented lowering requirements for every supported native and compound composition, with documented fallback cases
- Compatibility suites across the supported Svelte range and automated Chromium, Firefox, and WebKit coverage; platform qualification also covers desktop Safari, iOS Safari, and Chrome on Android
- Manual screen-reader and platform accessibility qualification
- Every public reference page, recipe, migration guide, and versioned documentation route
- Enforce the performance and output budgets established in v0.4.0
- Release candidates; after the freeze, accept compatibility fixes only

### v1.0.0 — Complete stable product

- Release the qualified core, compiler, and documentation site from the same verified revision
- Publish stable API and compatibility policies
- Verify npm packages, Git tags, GitHub Release artifacts, site deployment, version links, and compiler reports
- Begin SemVer compatibility guarantees for public component APIs, tokens, exports, and compiler contracts

No new component family is introduced during the v1.0.0 release step. Any failed qualification returns to v0.9.0 fixes and another release candidate.

## v1 capability catalog

The release sequence builds toward these user-facing capabilities:

- **Foundation and forms:** Button, Input, Checkbox, Radio, RadioGroup, Label, Separator, Select, Textarea, Field, Fieldset, Switch, Slider, and NumberField.
- **Disclosure and overlays:** Dialog, Popover, Disclosure, and Tooltip.
- **Navigation and selection:** Tabs, Menu, Menubar, Listbox, Combobox, and Pagination.
- **Feedback and status:** Alert, Toast, Progress, and Meter.
- **Date and time:** Calendar, CalendarGrid, DateField, TimeField, DatePicker, and DateRangePicker. Dates use ISO 8601 calendar-date strings, Gregorian calendar support, and locale-aware presentation through platform `Intl` APIs. Time values are local wall-clock times without an implicit time zone. Natural-language date parsing, time-zone conversion, scheduling, and non-Gregorian calendar arithmetic remain application concerns.
- **Data and command interfaces:** Table primitives, DataTable with opt-in sorting, filtering, selection, pagination, and column resizing, TreeView, CommandPalette, and opt-in VirtualList.

Advanced components compose smaller parts and keep application-owned state, asynchronous work, persistence, and business rules explicit. The compiler remains optional: core Svelix works with the standard Svelte toolchain. It uses documented Svelte and Vite extension points and preserves source semantics whenever an equivalent transform cannot be proven.

## Release qualification

Every component release includes implementation, types, direct tests, applicable SSR and hydration coverage, package-consumer coverage, documentation, and compiler behavior or an explicit compiler deferral. Interactive components include keyboard and focus tests, accessibility semantics checks, forced-colors review, and reduced-motion behavior where motion exists. Advanced components show that unused optional behaviors are absent from feature-isolation bundle scenarios. Compiler-enabled and compiler-disabled consumer fixtures both pass.

Every release qualifies its locked install, Svelte and TypeScript checks, package build, full tests, reproducible package build, dependency audit, documentation build, link checks, example compilation, and whitespace checks. Release notes report measured support and remaining limits.

The v1 compatibility target is Svelte `>=5.59.0 <6`, Vite 8.x for compiler integration, and Node.js 24 LTS for compiler, documentation, development, and release tooling. Browser and assistive-technology support is reported from qualification evidence; native foundations do not by themselves expand support claims.
