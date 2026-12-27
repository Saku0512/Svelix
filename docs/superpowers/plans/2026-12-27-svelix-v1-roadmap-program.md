# Svelix v1 Roadmap Program Execution Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the approved Svelix v1 design into a public roadmap and a sequence of independently designed, planned, implemented, verified, and released milestones from v0.3.0 through v1.0.0.

**Architecture:** Treat each release and each major subsystem as its own project. The program plan defines dependencies, issue boundaries, approval gates, and release evidence. Detailed component and compiler interfaces are specified in release-level design documents before their implementation plans are written.

**Tech Stack:** Svelte 5.59+, TypeScript 6, Vite 8, Node.js 24, npm workspaces when the compiler and documentation site are introduced, Chromium/Firefox/WebKit browser automation, GitHub Actions, GitHub Pages, npm trusted publishing

**Spec:** `docs/superpowers/specs/2026-12-27-svelix-v1-roadmap-design.md`

## Global Constraints

- Keep core `@saku0512/svlix` usable through the standard Svelte toolchain without installing the compiler.
- Distribute the compiler as a development-only package with the working name `@saku0512/svlix-compiler`.
- Support Svelte `>=5.59.0 <6`, Vite 8.x for compiler integration, and Node.js 24 LTS for development and release tooling.
- Add no required runtime dependency when the platform or a focused local implementation is sufficient.
- Use ordinary Svelte, HTML, CSS, and TypeScript. Do not add required custom template syntax for v1.
- Preserve native semantics and application-owned state, validation, asynchronous work, persistence, and business rules.
- Keep component APIs focused, typed, composable, and independently tree-shakeable.
- Use only documented Svelte and Vite extension points. Do not patch Svelte or silently depend on undocumented compiler internals.
- Leave source semantics unchanged when a compiler transform cannot prove an equivalent result.
- Document and test every public component, part, export, CSS token, compiler option, and diagnostic.
- Keep repository artifacts, source comments, commits, issue text, and pull-request text in English.
- Follow release branches named `release_v<version>` and work branches named `v<version>/<type>_<description>`.
- Do not tag, publish to npm, create a GitHub Release, or deploy a stable documentation version without maintainer authorization.

## Review Focus

- Dynamic Svelte attributes, snippets, aliases, and re-exports that the compiler cannot resolve must use the ordinary component path with identical behavior. The v0.4 compiler equivalence plan owns this test.
- A supported browser that lacks a native foundation such as popover must follow the documented fallback, consumer-polyfill, or unsupported outcome. Each component-family plan owns its compatibility fixture.
- Controlled and uncontrolled form state must preserve form submission, reset, SSR, and hydration behavior. The v0.3 integration plan and later form-family plans own these tests.
- A public export or CSS token without a reference entry must fail the documentation build. The v0.4 documentation plan owns this test.
- Optional DataTable, DatePicker, and CommandPalette features must disappear from production output when unused. The v0.7 and v0.8 compiler bundle plans own these tests.

---

## Plan Set and Dependencies

The approved vision spans independent subsystems. Do not expand this file into a single code-level plan. Create and approve the following focused plans when their prerequisite design is complete.

| Order | Plan file | Produces | Depends on |
| --- | --- | --- | --- |
| 1 | `docs/superpowers/plans/2026-12-27-svelix-v03-native-foundation.md` | v0.3 component and release implementation | Existing issues #22–#28 plus approved component contracts |
| 2 | `docs/superpowers/plans/2026-12-27-svelix-v04-docs-site.md` | GitHub Pages site and reference coverage gate | v0.3 release contract and approved site design |
| 3 | `docs/superpowers/plans/2026-12-27-svelix-v04-compiler-foundation.md` | Compiler package, lowering proof, fallback, diagnostics, reports | v0.3 public APIs and approved compiler design |
| 4 | `docs/superpowers/plans/2026-12-27-svelix-v05-navigation-selection.md` | Navigation and selection component families | v0.4 site and compiler foundations |
| 5 | `docs/superpowers/plans/2026-12-27-svelix-v06-forms-feedback.md` | Advanced forms, feedback, and status families | v0.5 compound-component conventions |
| 6 | `docs/superpowers/plans/2026-12-27-svelix-v07-date-time.md` | Date and time families | v0.6 field and overlay contracts |
| 7 | `docs/superpowers/plans/2026-12-27-svelix-v08-data-command.md` | DataTable, TreeView, CommandPalette, VirtualList | v0.7 selection, overlay, and date composition patterns |
| 8 | `docs/superpowers/plans/2026-12-27-svelix-v09-qualification.md` | Frozen v1 API and release-candidate evidence | All v1 component families and compiler coverage |
| 9 | `docs/superpowers/plans/2026-12-27-svelix-v1-release.md` | Stable packages, site, tag, and GitHub Release | Approved v0.9 release candidate and maintainer release authorization |

Each focused plan must use the exact plan header and task format from `superpowers:writing-plans`. Each component-family plan must name exact public interfaces, source files, tests, commands, expected failures, expected passes, and atomic commits.

### Task 1: Publish the repository roadmap

**Files:**
- Create: `docs/roadmap.md`
- Modify: `docs/README.md`
- Modify: `README.md`
- Test: documentation links through the existing repository link-check mechanism when v0.4 introduces it

**Interfaces:**
- Consumes: the approved milestones and completion criteria from `docs/superpowers/specs/2026-12-27-svelix-v1-roadmap-design.md`
- Produces: a user-facing roadmap linked from the project README and documentation index

- [ ] **Step 1: Write `docs/roadmap.md` from the approved design**

Include the v0.3 through v1 sequence, capability-level scope, compiler and site tracks, current status, and the rule that detailed APIs are approved per family. Keep internal process instructions and agent workflow out of the public roadmap.

- [ ] **Step 2: Link the roadmap from the documentation index**

Add a `Roadmap` entry to `docs/README.md` with a one-line description of the v1 component, compiler, documentation, and qualification milestones.

- [ ] **Step 3: Link the roadmap from the project README**

Add the roadmap beside the existing documentation, compatibility, and release links without changing the installation path.

- [ ] **Step 4: Verify the documentation-only change**

Run `git diff --check -- README.md docs/README.md docs/roadmap.md`.

Expected result is exit code 0 with no output.

- [ ] **Step 5: Commit**

```bash
git add README.md docs/README.md docs/roadmap.md
git commit -m "docs(roadmap): publish path to Svelix v1"
```

### Task 2: Complete the v0.3 contract and implementation plan

**Files:**
- Create: `docs/superpowers/specs/2026-12-27-svelix-v03-dialog-design.md`
- Create: `docs/superpowers/specs/2026-12-27-svelix-v03-popover-design.md`
- Create: `docs/superpowers/specs/2026-12-27-svelix-v03-disclosure-design.md`
- Create: `docs/superpowers/specs/2026-12-27-svelix-v03-forms-design.md`
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v03-native-foundation.md`

**Interfaces:**
- Consumes: issues #22–#28, current v0.2 public behavior, and the v1 native-first component rules
- Produces: approved exact contracts and an executable task-by-task plan for v0.3

- [ ] **Step 1: Design Dialog against issue #23**

Resolve the rendered element, forwarded attributes and events, element reference access, modal and modeless opening, invoker behavior, closing, form integration, accessible naming, focus, backdrop tokens, SSR, and hydration. Preserve native focus management and avoid a custom focus trap.

- [ ] **Step 2: Design Popover against issue #24**

Resolve the rendered element, `auto` and `manual` modes, toggle events, invoker attributes, light dismissal, focus ownership, styling hooks, browser support, and the absence of implied menu, tooltip, or dialog semantics.

- [ ] **Step 3: Design Disclosure against issue #25**

Resolve summary snippet naming, open-state ownership, `bind:open`, toggle events, `name` grouping, SSR output, hydration, native keyboard behavior, and styling hooks.

- [ ] **Step 4: Design Select and Textarea against issue #26**

Resolve single and multiple Select value types, controlled and uncontrolled behavior, default values, Textarea bindings, reset baselines, form submission, native validation, composition events, children and option composition, and public TypeScript types.

- [ ] **Step 5: Obtain maintainer approval for all four contract designs**

Do not write component implementation plans until the public contracts are approved.

- [ ] **Step 6: Write the focused v0.3 implementation plan**

Use tasks matching issues #23–#28. Specify exact component files, export edits, fixture edits, type assertions, browser assertions, SSR assertions, bundle scenarios, documentation sections, commands, and one atomic commit per independently reviewable component change.

- [ ] **Step 7: Verify plan coverage**

Map every acceptance criterion in issues #22–#28 to one task and one verification step in the v0.3 implementation plan. Record no criterion as complete at planning time.

- [ ] **Step 8: Commit the approved specifications and plan by logical boundary**

Use separate `docs(<scope>): design ...` commits for independent component-family contracts and a final `docs(plan): plan Svelix v0.3.0` commit for the implementation plan.

### Task 3: Execute and qualify v0.3.0

**Files:**
- Modify and create only the files named by the approved v0.3 implementation plan
- Update: `src/lib/index.ts`
- Update: `src/lib/styles.css` only for justified shared tokens
- Update: `tests/components/App.svelte`, `tests/components.mjs`, `tests/ssr/App.svelte`, `tests/ssr.mjs`, `tests/bundle.mjs`, `tests/package-consumer.mjs`
- Update: `README.md`, `docs/components.md`, `docs/theming.md`, `docs/accessibility.md`, `docs/compatibility.md`, `CHANGELOG.md`
- Create: `docs/releases/v0.3.0.md`

**Interfaces:**
- Consumes: approved v0.3 contracts and plan
- Produces: installable `@saku0512/svlix@0.3.0` candidate behavior and evidence

- [ ] **Step 1: Create `release_v0.3.0` from the current `main`**

Confirm the exact base revision and preserve the approved design and plan commits through their intended integration path.

- [ ] **Step 2: Execute issues #23–#26 on separate release-work branches**

Use test-first component tasks and the existing branch convention. Commit Select and Textarea separately where their behavior can be reviewed independently.

- [ ] **Step 3: Execute integration issue #27 after all component APIs are integrated**

Include the Review Focus test for controlled and uncontrolled form submission, reset, SSR, and hydration. Verify Chrome and at least one independent engine as required by the issue.

- [ ] **Step 4: Execute documentation and release issue #28**

Update versions only after final public behavior is integrated and measured. Preparing the release does not authorize tagging or publication.

- [ ] **Step 5: Run the complete pre-release gate**

Run `npm ci`, `npm run check`, `npm run build`, `npm test`, `npm run test:package:clean`, `npm audit --audit-level=low`, and `git diff --check` on the final proposed release revision.

Expected result is exit code 0 for every command, with nonzero test counts and the browser versions recorded.

- [ ] **Step 6: Verify issue and PR acceptance evidence**

Map every criterion in #22–#28 to the final revision. Open component PRs only when their own criteria pass, then open the release PR only when the parent criteria and CI gate pass.

- [ ] **Step 7: Perform post-merge release actions only with maintainer authorization**

Use the guarded release workflow. Verify npm `latest`, the tarball digest, immutable `v0.3.0` tag, and GitHub Release after each action completes.

### Task 4: Design and plan the v0.4 documentation site

**Files:**
- Create: `docs/superpowers/specs/2026-12-27-svelix-v04-docs-site-design.md`
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v04-docs-site.md`
- Planned site root: `site/`
- Planned workflow: `.github/workflows/docs.yml`

**Interfaces:**
- Consumes: published v0.3 public APIs and the reference contract in the v1 design
- Produces: a statically generated GitHub Pages site and a reference-coverage gate

- [ ] **Step 1: Design the site information architecture and deployment**

Fix the static Svelte site framework, `/Svelix/` base path, route map, stable and pre-release version behavior, GitHub Pages artifact workflow, local preview command, and broken-link handling.

- [ ] **Step 2: Design the public reference manifest**

Define how component exports, compound parts, props, bindings, events, snippets, CSS tokens, examples, compiler notes, and known limits are represented. The manifest must be reviewable and must not infer unsupported behavior from types alone.

- [ ] **Step 3: Design executable examples**

Specify how examples import workspace components, render on static pages, show their exact source, run browser assertions, and remain valid under the GitHub Pages base path.

- [ ] **Step 4: Write the docs-site implementation plan after approval**

Include the Review Focus test that adds an undocumented fixture export and token and expects the documentation build to fail with their exact names.

- [ ] **Step 5: Draft the v0.4 documentation issues**

Create issue drafts for site scaffold and deployment, reference manifest, current component migration, runnable examples, search and navigation, reference coverage tests, accessibility and compatibility pages, and release documentation.

### Task 5: Design and plan the v0.4 compiler foundation

**Files:**
- Create: `docs/superpowers/specs/2026-12-27-svelix-v04-compiler-design.md`
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v04-compiler-foundation.md`
- Planned package root: `packages/compiler/`

**Interfaces:**
- Consumes: v0.3 core package contracts and the compiler safety model in the v1 design
- Produces: experimental compiler package that recognizes all current exports and lowers Button, Label, Separator, and Disclosure

- [ ] **Step 1: Prove the documented compiler extension points in a throwaway fixture**

Verify that supported Svelte and Vite APIs can identify Svelix imports, transform representative markup, preserve source maps, and run before Svelte compilation. Do not retain a spike as product code until the compiler design approves its interface.

- [ ] **Step 2: Design compiler inputs and outputs**

Define plugin and preprocessor entry points, configuration types, transform result types, diagnostic identifiers, report schema, source-map contract, core-version compatibility, and fallback categories.

- [ ] **Step 3: Design the transformation manifest**

Define the compiler-owned description for every core export, its native target, supported props, style dependencies, optional behavior modules, lowering coverage, and fallback reasons.

- [ ] **Step 4: Design equivalence and output measurement**

Specify paired compiled and uncompiled fixtures for DOM, events, forms, SSR, hydration, accessibility semantics, CSS cascade, source maps, JavaScript size, CSS size, and compile time.

- [ ] **Step 5: Write the compiler implementation plan after approval**

Include the Review Focus tests for dynamic attributes, snippets, aliases, and re-exports. Each unsupported case must assert ordinary component behavior and a stable report reason.

- [ ] **Step 6: Draft the v0.4 compiler issues**

Create issue drafts for package foundation, import analysis, transform manifest, static primitive lowering, Disclosure lowering, safe fallback, diagnostics, reports and budgets, equivalence fixtures, documentation, and release integration.

### Task 6: Deliver v0.4.0 foundations

**Files:**
- Modify only files named by the approved documentation-site and compiler plans
- Update: root `package.json` and `package-lock.json` for workspaces without moving the core package from the repository root
- Update: `.github/workflows/ci.yml`
- Create: `.github/workflows/docs.yml`
- Create: `site/`
- Create: `packages/compiler/`

**Interfaces:**
- Consumes: approved v0.4 subsystem designs and plans
- Produces: deployed pre-release-aware documentation site, experimental compiler package, published measurements, and v0.4 release evidence

- [ ] **Step 1: Execute the documentation-site plan independently**

Do not couple site rendering code to compiler implementation modules. The site may consume compiler-generated fixtures and reports as versioned build artifacts.

- [ ] **Step 2: Execute the compiler-foundation plan independently**

Keep compiler dependencies out of the core runtime graph and package exports.

- [ ] **Step 3: Integrate both subsystems on `release_v0.4.0`**

Run core tests, compiler tests, site build, reference coverage, link checks, example browser tests, clean package consumers, and GitHub Pages artifact validation.

- [ ] **Step 4: Freeze the first numeric budgets**

Record the measured compile-time, JavaScript, and CSS baselines in versioned documentation and CI fixtures. Later plans consume these exact budgets instead of inventing new baselines.

- [ ] **Step 5: Prepare and release v0.4 only through the standard gates**

Require final CI on the release PR and separate maintainer authorization for packages, tag, GitHub Release, and stable-site promotion.

### Task 7: Design, plan, and deliver v0.5.0 navigation and selection

**Files:**
- Create: component-family designs under `docs/superpowers/specs/` for Tabs, Tooltip, Menu and Menubar, Listbox and Combobox, and Pagination
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v05-navigation-selection.md`
- Planned source: focused files under `src/lib/` plus local context modules only where compound ownership requires them

**Interfaces:**
- Consumes: v0.4 compiler manifest, documentation manifest, Popover, Dialog, Input, and established compound-component conventions
- Produces: v0.5 component APIs, compiler rules, full references, and integration evidence

- [ ] **Step 1: Approve one design per independently reviewable family**

Resolve exact parts, ownership, keyboard behavior, focus movement, native foundations, ARIA patterns, positioning responsibility, form integration, SSR, fallback, and compiler behavior.

- [ ] **Step 2: Write the focused implementation plan**

Use child tasks for Tabs, Tooltip, Menu and Menubar, Listbox and Combobox, Pagination, compiler integration, cross-component verification, documentation, and release preparation.

- [ ] **Step 3: Execute each family test-first on a release-work branch**

Require direct behavior tests and compiler-disabled behavior before compiler optimizations are added.

- [ ] **Step 4: Integrate compiler behavior slicing and documentation**

Verify that importing one family does not retain unrelated family behavior or CSS.

- [ ] **Step 5: Qualify and release v0.5 through the shared gates**

Record browser and accessibility limits per family rather than making a release-wide implied claim.

### Task 8: Design, plan, and deliver v0.6.0 forms, feedback, and status

**Files:**
- Create: component-family designs for Field and Fieldset, Switch and Slider, NumberField, Alert and Toast, and Progress and Meter
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v06-forms-feedback.md`

**Interfaces:**
- Consumes: v0.5 compound ownership, form behavior, compiler slicing, and documentation infrastructure
- Produces: advanced form composition and feedback/status families with explicit application ownership

- [ ] **Step 1: Approve the form and feedback contracts**

Define label, description, error association, reset behavior, numeric parsing, stepping, queue ownership, announcement regions, progress semantics, and native-element boundaries.

- [ ] **Step 2: Write the focused implementation plan**

Separate form composition, native-derived controls, feedback, compiler integration, documentation, and release qualification into independently reviewable tasks.

- [ ] **Step 3: Execute behavior before styling variants**

Pin form submission, reset, readonly, disabled, invalid, keyboard, announcement, SSR, and hydration behavior before optional visual variants.

- [ ] **Step 4: Add compiler pruning and reference coverage**

Assert unused variants and optional Toast behavior modules are absent from representative production output.

- [ ] **Step 5: Qualify and release v0.6 through the shared gates**

Document application responsibilities for validation timing, messages, queue persistence, and asynchronous work.

### Task 9: Design, plan, and deliver v0.7.0 date and time

**Files:**
- Create: component-family designs for Calendar and CalendarGrid, DateField and TimeField, DatePicker, and DateRangePicker
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v07-date-time.md`

**Interfaces:**
- Consumes: Field, Input, Button, Popover, Dialog, selection primitives, ISO date-state contract, and platform `Intl`
- Produces: Gregorian date and local-time components with explicit locale and time-zone boundaries

- [ ] **Step 1: Approve the exact date value and calendar contracts**

Use ISO 8601 calendar-date strings, local wall-clock time, inclusive ordered ranges, Gregorian arithmetic, and BCP 47 presentation through `Intl`. Exclude natural-language parsing, scheduling, time-zone conversion, and non-Gregorian arithmetic.

- [ ] **Step 2: Write the focused implementation plan**

Name exact value types, parsing results, calendar math functions, locale inputs, keyboard grids, focus restoration, form values, SSR fixtures, and compiler feature modules.

- [ ] **Step 3: Execute primitive date logic before compound pickers**

Prove deterministic calendar arithmetic and field semantics independently before Popover or Dialog composition.

- [ ] **Step 4: Add composition-aware compiler and bundle tests**

Include the Review Focus case showing that unused range, time, and overlay behavior is absent from a date-only picker build.

- [ ] **Step 5: Qualify and release v0.7 through the shared gates**

Record locale and platform differences with exact tested environments.

### Task 10: Design, plan, and deliver v0.8.0 data and command interfaces

**Files:**
- Create: component-family designs for Table and DataTable, TreeView, CommandPalette, and VirtualList
- Create after approval: `docs/superpowers/plans/2026-12-27-svelix-v08-data-command.md`

**Interfaces:**
- Consumes: navigation, selection, fields, overlays, feedback, compiler behavior modules, and performance budgets
- Produces: decomposable advanced components with independently imported optional features

- [ ] **Step 1: Approve advanced component decompositions**

Keep sorting, filtering, selection, pagination, resizing, virtualization, tree expansion, and command filtering as explicit composable capabilities. Define application-owned data and asynchronous boundaries.

- [ ] **Step 2: Write the focused implementation plan**

Name part exports, feature interfaces, state types, row and item identity, keyboard models, focus models, SSR limits, virtualization boundaries, and feature-level compiler modules.

- [ ] **Step 3: Execute base structures before optional features**

Each base structure must remain usable and accessible without importing optional behavior modules.

- [ ] **Step 4: Add feature-isolation production builds**

Include the Review Focus tests proving unused sorting, selection, pagination, resizing, virtualization, overlay, and command-filtering modules are absent.

- [ ] **Step 5: Measure large-collection behavior**

Publish reproducible fixtures, item counts, devices or CI resources, raw results, and supported limits. Do not replace measurements with general performance claims.

- [ ] **Step 6: Qualify and release v0.8 through the shared gates**

Require full component, compiler, documentation, consumer, SSR, hydration, browser, accessibility, and bundle evidence.

### Task 11: Qualify v0.9.0 and freeze the v1 contracts

**Files:**
- Create: `docs/superpowers/plans/2026-12-27-svelix-v09-qualification.md`
- Update: all public references, compatibility tables, compiler diagnostics, migration guides, tests, and CI workflows named by that plan
- Create: `docs/releases/v0.9.0.md`

**Interfaces:**
- Consumes: every proposed v1 component, token, package export, compiler transform, diagnostic, and documentation route
- Produces: frozen v1 candidate contracts and reproducible release-candidate evidence

- [ ] **Step 1: Inventory every proposed public contract**

Generate and review the component, part, prop, binding, event, snippet, token, export, compiler option, diagnostic, transform, and documentation-route manifests.

- [ ] **Step 2: Write the qualification implementation plan**

Map each frozen contract to compatibility, behavior, documentation, migration, performance, and package evidence.

- [ ] **Step 3: Close all compiler coverage gaps**

Require every export to be recognized, reported, tested in at least one transformed fixture, and documented with fallback behavior.

- [ ] **Step 4: Run the full browser and assistive-technology matrix**

Use the exact desktop, mobile, NVDA, VoiceOver, and TalkBack matrix in the approved design. Record blockers, platform differences, workarounds, versions, and evidence.

- [ ] **Step 5: Enforce the v0.4 performance budgets**

Treat unexplained regressions as release blockers. Change a budget only through an explicit reviewed design decision with updated measurements.

- [ ] **Step 6: Publish release candidates without stable promotion**

Accept only compatibility fixes after API freeze. Any public contract change requires renewed review and another candidate.

### Task 12: Release v1.0.0

**Files:**
- Create after v0.9 approval: `docs/superpowers/plans/2026-12-27-svelix-v1-release.md`
- Update: package versions, lockfile, changelog, compatibility, migrations, stable documentation routes, and release notes named by the release plan
- Create: `docs/releases/v1.0.0.md`

**Interfaces:**
- Consumes: approved v0.9 release candidate revision and maintainer release authorization
- Produces: stable core and compiler packages, immutable `v1.0.0` tag, GitHub Release, and stable GitHub Pages documentation

- [ ] **Step 1: Write the exact release plan against the approved candidate revision**

Record package names, versions, peer ranges, archive allowlists, expected digests, workflow inputs, site artifact identity, rollback boundaries, and post-release checks.

- [ ] **Step 2: Run the complete qualification gate on the exact release revision**

Do not rebuild from a different tree for publication. Preserve and verify the tested archives and site artifact.

- [ ] **Step 3: Obtain explicit maintainer release authorization**

Authorization must cover npm publication, immutable tag creation, GitHub Release creation, and stable-site promotion.

- [ ] **Step 4: Publish through guarded workflows**

Verify the core and compiler package versions and compatibility, npm dist-tags, archive digests, source revision, immutable tag, GitHub Release assets, GitHub Pages routes, and stable default documentation.

- [ ] **Step 5: Run post-release consumer checks**

Install from the public registry in clean compiler-disabled and compiler-enabled consumers. Build, SSR-render, hydrate, run representative browser interactions, and compare public reports with the release documentation.

- [ ] **Step 6: Record the completed v1 evidence**

Update the public roadmap status only after every external result has been observed. Open follow-up issues for non-blocking documented limitations without rewriting the v1 evidence.

## Program Completion Check

- [ ] The public roadmap links to every stable release and accurately shows completed and future work.
- [ ] Every release has an approved design, focused implementation plan, issue hierarchy, release branch, verification evidence, release notes, and observed publication result.
- [ ] Every v1 public item appears in the documentation and compiler manifests.
- [ ] Core and compiler packages meet their lockstep compatibility contract.
- [ ] The latest stable GitHub Pages site serves installation, full reference, compiler, theming, accessibility, compatibility, recipes, migrations, and release documentation.
- [ ] v1 compatibility, accessibility, performance, SSR, hydration, package, and browser claims are backed by reproducible evidence.
- [ ] The final repository worktree contains no unrelated changes and the complete release revision passes `git diff --check`.
