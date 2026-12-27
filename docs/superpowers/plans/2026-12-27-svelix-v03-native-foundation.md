# Svelix v0.3.0 Native Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare a verified, installable `@saku0512/svlix@0.3.0` candidate adding Dialog, Popover, Disclosure, Select and Textarea while preserving the v0.2.0 API.

**Architecture:** Each named Svelte 5 export renders its native element in place with local props, scoped CSS and ordinary attribute, callback and attachment forwarding. Browsers own interaction, focus and form semantics. Test each component directly, compose the five through the public package, then qualify the integrated release revision.

**Tech Stack:** Svelte 5.59+, TypeScript 6, Vite 8, Node.js 24, native HTML dialog/popover/details/select/textarea, Chromium plus Firefox or WebKit integration evidence

**Specs:** `docs/superpowers/specs/2026-12-27-svelix-v03-dialog-design.md`, `docs/superpowers/specs/2026-12-27-svelix-v03-popover-design.md`, `docs/superpowers/specs/2026-12-27-svelix-v03-disclosure-design.md` and `docs/superpowers/specs/2026-12-27-svelix-v03-forms-design.md`, approved 2026-12-27 under `docs/superpowers/specs/2026-12-27-svelix-v1-roadmap-design.md` and [Saku0512/Svelix #22](https://github.com/Saku0512/Svelix/issues/22) through #28.

## Global Constraints

- Keep core `@saku0512/svlix` usable through the standard Svelte toolchain without installing the compiler.
- Support Svelte `>=5.59.0 <6` and Node.js 24 LTS for development and release tooling. Preserve the `^5.59.0` peer and standard Vite 8 build.
- Preserve all v0.2 public behavior. Keep Button, Checkbox, Input, Label, Radio, RadioGroup and Separator. Keep `@saku0512/svlix/styles.css` and `sideEffects: ["**/*.css"]`.
- Use ordinary Svelte, HTML, CSS, and TypeScript. No new required runtime dependency or v0.3 transform. Do not patch Svelte, depend on private APIs or patch browser methods.
- Preserve native semantics and application-owned state, validation, asynchronous work, persistence, and business rules. No portals, global managers, traps, polyfills or synthetic component events.
- Keep component APIs focused, typed, composable, and independently tree-shakeable. The five named components are the only new exports. Use `ComponentProps<typeof ComponentName>` for local props. Resolve any new public contract with the maintainer first.
- Keep `src/lib/styles.css` unchanged. Use existing `--svelix-` tokens including `focus-ring`, `focus-ring-width` and `focus-ring-offset`. No global styling, new tokens, animation or forced-color suppression.
- Interactive components require keyboard and focus tests, Accessibility Tree assertions, forced-colors review, reduced-motion behavior when motion exists, and a documented manual-test boundary.
- Record measured behavior only. No claims of zero JavaScript, full WCAG conformance or unverified browser, picker, input-method or screen-reader support.
- Keep repository artifacts, source comments, commits, issue text, and pull-request text in English. Follow `AGENTS.md`. Do not tag, publish or create a GitHub Release in this plan.

## Review Focus

1. An early modal invocation or canceled close must preserve isolation, focus and return value. Task 1 tests `dialog: close requests` and `dialog: early modal`.
2. A vetoed opening or coalesced native toggle must not produce extra callbacks or a stale visible state. Task 2 tests `popover: event delivery`.
3. A whitespace-only name must match a plain details peer exactly and update the bound sibling. Task 3 tests `disclosure: exact names`.
4. Fractional sizes, an empty option and early deselection can make scalar DOM values ambiguous. Task 4 tests `select: size matrix`, `select: empty versus absent` and `select: hydration`.
5. A pending reset can overwrite a newer edit or be defeated by a suppressed assignment. Tasks 4 and 5 independently test `select: reset race` and `textarea: reset race`.

---

## Execution and evidence

Use the current `main` tip for `release_v0.3.0` and integrate the approved planning work through its reviewed path before starting component work. Verify the base using `git fetch origin`, `git rev-parse origin/main` and `git branch -a`. Create the release branch with `git switch -c release_v0.3.0 origin/main` only if absent. After the release branch is available on the remote, fetch and create each tabled branch from the latest integrated tip. Set `work_branch` from the row (e.g. `work_branch=v0.3.0/feature_dialog`) and run `git switch -c "$work_branch" origin/release_v0.3.0`. Tasks 4 and 5 share #26 and one work PR. Keep their commits separate. Integrate prior work through review before consuming it.

| Tasks | Issue | Work branch |
| --- | --- | --- |
| 1 | #23 | `v0.3.0/feature_dialog` |
| 2 | #24 | `v0.3.0/feature_popover` |
| 3 | #25 | `v0.3.0/feature_disclosure` |
| 4, 5 | #26 | `v0.3.0/feature_native-forms` |
| 6 | #27 | `v0.3.0/test_native-integration` |
| 7 | #28 | `v0.3.0/docs_release-preparation` |

Before editing and before each PR, refresh the relevant issue and parent using `gh issue view 22 --repo Saku0512/Svelix --json title,body,comments` with each issue number. Check `git status --short --branch` and `git diff --cached` before staging. Run `npm ci` in each fresh worktree. Use Bash with `export CI=true XDG_CONFIG_HOME=/tmp/svelix-chromium-config` for browser commands. Set `CHROME_PATH` to the verified executable if discovery selects a different browser.

Record each criterion, named assertion, command, exit status, manual observation, limitation, SHA (`git rev-parse HEAD`) and tool/browser versions in the PR evidence. Compare `git diff origin/release_v0.3.0...HEAD` and `git diff --check origin/release_v0.3.0...HEAD` for work PRs. Use `.github/PULL_REQUEST_TEMPLATE.md`. Only open a work PR into `release_v0.3.0` when authorized and its own issue is fully verified, including after any revision. Block even draft PRs on missing evidence. Follow the same rule for the parent release PR against `main`.

### Test conventions for Tasks 1–5

- Add fixture instances after existing sections in `tests/components/App.svelte` using `../../src/lib/index.js`. Keep existing IDs, payloads and Tab order. Use separate forms, JSON model outputs with an explicit sentinel for `undefined` and native peers with distinct IDs. Use `runCase(name, fn)` in `tests/components.mjs` with existing `evaluate`, `key`, `mouseClick`, `getAxNode` and `send`. No name filter exists. The focused command runs this complete fixture.
- Use trusted CDP input for keyboard and pointer paths. Compare optional native features with a plain peer. Record missing support separately, run the documented alternative and require the supported path in a capable browser. For Shift+Tab send `Input.dispatchKeyEvent` down/up with `modifiers: 8`. Compare original events with a native listener, recording type, order, identity, cancellation, target and live state during delivery. Check settled models after Svelte flush and queued native events with bounded condition waits. Keep diagnostics, timeouts and teardown.
- For each component test `class`, `style`, `id`, `data-*`, ARIA, callback target and `{@attach capture}` on the native node. In `tests/components/App.svelte` use `captureDialog`, `capturePopover`, `captureDisclosure`, `captureSelect` and `captureTextarea` of type `Attachment<T>` from `svelte/attachments`, with `T` the respective native element. Return cleanup and assert remount releases the old reference and listeners.
- Each `scope` case compares real instances under default light, dark and nested light (`rgb(255, 255, 255)`, `rgb(15, 23, 42)`, white surfaces), a token override and a class override. Verify an adjacent plain peer retains its native style. Check component keyboard focus and solid borders under `Emulation.setEmulatedMedia` with `forced-colors: active`, restoring media in `finally`. `tests/theme.html` and `tests/theme.mjs` separately guard shared tokens, contrast, reduced motion and host isolation.
- SSR cases use `tests/ssr/App.svelte` public imports and `tests/ssr.mjs`. Check two identical renders, raw markup, parsed state, strict equality to `window.__ssrSnapshot` nodes, no replacement, focus theft, replay or diagnostics, and post-hydration interaction. Run early scenarios on separate loads so one overlay cannot block another.
- For each new export in `tests/package-consumer.mjs` add exactly `dist/Name.svelte` and `dist/Name.svelte.d.ts` to `EXPECTED_PACKAGE_FILES`. Extend its strict `consumer.ts` with valid `ComponentProps` assignments and one `@ts-expect-error` per invalid combination. Use the installed tarball for actual Svelte bindings. Reject incorrect callback targets, legacy `on:` keys, unsupported binding keys and wrong element attachments. Keep the `HTML*Attributes` imports from `svelte/elements` and `Snippet` from `svelte`. Keep version assertions at `0.2.0` until Task 7.
- In `tests/bundle.mjs` add each `Name.svelte` to `ALL_JS_MODULES` and `ALL_STYLE_MODULES` and a unique emitted selector to `COMPONENT_CSS_PATTERNS`. Render the component in `all-components` and its named single-import scenario with `@saku0512/svlix/styles.css`. Expect only that component's JS and style there. Assert absent JS, style module and selector for every unused component in all other scenarios. Preserve the stale-dist checks and size comparisons.
- In `docs/components.md` give each new `## Name` an `### API` table with types, defaults and ownership, then `### Behavior and limits` and `### Examples`. Include keyboard, labels, form behavior, styling, SSR, platform limits and ordinary compilation. Each new `svelte` fence must stand alone with package imports and the shared stylesheet. Keep compiled examples and direct fixtures aligned. Record actual versions and feature-specific gaps without generalizing support.

#### Distinguishing fresh nodes from hydrated nodes

For Tasks 1, 3 and 4 use this local initialization sequence in `src/lib/Dialog.svelte`, `src/lib/Disclosure.svelte` and `src/lib/Select.svelte`. No shared module or public prop is needed.

1. Capture `initialOpen` or `initialSelection` once with `untrack`. Choose the same private `marker: string` on both sides from the initial keys of `rest`. Start at `data-svelix-ssr` and append `-x` until unused, comparing lowercased keys. Keep caller attributes unchanged.
2. At render time set `const server = typeof document === 'undefined'`. Include `{ [marker]: '' }` in a server-only spread. Include initial `open` only for true or the initial select `value` only when defined in another server-only spread. Use `{}` for both spreads on the client. Never include those keys in reactive rest props. Pass selection through Svelte's select value handling so only matching options receive `selected`.
3. Place the local `{@attach ...}` before forwarded attachments. On first attachment read `const hydrated = node.hasAttribute(marker)` and remove only that temporary attribute if present. Initialize a fresh node from captured input. For a marked node preserve the live DOM even if it now looks like an empty new control. Run initialization untracked exactly once per node, then observe later changes. No reliance on compiler internals, private comments, IDs or the element's current open/empty state to infer origin.
4. In the three SSR cases test the normal marker and a consumer supplying `data-svelix-ssr="user"`. Require the latter to retain its attribute while the private suffix disappears. Check no private marker on fresh mount, after hydration, rerender or remount. Keep caller symbol attachments functional. Task 5 uses native textarea dirty-value semantics instead.

Each direct task uses the following verification sequence after its focused pass. Run it from the proposed tree and repeat on the final issue head for PR evidence. Every command must exit 0. Review autofixer diagnostics for each changed Svelte file using `npx @sveltejs/mcp svelte-autofixer ./src/lib/Dialog.svelte` with the actual changed path. Include fixture files.

```bash
npm run check
npm run build
npm run test:components
npm run test:ssr
npm run test:theme
npm run test:package
npm run test:bundle
git diff --check -- docs/components.md
```

Require zero Svelte errors and warnings, emitted declarations matching the Interfaces block, successful hydration, all theme passes, reviewed tarball contents and examples compiled in the installed consumer, and measured JS/CSS retention and removal. Inspect `git diff -- docs/components.md` against the examples and limits in the task. Recheck the complete staged diff for unintended files, secrets, generated output and v0.2 regressions before every commit.

### Task 1: Dialog (#23)

**Files:**
- Create `src/lib/Dialog.svelte`.
- Modify `src/lib/index.ts` and `docs/components.md`. Modify `src/lib/Button.svelte` only under 1.Button.
- Modify and test `tests/components/App.svelte`, `tests/components.mjs`, `tests/ssr/App.svelte`, `tests/ssr.mjs`, `tests/package-consumer.mjs` and `tests/bundle.mjs`. Run `tests/theme.mjs` unchanged.

**Interfaces:**
- Consume `HTMLDialogAttributes` from `svelte/elements`, `untrack` from `svelte` and Button's `HTMLButtonAttributes`. Produce `Dialog: Component<DialogProps, {}, ''>` with no binding, wrapper methods or ref prop.
- `children?: Snippet`, initial `open?: boolean | null`, `closedby?: 'any' | 'closerequest' | 'none' | null`, `oncancel`/`onclose` (Event), `onbeforetoggle`/`ontoggle` (ToggleEvent), all targeting `HTMLDialogElement`.
- Direct IDs `dlg-confirm`, `dlg-review`, `dlg-cancel`, `dlg-outside`, `dlg-inspector`. SSR IDs `ssr-confirm`, `ssr-review` and `ssr-inspector`. Private `attachDialog(node: HTMLDialogElement): void` belongs in `src/lib/Dialog.svelte`. Task 1 owns fixture-only `window.__hydrateNow(): void` in the generated client entry of `tests/ssr.mjs` for Tasks 1–6.

```ts
type DialogProps = Omit<HTMLDialogAttributes,
  'tabindex' | 'popover' | 'aria-modal' | `bind:${string}` | `on:${string}`>
```

- [ ] **1.Invokers** Extend the packed consumer's existing Button cases first. Accept `type="button"` with `command="show-modal"`, `close` or `request-close` and `commandfor="dlg-confirm"`, plus `popovertarget` and `popovertargetaction` toggle/show/hide. Reject numeric targets and an invalid action. Keep disabled, four variants and omitted-type submission regression checks.
- [ ] **1.Button** Run `npm run test:package` before importing Dialog. Expect a pass with Svelte 5.59.0. The locked Svelte also declares the four native attributes.
- [ ] **1.Gap** Only if the packed test proves a missing native declaration, add the missing key alone to `ButtonProps` in `src/lib/Button.svelte`. Preserve native string `command`, string targets or `'toggle' | 'show' | 'hide'` for `popovertargetaction`, optional and nullable. Preserve native spread, type default and variants. Require `npm run test:package` to pass before proceeding.
- [ ] **1.Modal** Write `dialog: modal isolation` with the listed fixture IDs. Assert omitted/null/false stay closed and true is modeless without focus movement despite later prop changes. Test `show()`, outside focus and close without stealing it, `showModal()` throwing InvalidStateError on an open modeless node, then successful modal opening after close. Verify `:modal`, AX dialog name “Confirm deletion” and modal state, Cancel autofocus, Tab/Shift+Tab, blocked outside focus and pointer activation and restoration to Review. Check consumer focus choice after invoker removal.
- [ ] **1.Close** Write `dialog: close requests`. Test native and Button command targets by pointer and keyboard, prevented `command` and opening `beforetoggle`, direct methods, Escape and `requestClose('discard')`. A prevented cancel leaves modal, focus and result intact. A permitted request sends cancel then queued noncancelable close. `close('saved')` bypasses cancel. Verify initially empty and retained results across resultless closes, internal command values and native coalescing. Compare omitted `closedby`, `any` light dismissal, `closerequest` and `none` including explicit requestClose.
- [ ] **1.Form** Write `dialog: method dialog`. Required invalid and prevented submissions leave it open. Successful `method="dialog"` submits the chosen button value into `returnValue` with no navigation, network submission or reset.
- [ ] **1.Scope** Write `dialog: scope` including the common checks, no generated ID, absent and single child content, mixed-case reserved keys in untyped spreads, cleanup of an attached command listener, viewport overflow and computed `::backdrop` before and after `.confirm::backdrop`.
- [ ] **1.SSR** Write `dialog: early modal`. In `tests/ssr.mjs` expose the existing hydrate call as a one-shot `window.__hydrateNow`. Use the existing bounded readiness loop to wait for that function after navigation. Check closed and open modeless server HTML before calling it. Invoke it once per load and retain the existing post-hydration readiness check. On a fresh load invoke `ssr-review` before hydration, await native delivery, then hydrate. Require the same open modal, retained focus and no duplicate events. On a separate load call `document.getElementById('ssr-inspector').close()` before hydration. Require it to stay closed while a fresh initially open inspector is modeless. Check the marker collision case, post-hydration close and reopen, and zero server attachment calls. Retain all existing hydration assertions.
- [ ] **1.Types** Add packed cases for both naming attributes, `closedby` choices, nullable open, all callback types and typed attachment. Reject reserved attributes, `ref`, invalid `closedby`, legacy `on:close` and `bind:open`.
- [ ] **1.Bundle** Define `dialog-only` using a named dialog with child text and match its scoped `dialog` backdrop rule.
- [ ] **1.RED** Run `npm run test:components`. Expect Vite to reject the missing `Dialog` export from `src/lib/index.ts` before implementation.
- [ ] **1.Render** Implement `DialogProps` in `src/lib/Dialog.svelte`. Capture `initialOpen` once with `untrack`. Render one dialog with `{@render children?.()}` and the server-only spreads. In `{@attach attachDialog}` follow the marker sequence. Set `node.open = true` only on a fresh node for captured true. Leave hydrated state intact, including an early close. Filter `tabindex`, `popover` and `aria-modal` case-insensitively while preserving symbol keys for attachments. Forward the other attributes and callbacks unchanged. Never call visibility methods on mount.
- [ ] **1.CSS** Scope `:where(dialog)` and `:where(dialog)::backdrop`. Use inherited font, viewport bounds, scrollable overflow, native placement/display and the `background`, `foreground`, `border`, `border-width`, `radius-md`, `spacing-md` and three focus-ring tokens. Set backdrop `background-color: color-mix(in srgb, var(--svelix-foreground) 32%, transparent)` with native fallback.
- [ ] **1.Export** Add `export { default as Dialog } from './Dialog.svelte'` to `src/lib/index.ts`.
- [ ] **1.Browser** Run `npm run test:components`. Expect exit 0, all Dialog cases and prior cases passing, no page errors.
- [ ] **1.Docs** Write `## Dialog` with named modal confirmation and modeless inspector examples, unique invoker IDs, Cancel autofocus, explicit close, attachment cleanup, form result and cancel handling, restoration and backdrop override. Explain initial-only open, post-mount modal invocation, method alternatives, direct close bypass, per-feature limits and alternate flows without native modal isolation.
- [ ] **1.Consumer** In `tests/package-consumer.mjs` make the temporary app exercise the new typed callbacks and attachments. Extract standalone `svelte` fences under `## Dialog` from `docs/components.md` into numbered temporary files, require both examples, and import them into the consumer build. Include positive `.svelte` files in the strict fixture tsconfig with a local CSS module declaration.
- [ ] **1.Diagnostics** Configure the same package test to run `svelte-check --workspace . --tsconfig ./tsconfig.json --output machine` via the repository binary from that fixture alongside `tsc`. In a separate negative fixture pass require a diagnostic on the marked line of a temporary invalid `<Dialog bind:open={flag}>` with a defined boolean. Reject unrelated diagnostics. Tasks 2–5 extend this same matrix per heading.
- [ ] **1.Verify** Run the direct verification sequence above. Confirm the Dialog declaration, SSR cases, themes, accepted and rejected consumers, bundle assertions and documented examples all pass.
- [ ] **1.Stage** Stage `git add -- src/lib/Dialog.svelte src/lib/index.ts tests/components/App.svelte tests/components.mjs tests/ssr/App.svelte tests/ssr.mjs tests/package-consumer.mjs tests/bundle.mjs docs/components.md`. Stage `src/lib/Button.svelte` separately only for a proven invoker gap.
- [ ] **1.Review** Review `git diff --cached --check && git diff --cached`. Require a clean check and only this component's change.
- [ ] **1.Commit** Run `git commit -m "feat(dialog): add native Dialog" -m "Refs #23"`.

### Task 2: Popover (#24)

**Files:**
- Create `src/lib/Popover.svelte`.
- Modify `src/lib/index.ts` and `docs/components.md`.
- Modify and test `tests/components/App.svelte`, `tests/components.mjs`, `tests/ssr/App.svelte`, `tests/ssr.mjs`, `tests/package-consumer.mjs` and `tests/bundle.mjs`. Run `tests/theme.mjs` unchanged.

**Interfaces:**
- Consume `HTMLAttributes<HTMLDivElement>`, Task 1's Button invoker checks and `window.__hydrateNow`. Produce `Popover: Component<PopoverProps, {}, ''>` with `children?: Snippet`, `onbeforetoggle`/`ontoggle` (ToggleEvent), keyboard and focus callbacks and `Attachment<HTMLDivElement>`. No component binding.
- Direct IDs `pop-help`, `pop-trigger`, `pop-nested`, `pop-sibling`, `pop-panel`, `pop-second` and `pop-away`. SSR IDs `ssr-help`, `ssr-help-trigger` and `ssr-panel`.

```ts
type PopoverProps = Omit<HTMLAttributes<HTMLDivElement>,
  'popover' | `bind:${string}` | `on:${string}`> & {
  popover?: 'auto' | 'manual'
}
```

- [ ] **2.Modes** Write `popover: dismissal`. Check omitted/undefined and explicit auto, manual, same-node mode changes against native markup and intact children while hidden. Target by ID with native button and Button `type="button"` using default toggle, show, hide, repeated explicit actions, disabled and missing targets. Compare `showPopover()`, `hidePopover()`, `togglePopover()`, native errors and `:popover-open`. Outside pointer and Escape dismiss auto only. Nested autos coexist, unrelated auto replaces its sibling and two manual panels coexist with auto until explicitly hidden.
- [ ] **2.Events** Write `popover: event delivery`. Verify synchronous opening `beforetoggle` with `preventDefault()` leaves hidden and queues no toggle. Closing cannot be vetoed. For rapid show/hide/show compare queued noncancelable events, old/new states, supported source and original callback identity to the native peer. Require one forwarded callback per delivered event.
- [ ] **2.Focus** Write `popover: focus and form`. Exercise pointer, Enter, Space, Tab and Shift+Tab. Check default invoker focus, optional autofocus, applicable restoration, explicit manual hide and outside focus retention. Assert visible trigger name “Help”, native relationship where exposed, hidden/exposed child AX nodes and no injected role, ARIA or widget behavior. Check hidden named required descendants retain owner, validity, edits, submission and reset. The div and invocation contribute nothing. Verify supported `popovertarget` and `popovertargetaction` against the resolved native target.
- [ ] **2.Scope** Write `popover: scope` including attachment cleanup, focusable surface, native placement and display, inherited styles, consumer `.help:popover-open` positioning and an empty instance. Include an inline-help consumer branch without a dead trigger for missing support. Exercise that branch independently of actual feature detection and record actual support separately.
- [ ] **2.SSR** Write `popover: early invocation`. Assert explicit auto/manual attribute, supplied IDs, in-place content and hidden start. Invoke `ssr-help-trigger` before `window.__hydrateNow()`. Preserve open state, focus and mounted content. Hide and reopen after hydration without replay.
- [ ] **2.Types** Check packed modes, attachment, callback targets, Button target and actions. Reject `''`, `null`, boolean and `'hint'` modes, `open`, `ref`, legacy event syntax and an actual `bind:open`. Require both guide examples in the consumer.
- [ ] **2.Bundle** Define `popover-only` with plain help text and match the scoped `div[popover]` rule.
- [ ] **2.RED** Run `npm run test:components`. Expect Vite to reject the missing `Popover` export from `src/lib/index.ts` before implementation.
- [ ] **2.Render** In `src/lib/Popover.svelte` destructure `popover = 'auto'`, `children` and `...rest` using `PopoverProps`. Render one in-place `<div {...rest} {popover}>` with `{@render children?.()}`. Keep native visibility and placement. Supply no role, ID, label, manager or synthetic dismissal.
- [ ] **2.CSS** Scope `:where(div[popover])` and `:focus-visible` using Task 1's surface and ring tokens, font, bounds and overflow. Preserve native display and positioning. Leave `:popover-open` customization to consumers.
- [ ] **2.Export** Add `export { default as Popover } from './Popover.svelte'` to `src/lib/index.ts`.
- [ ] **2.Browser** Run `npm run test:components`. Expect exit 0, all Popover cases and prior cases passing, no page errors.
- [ ] **2.Docs** Write `## Popover` with runnable auto help and manual panel, visible invokers, explicit hide, attachment, event and focus behavior, positioning override and naming duties. Explain neutral non-modal content, Dialog differences, method fallback for missing invokers, separate event limits and unsupported browsers where the div may be inline.
- [ ] **2.Verify** Run the direct verification sequence above. Confirm the Popover declaration, SSR cases, themes, accepted and rejected consumers, bundle assertions and documented examples all pass.
- [ ] **2.Stage** Stage `git add -- src/lib/Popover.svelte src/lib/index.ts tests/components/App.svelte tests/components.mjs tests/ssr/App.svelte tests/ssr.mjs tests/package-consumer.mjs tests/bundle.mjs docs/components.md`.
- [ ] **2.Review** Review `git diff --cached --check && git diff --cached`. Require a clean check and only this component's change.
- [ ] **2.Commit** Run `git commit -m "feat(popover): add native Popover" -m "Refs #24"`.

### Task 3: Disclosure (#25)

**Files:**
- Create `src/lib/Disclosure.svelte`.
- Modify `src/lib/index.ts` and `docs/components.md`.
- Modify and test `tests/components/App.svelte`, `tests/components.mjs`, `tests/ssr/App.svelte`, `tests/ssr.mjs`, `tests/package-consumer.mjs` and `tests/bundle.mjs`. Run `tests/theme.mjs` unchanged.

**Interfaces:**
- Consume `HTMLDetailsAttributes`, `Snippet` and Task 1's hydration entry. Produce `Disclosure: Component<DisclosureProps, {}, 'open'>`. Only `open` binds. Native `name?: string | null`, `children?: Snippet`, `ontoggle` (ToggleEvent) and attachments target `HTMLDetailsElement`.
- Direct IDs `disc-faq`, `disc-peer`, `disc-native`, `disc-answer` and `disc-model`. SSR IDs `ssr-faq`, `ssr-peer` and `ssr-expanded`. Local `attachDisclosure(node: HTMLDetailsElement): () => void` belongs in `src/lib/Disclosure.svelte`.

```ts
type DisclosureProps = Omit<HTMLDetailsAttributes,
  'open' | `bind:${string}` | `on:${string}`> & {
  summary: string | Snippet
  open?: boolean
}
```

- [ ] **3.Summary** Write `disclosure: summary navigation`. Assert first summary, escaped string “A < B”, zero-argument snippet with a hidden decorative icon, direct multi-node body rendered once and empty body support. Compare native marker, pointer/Enter/Space toggle and retained focus. Check Tab/Shift+Tab include only visible descendants, AX summary name, expanded state and body exposure without injected role or aria-expanded. Inspect the summary via its parent's `querySelector('summary')` with CDP.
- [ ] **3.State** Write `disclosure: state ownership`. Omitted/undefined starts closed. Bare open starts expanded. Native toggles survive unrelated updates. Changed one-way booleans apply, constant props allow edits and release to undefined preserves DOM. Test both directions of defined boolean binding, final state after rapid toggles and original noncancelable ToggleEvent states once per delivery.
- [ ] **3.Groups** Write `disclosure: exact names`. Require no attribute for absent, undefined, null or `''`. Compare `'faq'`, `'FAQ'`, `' faq '`, `' '` and `'  '` verbatim. Distinct/unnamed peers stay open together. Determine grouping support from a plain native pair before asserting Svelix behavior. When the native pair is exclusive, require shared names to close peers including plain details and a whitespace-only native peer, then require the bound sibling to become false after delivery. When the native pair is not exclusive, require both Svelix members to remain open and independently operable with no emulation. In both branches verify reactive renaming, last-member behavior and independent trees. Exercise the independent composition even in supporting engines.
- [ ] **3.Forms** Write `disclosure: collapsed controls`. Preserve mounted controls, validation, submission and native reset when closed. The group name never submits. Reset leaves open state unchanged.
- [ ] **3.Scope** Write `disclosure: scope` with native marker, spacing only below expanded summary, `[open] > summary` override, common focus checks and attachment cleanup.
- [ ] **3.SSR** Write `disclosure: early toggle`. Verify raw and parsed names for the grouping matrix, first summary, body and `open` only for true with one open peer at most. Before `window.__hydrateNow()` toggle a bound peer. Gate the sibling result on the plain native pair measured in 3.Groups: a supporting engine must close the sibling and hydrate its binding as false, while an incapable engine must leave both peers open and hydrate both live states without Svelix emulation. Then check parent writes and later pointer activation still work in both branches. Include an initially open section collapsed before hydration, its fresh-open counterpart and the marker collision case.
- [ ] **3.Types** Check both packed summary forms, boolean binding, name, event target, attachment and both guide examples. Reject missing or numeric summary, argument-requiring snippets, null/string open, `disabled`, `defaultOpen` and `bind:name`.
- [ ] **3.Bundle** Define `disclosure-only` with summary and child text and match scoped `details` and `summary` rules.
- [ ] **3.RED** Run `npm run test:components`. Expect Vite to reject the missing `Disclosure` export from `src/lib/index.ts` before implementation.
- [ ] **3.Render** Implement `DisclosureProps`, `open = $bindable()`, `summary`, `name`, `children` and `...rest` in `src/lib/Disclosure.svelte`. Render one details with the summary string or `{@render summary()}` first, then `{@render children?.()}`. Omit name only for nullish or empty string. Never trim or create group state.
- [ ] **3.Sync** Apply the marker sequence with `initialOpen` and `{@attach attachDisclosure}` on details. Set `node.open` from true only on a fresh node. For a marked node adopt `node.open` into defined bindable state before enabling later parent writes, without forcing a constant one-way prop back onto the element. Apply changed defined inputs only. On native toggle read `node.open` into the bindable prop where supplied, including peer closure. Forward `ontoggle` once, preserve unbound state and clean up listeners. Avoid unconditional initial DOM binding that would undo an early toggle.
- [ ] **3.CSS** Use scoped `:where(details)`, `:where(summary)`, `:where(details[open] > summary)` and `:where(summary:focus-visible)`. Keep list-item display. Use surface and border tokens with `radius-sm`, `spacing-sm` and the three focus-ring tokens.
- [ ] **3.Export** Add `export { default as Disclosure } from './Disclosure.svelte'` to `src/lib/index.ts`.
- [ ] **3.Browser** Run `npm run test:components`. Expect exit 0, all Disclosure cases and prior cases passing, no page errors.
- [ ] **3.Docs** Write `## Disclosure` with independent and exclusive runnable examples, snippet, reactive binding, visible heading, keyboard guidance, form and focus duties. Explain exact names, comparison trade-offs, one initial open per group, no nested same-name members or competing writes, static alternative when unavailable, no disabled mode and independent fallback without grouping.
- [ ] **3.Verify** Run the direct verification sequence above. Confirm the Disclosure declaration, SSR cases, themes, accepted and rejected consumers, bundle assertions and documented examples all pass.
- [ ] **3.Compiler** Record in the #25 PR evidence `3.Summary` through `3.SSR` plus declaration and CSS results as the ordinary Svelte reference for required v0.4 stateful Disclosure lowering. Require parity including both summary forms, forwarding, attachments, event identity, bindings and hydration. Preserve unresolved dynamic cases. No transform in v0.3.
- [ ] **3.Stage** Stage `git add -- src/lib/Disclosure.svelte src/lib/index.ts tests/components/App.svelte tests/components.mjs tests/ssr/App.svelte tests/ssr.mjs tests/package-consumer.mjs tests/bundle.mjs docs/components.md`.
- [ ] **3.Review** Review `git diff --cached --check && git diff --cached`. Require a clean check and only this component's change.
- [ ] **3.Commit** Run `git commit -m "feat(disclosure): add native Disclosure" -m "Refs #25"`.

### Form rules applied independently by Tasks 4 and 5

Use the following local type in each control. No shared public type or runtime module. Both controls require native form behavior. Without it they are unsupported. Preserve native validity and application-set invalid styles even if `:user-invalid` is unavailable.

```ts
type ValueKeys =
  | 'value' | 'defaultValue' | 'defaultvalue'
  | `bind:${string}` | `on:${string}`
```

**Ownership test.** Compare a native peer with omitted/undefined `value`, explicit default only, one-way defined `value` and defined `bind:value`. Assert DOM, typed model, validity, submitter and `FormData.getAll(name)` initially, after user edit, unrelated update, clear, reset, edit again and parent write. One-way edits/reset stay visible without parent writes until a changed input. Release to undefined preserves live DOM and a new defined input resumes ownership. No user events on parent writes or resets.

**Reset test.** Verify omitted, empty, equal and distinct defaults, frozen initial baseline despite later default changes, remount, repeated resets via trusted pointer, Enter on reset button and `form.reset()`, canceled real reset and synthetic `dispatchEvent(new Event('reset', { bubbles: true, cancelable: true }))`. Test external `form` ownership and reassignment, simultaneous separate forms, pending unmount and untouched native methods. Include no event delivery from a disposed instance. Require DOM, binding and submitted data to agree after each successful reset. Cancellation, synthetic events and unrelated forms leave edits intact.

**Race test.** Start bound `'Edited'` with baseline `'Original'`. In one turn call `form.reset()` then set parent `'Revised'`. Expect `'Revised'`. Repeat with parent reassigned `'Edited'` before sync while still `'Edited'`. A suppressed write, like no assignment, settles at `'Original'`. A later observable assignment of `'Edited'` applies. Check DOM and model after the native default action and scheduled work, including a later task to catch stale restoration.

**Newer user edit.** Register a one-shot capture listener for `reset` on `window` before the trusted key. It must see the correct form and `event.isTrusted`, and schedule a `setTimeout(..., 0)` checkpoint before the component's document-capture reset timer. Focus the control and arm a one-shot `keydown` listener that synchronously calls `node.form.reset()`, records the DOM result and lets the same keystroke's default action proceed. Register a one-shot `change` or `input` listener before the keystroke. Use one trusted `key` action from `tests/components.mjs`. Require ordered observations of reset, return with `'Original'`, trusted edit, checkpoint, then a nested zero-delay timer. Assert the edit occurred before the checkpoint, then verify DOM, bound model and submitted value at the checkpoint and later task. Fail on missing, late or untrusted edit. Do not use `mouseClick` or a second CDP command to schedule the edit after resetting.

**Reset implementation.** Define `value` and `defaultValue` with no fallback values, only `value` bindable. Require defined initial and subsequent bindings. Use `untrack` to capture `defaultValue !== undefined ? defaultValue : value` once, including null or empty values, copying arrays. Install native defaults independently of the live value. Follow `src/lib/Input.svelte`'s capture and deferred timing pattern locally in each control's attachment. Listen in capture on `node.ownerDocument` for `reset`. Match `event.isTrusted` and `event.target === node.form` for a real owner. Read actual state after the default action with `setTimeout(..., 0)` and recheck connection and owner before synchronization. Ignore prevented events, disposed nodes and stale work. Invalidate pending writes on a newer edit or observable Svelte change, tracking array identity and contents. Never restore from stale props or treat a suppressed assignment as observable. Clean up listeners and pending work. Keep events and ownership independent across forms.

**Field scope test.** Check forwarded `form`, `autocomplete`, `autofocus`, `name`, `disabled`, `required`, ARIA and data attributes, enabled/optional/editable defaults and no generated name or ID. Test explicit and wrapping labels, matching accessible names, instructions and visible errors via `aria-describedby`, `aria-invalid`, invalid delivery and native required validity. Verify disabled and disabled-fieldset controls are skipped by Tab, validation and submission. Empty/missing names contribute no entry. Include the common scope checks with native `:user-invalid` where available and application-set invalid styling independently.

**Field CSS.** Mirror Input's scoped `:where(...)`, inherited font and `background`, `foreground`, `border`, `border-width`, `radius-sm`, `spacing-xs` and `spacing-sm`. Use the three focus-ring tokens on `:focus-visible`, `danger` on `:user-invalid` and `[aria-invalid="true"]`, `muted` and `muted-foreground` when disabled or readonly as applicable.

### Task 4: Select (#26)

**Files:**
- Create `src/lib/Select.svelte`.
- Modify `src/lib/index.ts` and `docs/components.md`.
- Modify and test `tests/components/App.svelte`, `tests/components.mjs`, `tests/ssr/App.svelte`, `tests/ssr.mjs`, `tests/package-consumer.mjs` and `tests/bundle.mjs`. Run `tests/theme.mjs` unchanged.

**Interfaces:**
- Consume `HTMLSelectAttributes`, local `ValueKeys`, `untrack`, Task 1's hydration entry and the form rules. Produce `Select: Component<SelectProps, {}, 'value'>`, `children?: Snippet` and native Event callbacks `oninput`, `onchange` and `oninvalid` with `currentTarget: HTMLSelectElement`.
- Private to `src/lib/Select.svelte` are `sizeAttrs: Record<string, string | undefined>`, `readSelection(node: HTMLSelectElement): string | null | string[]`, `applySelection(node: HTMLSelectElement, next: string | null | string[]): void` and `attachSelect(node: HTMLSelectElement): () => void`.
- Direct IDs `sel-plan`, `sel-list`, `sel-many`, `sel-owner-a`, `sel-owner-b` and `sel-model`. SSR IDs `ssr-select-plan`, `ssr-select-list`, `ssr-select-many`. Name size pairs `sel-size-N-M` and `sel-native-N-M` with `N` in table order starting at zero and `M` one of `native`, `one-way` or `bound`, prefixed `ssr-` in SSR.

```ts
type SelectProps = Omit<HTMLSelectAttributes, ValueKeys | 'multiple'> & (
  | { multiple?: false | null, value?: string, defaultValue?: string }
  | { multiple?: false | null, size: number, value?: string | null, defaultValue?: string | null }
  | { multiple: true, value?: string[], defaultValue?: string[] }
)
```

- [ ] **4.Ownership** Write `select: ownership` using the ownership test across all three models. Check omitted/false/null `multiple`, no options, text-derived native values, native selected/reset defaults, first enabled compact fallback past disabled options, empty larger/multiple lists and a first direct empty placeholder invalid when compact and required.
- [ ] **4.Sizes** Write `select: size matrix` using each input below with enabled first option, omitted value and one-way string value/default on a separate instance. Compare exact `getAttribute('size')`, native selection, change, form entries and reset with literal native markup through SSR, hydration and later writes. Use separate Svelte branches and fresh mounts for mode changes. For every unbound and one-way case check the DOM can retain no selection wherever its native peer allows it.

| Inputs in fixture order | Expected native behavior and binding coverage |
| --- | --- |
| omitted, undefined, null, 1 | First three omit attribute. Compact string binding. |
| 2, 3 | Valid larger single lists. Require `string \| null` binding including size two. |
| 1.5 | Forward `"1.5"`. Parsed display size one. Also exercise string binding. |
| 2.5 | Forward `"2.5"`. Parsed display size two. Deselect natively, assert change, index −1, absent entry, unchanged one-way parent and reset. Neither string-only nor nullable binding supported. |
| 0, −1, NaN, Infinity | Preserve serialized strings. Exercise string binding only when the native display size is one. Otherwise no binding. |

- [ ] **4.Empty** Write `select: empty versus absent`. In a required bound `size={3}` list with and without an empty option, clear an existing value by native modified activation (compare Ctrl-click with the plain list in Chrome) and separately by parent `null`. Assert user change only, `selectedIndex === -1`, model null, invalid, no entry. Selecting a real enabled empty option yields a real index, model `''`, valid larger list and `['']`. Reselect and reset to null (all defaultSelected false) and to a matching string.
- [ ] **4.Order** Write `select: option order`. Use labeled optgroups and keyed each options. Select multiple in reverse order, assert fresh arrays on change/reset in option order, first scalar DOM value, selectedOptions, unchanged caller array and repeated FormData entries excluding disabled options and disabled optgroups even when selected programmatically. Exercise empty array, mutation of original defaults, additions, reorder preserving matches and coordinated removal with a remount if the baseline disappears.
- [ ] **4.Keys** Write `select: scope` with the field scope test, native AX combobox and listbox names/states, multiple selection, Tab, arrows, type-ahead, disabled choices and trusted multi-select gestures. Verify input then change in native order and settled binding on change.
- [ ] **4.Reset** Write `select: reset` for the full reset test including null and empty-array defaults.
- [ ] **4.Race** Write `select: reset race` for all race outcomes using literal matching option strings. For the newer-edit case use a compact select ordered `Original`, `Revised`, `Edited`, initially bound to `'Edited'`. Trigger `key('ArrowDown', 'ArrowDown', 40)` and require trusted `change` to `'Revised'` before the checkpoint. Repeat the observable parent-change case with changed array membership.
- [ ] **4.SSR** Write `select: hydration`. Render the size matrix, selected single and multiple options, defaults-only, native-only and null variants without literal value/defaultValue attributes on select. Require initial null to have size, no selected flags and index −1. Test an early selection and early deselection before `window.__hydrateNow()`. Include the marker collision case and compare a freshly mounted configured selection. Pre-hydration reset restores serialized Pro, hydration retains unedited Pro or adopts early edits, then reset restores Basic for `value="pro" defaultValue="basic"`. Compare option references and counts.
- [ ] **4.Types** Accept packed compact string, explicit numeric larger nullable and multiple string-array defaults and actual bindings, attachments and event targets. Reject missing-size null, nullable default without numeric size, array single, scalar multiple, mixed array, number, object, wrong defaults, ambiguous mode with incompatible value, `readonly`, `defaultvalue` and `bind:defaultValue`. Include actual wrong-model bindings in the diagnostic pass. No assertion that TypeScript can prove display size or distinguish one-way string from string binding.
- [ ] **4.Bundle** Define `select-only` with native options and a scoped `select` rule distinct from Input and Textarea.
- [ ] **4.RED** Run `npm run test:components`. Expect Vite to reject the missing `Select` export from `src/lib/index.ts` before implementation.
- [ ] **4.Render** Implement `SelectProps` in `src/lib/Select.svelte` with `value = $bindable()`, `defaultValue`, `multiple`, `size`, `children` and native rest. Render one select and `{@render children?.()}`. Destructure `size` out of `rest` and define `const sizeAttrs: Record<string, string | undefined> = $derived(size == null ? {} : { size: String(size) })`. Spread `{...sizeAttrs}` after `{...rest}` with no other serialized keys. Keep the public numeric type. Apply the marker sequence with `initialSelection` set to the defined live value or, for undefined only, the baseline. With neither prop leave option markup authoritative.
- [ ] **4.Sync** Implement `readSelection` using selectedIndex and selectedOptions and `applySelection` by exact string, null clearing or array membership. In `{@attach attachSelect}` use `readSelection(node)` on marked nodes, including early index −1, and `initialSelection` on fresh nodes. For a defined baseline, preserve that live selection across `option.defaultSelected` writes using `applySelection`. Adopt early edits into defined bindings before processing subsequent writes. With no value props leave native defaults intact. Track changed parent input and option additions/reordering without reapplying stale one-way values. Clean up any option observer. Never substitute the first option for native deselection.
- [ ] **4.Change** Synchronize `value` on native change, passing through the original callback once. Keep missing `value` native. Never synthesize user events.
- [ ] **4.Restore** Implement the reset procedure in `attachSelect` and return fresh arrays in option order.
- [ ] **4.CSS** Apply the field CSS to `select`. Preserve native appearance, picker and indicator with no global option rules.
- [ ] **4.Export** Add `export { default as Select } from './Select.svelte'` to `src/lib/index.ts`.
- [ ] **4.Browser** Run `npm run test:components`. Expect exit 0, all Select cases and prior cases passing, no page errors.
- [ ] **4.Docs** Write `## Select` with runnable labeled compact, larger nullable and multiple examples, native defaults, disabled choices, bindings, validation, submission and resets. Include the complete size table including `size={1.5}` and `size={2.5}`, empty versus absent, dynamic options, unique matching strings without `selected` in value-driven usage, frozen baselines, remount boundaries, early reset distinction, unsupported bindings and keyboard/picker limits. Require the three examples in the consumer.
- [ ] **4.Verify** Run the direct verification sequence above. Confirm the Select declaration, SSR cases, themes, accepted and rejected consumers, bundle assertions and documented examples all pass.
- [ ] **4.Stage** Stage `git add -- src/lib/Select.svelte src/lib/index.ts tests/components/App.svelte tests/components.mjs tests/ssr/App.svelte tests/ssr.mjs tests/package-consumer.mjs tests/bundle.mjs docs/components.md`.
- [ ] **4.Review** Review `git diff --cached --check && git diff --cached`. Require a clean check and only this component's change.
- [ ] **4.Commit** Run `git commit -m "feat(select): add native Select" -m "Refs #26"`.

### Task 5: Textarea (#26)

**Files:**
- Create `src/lib/Textarea.svelte`.
- Modify `src/lib/index.ts` and `docs/components.md`.
- Modify and test `tests/components/App.svelte`, `tests/components.mjs`, `tests/ssr/App.svelte`, `tests/ssr.mjs`, `tests/package-consumer.mjs` and `tests/bundle.mjs`. Run `tests/theme.mjs` unchanged.

**Interfaces:**
- Consume `HTMLTextareaAttributes`, the local `ValueKeys` declaration, `untrack`, Task 1's hydration entry and the form rules. Produce `Textarea: Component<TextareaProps, {}, 'value'>` without children. Events target `HTMLTextAreaElement`. `onbeforeinput` uses InputEvent, `oninput`/`onchange`/`oninvalid` use Event, `oncompositionstart`/`oncompositionupdate`/`oncompositionend` use CompositionEvent.
- Local `attachTextarea(node: HTMLTextAreaElement): () => void` in `src/lib/Textarea.svelte`. Direct IDs `txt-notes`, `txt-readonly`, `txt-owner-a`, `txt-owner-b` and `txt-model`. SSR IDs `ssr-notes`, `ssr-notes-default` and `ssr-notes-empty`.

```ts
type TextareaProps = Omit<HTMLTextareaAttributes, ValueKeys | 'children'> & {
  value?: string
  defaultValue?: string
}
```

- [ ] **5.Ownership** Write `textarea: ownership` with the ownership test. Verify absent values start and reset to `''`, exact spaces and LF text, native wrapping, empty submission, `dirname`, rows, columns, autocomplete, placeholder and explicit defaults.
- [ ] **5.Keys** Write `textarea: scope` with the field scope test. Check multiline AX textbox, required empty failure, `minlength={2}` and `maxlength={5}` using actual user input (one character is too short, a sixth is blocked), readonly focus and submission without editing or constraint validation, placeholder color, caret navigation, selection, multiline Enter, Tab and native resizing.
- [ ] **5.Paste** Write `textarea: paste`. In the isolated browser copy a known multiline string from a selected native control and paste with trusted keyboard shortcuts. Compare paste, beforeinput, input, caret and binding to the native editor. Cancel a beforeinput and require no edit. Check blur commit delivers native change.
- [ ] **5.Composition** Write `textarea: composition order`. Compare CDP `Input.imeSetComposition` updates and `Input.insertText` commit to a native peer. Compare actual event order, data, isComposing, currentTarget and original objects. Verify each browser input updates the binding without reformatting, debounce or extra final input. Separately dispatch synthetic compositionstart/update/end to verify forwarding only. Record physical IME verification separately.
- [ ] **5.Reset** Write `textarea: reset` for the full reset test with omitted, empty and distinct defaults.
- [ ] **5.Race** Write `textarea: reset race` with the same literal values and outcomes as the race test. For the newer-edit case set `node.setSelectionRange(8, 8)` in the one-shot keydown listener immediately after reset. Use `key('Backspace', 'Backspace', 8)` and require trusted `input` to `'Origina'` before the checkpoint.
- [ ] **5.SSR** Write `textarea: early edit`. Check escaped text with leading newline, `<&` and literal `</textarea>`, no literal value/defaultValue attribute, defaults-only and empty states. Reset an early edit before hydration to serialized Edited. On separate loads with bound `'Edited'` and default `'Original'` test untouched, early clear to `''` and early edit to `'Changed'` with backward selection 1–3. After `window.__hydrateNow()` require respective live DOM and model `'Edited'`, `''` and `'Changed'` without replay, replacement, lost selection or focus. All three must expose native default `'Original'` and restore it and the binding on reset. Compare fresh client mount with the untouched case.
- [ ] **5.Types** Accept packed strings, empty default, actual string binding, native constraints and all callback/attachment targets. Reject numeric, array, null and object values or defaults, children, `defaultvalue`, wrong-model binding and `bind:defaultValue`.
- [ ] **5.Bundle** Define `textarea-only` with plain text and a scoped `textarea` rule. Narrow Input's current bare `::placeholder` pattern to a scoped input placeholder selector. Verify each rule independently in emitted CSS.
- [ ] **5.RED** Run `npm run test:components`. Expect Vite to reject the missing `Textarea` export from `src/lib/index.ts` before implementation.
- [ ] **5.Render** Implement `TextareaProps` in `src/lib/Textarea.svelte` with `value = $bindable()`, `defaultValue` and remaining native attributes. Render one textarea. Capture `initialText = value ?? defaultValue ?? ''` once with `untrack`. Use an explicit textarea `value={typeof document === 'undefined' ? serializedText : undefined}` with `value` and `defaultValue` excluded from rest. Let Svelte escape `serializedText`, the LF-normalized initial text with an extra leading LF only when it starts with LF. Preserve `rows`, `cols`, `wrap`, `placeholder`, `minlength`, `maxlength`, `readonly`, `dirname` and other native props.
- [ ] **5.Sync** In `{@attach attachTextarea}` use the same untracked initialization on fresh and hydrated nodes. Save selectionStart, selectionEnd and selectionDirection. Set `node.defaultValue = initialText` before reading `node.value`. This repopulates a pristine control after SSR child removal and preserves dirty text, even a user-cleared empty string. Save this live value, install the frozen reset baseline in `node.defaultValue`, and restore `node.value` only if it changed. Restore the selection via `setSelectionRange` if disturbed, without moving focus. Adopt the live text into a defined binding before enabling the reset procedure or changed-input writes.
- [ ] **5.Input** Reflect native input through `value` and forward each original callback unchanged. Avoid redundant DOM writes during composition.
- [ ] **5.CSS** Apply the field CSS to `textarea` including muted readonly and `muted-foreground` on `::placeholder`. Preserve selection and resizing.
- [ ] **5.Export** Add `export { default as Textarea } from './Textarea.svelte'` to `src/lib/index.ts`.
- [ ] **5.Browser** Run `npm run test:components`. Expect exit 0, all Textarea cases and prior cases passing, no page errors.
- [ ] **5.Docs** Write `## Textarea` with a runnable labeled multiline editor, binding, distinct reset default, native defaults, submission, clear/reset, readonly and disabled variants. Explain text-only values, composition timing, length and invalid states, external owner, early reset versus hydrated reset, frozen defaults, reset races and actual IME limits. Require the example in the packed consumer.
- [ ] **5.Verify** Run the direct verification sequence above. Confirm the Textarea declaration, SSR cases, themes, accepted and rejected consumers, bundle assertions and documented examples all pass.
- [ ] **5.Stage** Stage `git add -- src/lib/Textarea.svelte src/lib/index.ts tests/components/App.svelte tests/components.mjs tests/ssr/App.svelte tests/ssr.mjs tests/package-consumer.mjs tests/bundle.mjs docs/components.md`.
- [ ] **5.Review** Review `git diff --cached --check && git diff --cached`. Require a clean check and only this component's change.
- [ ] **5.Commit** Run `git commit -m "feat(textarea): add native Textarea" -m "Refs #26"`.
- [ ] **5.Forms** Run `npm run check && npm run build && npm run test:components && npm run test:ssr && npm run test:theme && npm run test:package && npm run test:bundle` on the two-commit #26 head. Require exit 0, all `4` and `5` assertions, separate guide sections and commits, unchanged runtime dependencies and passing Input, RadioGroup and Checkbox regressions. Inspect `git log -2 --stat` and `git diff origin/release_v0.3.0...HEAD -- package.json package-lock.json docs/components.md`.

### Task 6: Integrate the five exports (#27)

**Files:**
- Create `tests/ssr/NativeFlow.svelte`. Modify `tests/ssr/App.svelte` and `docs/verification.md`.
- Modify and test `tests/ssr.mjs`, `tests/package-consumer.mjs`, `tests/package-clean.mjs` and `tests/bundle.mjs`. Reuse `tests/components.mjs`, `tests/theme.mjs`, `tests/ensure-fresh-dist.mjs` and `tests/release-policy.test.mjs` unchanged.

**Interfaces:**
- Consume Tasks 1–5 exports, local types via `ComponentProps`, all seven previous exports, `@saku0512/svlix/styles.css`, `window.__hydrateNow`, `ensureFreshDist(root)`, `analyzeSvelixModules(buildResult)`, `measureBytes(text)` and the audited package file list.
- Produce fixture-only `NativeFlow` with no props. Use `flow-review`, `flow-away`, `flow-dialog`, `flow-form`, `flow-topic`, `flow-notes`, `flow-more`, `flow-help-button`, `flow-help`, `flow-help-hide`, `flow-help-hide-count`, `flow-veto`, `flow-cancel`, `flow-cancel-count`, `flow-reset`, `flow-save`, `flow-result`, `flow-native-topic` and `flow-native-notes`. Place the focusable `flow-away` immediately after the Review invoker and before the dialog. Place `flow-veto` and `flow-cancel-count` immediately before the autofocus `flow-cancel` inside the form, and place `flow-help-hide` plus `flow-help-hide-count` inside `flow-help`. Task 7 reuses the same flow and measured matrix.
- In `tests/package-consumer.mjs` retain paired `SVELIX_PACKAGE_TARBALL` and `SVELIX_PACKAGE_METADATA`. New test-only `SVELIX_CONSUMER_OUT` copies the locked consumer production output to a caller-provided empty directory for cross-engine review. No new product API, dependency or npm script.

#### Composed browser and SSR evidence

- [ ] **6.FlowTest** Write `integration: native review form` in `tests/ssr.mjs`. Require all five elements in deterministic markup and snapshots, then exercise the following flow after hydration with trusted CDP input. Assert retained identity including nested controls, stable labels and no diagnostics.
- [ ] **6.FlowRed** Run `npm run test:ssr`. Expect missing `flow-dialog` in server markup.
- [ ] **6.Fixture** Render `NativeFlow` outside `ssr-form` in `tests/ssr/App.svelte`. In the new fixture use only public package and stylesheet imports. The Review button invokes the named “Review request” Dialog, followed immediately by the focusable outside sentinel `flow-away`. Its `method="dialog"` form contains labeled Topic Select (`name="topic"`, `basic`/`pro`, bound initially `pro`, default `basic`), bound “More” Disclosure with labeled Notes Textarea (`name="notes"`, required, bound initially Edited, default Original), auto help Popover with visible Help invoker and `flow-help-hide` as its explicit hide button, Reset and Save (`value="save"`). The hide action increments numeric output `flow-help-hide-count`, calls the native hide method once and returns focus to `flow-help-button`. Add labeled checkbox `flow-veto`, numeric output `flow-cancel-count` and autofocus Cancel button `flow-cancel`; every native cancel request increments the count before `oncancel` reads the checkbox and optionally vetoes it. Include unbound `name="native-topic"` Select and `name="native-notes"` Textarea with defaults `basic` and `Original` for comparison. Show typed models, submitted entries and close result in `flow-result`. Include explicit method buttons for platforms lacking declarative invocation.
- [ ] **6.Keyboard** Implement the flow assertions by the stable IDs above. Enter on Review opens modal with safe focus and proves `flow-away` cannot receive focus while modal. Space on More reveals Notes, then Tab/Shift+Tab traverse controls. Open Help, activate `flow-help-hide`, require `flow-help-hide-count` to change exactly from 0 to 1, require the panel hidden and active focus on `flow-help-button`; reopen Help and require Escape to hide it without incrementing the count while the dialog stays modal. Change both bound and native controls. Collapse More and verify retained form entries. Reset restores native defaults and bound Basic/Original. Check `flow-veto`, send a trusted Tab to `flow-cancel` and assert it is the active element before issuing one native cancel request. Require `flow-cancel-count` to change from 0 to 1, the dialog to remain open and focus to remain on `flow-cancel`. Uncheck it, dismiss with Escape, require the count to become 2, the dialog to close and focus to return to `flow-review`. Reopen, edit again and submit. Assert entries, `returnValue === 'save'`, unchanged cancel count and returned focus.
- [ ] **6.AX** Use `Accessibility.enable` and `Accessibility.getFullAXTree` with backend DOM IDs to verify dialog name/modal, Summary name/expanded transition, Help button and hidden/exposed help text, labeled Topic combobox and multiline Notes textbox, required/invalid changes on Notes. Use the existing direct `tests/components.mjs` cases for disabled/readonly states. Check the neutral popover has no added widget role.
- [ ] **6.Theme** Extend the flow with dark ancestry and nested light restoration. Verify actual component computed backgrounds, borders and custom token/class overrides, top-layer ancestry and backdrop, keyboard rings, hidden/shown transitions and untouched plain siblings. Repeat with forced colors and reduced motion, restoring media in `finally`.
- [ ] **6.Hydration** Run `npm run test:ssr`. Require every component retained and interactive after hydration, all early scenarios passing and empty diagnostics.
- [ ] **6.Access** Run `npm run test:components && npm run test:ssr`. Require the direct and composed keyboard, AX and form assertions to pass.
- [ ] **6.Styles** Run `npm run test:theme && npm run test:components && npm run test:ssr`. Require all theme passes, nested scopes, isolation, visible keyboard focus and forced-colors checks.
- [ ] **6.FlowStage** Stage `git add -- tests/ssr/NativeFlow.svelte tests/ssr/App.svelte tests/ssr.mjs`.
- [ ] **6.FlowReview** Run `npm run check && npm run build && git diff --cached --check && git diff --cached`. Require clean checks and only the composed evidence.
- [ ] **6.FlowCommit** Run `git commit -m "test(ssr): verify the composed native review form" -m "Refs #27"`.

#### Packed consumers and independent browser

- [ ] **6.PackTest** Write `consumer: peer matrix`. Assert completed consumer runs match the unique set of `5.59.0` and `package-lock.json`'s `packages['node_modules/svelte'].version` (currently `5.59.2`). Verify all twelve named imports, CSS resolution, no runtime dependencies and actual installed versions.
- [ ] **6.PackRed** Run `npm run test:package`. Expect only the minimum peer in the completed set.
- [ ] **6.PackMatrix** Run the existing packed consumer in separate temporary directories for both versions from one archive. Use exact installed Svelte, pinned lockfile versions of TypeScript, svelte-check, Vite and @sveltejs/vite-plugin-svelte as fixture tooling. Invoke local `tsc -p .`, `svelte-check --workspace . --tsconfig ./tsconfig.json --output machine` and local `vite build --outDir output` with a temporary `vite.config.js` enabling `svelte()` in each fixture. Check compiler, types and runtime resolve there. Keep `finally` cleanup and both supplied-archive variables.
- [ ] **6.PackCases** Copy `NativeFlow.svelte` into each fixture and mount it with the existing consumer. Mount the manual Popover and grouped Disclosure examples alongside a separate whitespace-only Disclosure and native details pair, plus `size={1.5}` and `size={2.5}` unbound and one-way Select comparisons. Keep IDs unique.
- [ ] **6.Diagnostics** Run Tasks 1–5's positive examples and invalid prop and binding matrices in each fixture. Require each expected diagnostic at its intended site, unused expected-error directives to fail, and zero unrelated errors. Cover typed attachments, snippets, callback targets, `bind:open` on Disclosure only, `bind:value` with string, nullable list, string array and textarea string. Verify the new component declarations preserve the exact binding keys.
- [ ] **6.Output** In `tests/package-consumer.mjs` copy the locked consumer's generated `output/` before cleanup only when `SVELIX_CONSUMER_OUT` is set.
- [ ] **6.Clean** In `tests/package-clean.mjs` copy `README.md`, `CHANGELOG.md` and `LICENSE` into the clean library with package inputs. After the two equal recursive dist hash checks and before replacing the barrel with Probe, pack the real build using `npm pack --json --ignore-scripts` in a temporary archive directory. From the repository root invoke `npm run test:package` with the exact tarball and JSON pair. Preserve the independent Probe check and cleanup.
- [ ] **6.Consumer** Run `npm run test:package && npm_config_cache=/workspace/.svelix-npm npm run test:package:clean`. Expect both real Svelte versions, each valid/invalid case, all examples, repeat-build hashes, the unchanged Probe and Vite builds to pass.
- [ ] **6.Serve** Run the following from the checked-out candidate. Require a populated locked consumer, then leave the foreground server running during independent checks.

```bash
out=$(mktemp -d)
SVELIX_CONSUMER_OUT="$out" npm run test:package
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$out"
```

- [ ] **6.Engines** In Google Chrome and Firefox (or WebKit) open `http://127.0.0.1:4173/`. Repeat 6.Keyboard by pointer and keyboard using `flow-away`, `flow-veto`, `flow-cancel-count`, `flow-help-hide` and `flow-help-hide-count` as the stable observations, including the exact counter and focus outcomes. Check auto light dismissal and the explicit hide path. Test a whitespace-only native details pair first to determine grouping support. In a supporting engine require the corresponding packaged Svelix sibling to close and its binding to update false; in an incapable engine require both packaged members to remain open and independently operable with no emulation. Compare native and bound form payloads, validation and reset. Record `google-chrome --version`, `firefox --version` or exact WebKit build, OS, date, source SHA, engine, methods, invoker features, `closedby`, `requestClose`, event support, grouping, size handling, results and limitations. Enumerate actual feature gaps and exercise documented alternatives. Require two real engines. Chromium alone is insufficient. Stop the server after review.
- [ ] **6.Record** Write `## Native interaction matrix` in `docs/verification.md` with the commands, URL, exact observed results, automated versus manual scope, versioned feature gaps, untested browsers, real AT, physical IME, picker, zoom and OS contrast limits. Include paired package checks, the clean-build distinction and actual CI scope.
- [ ] **6.PackStage** Stage `git add -- tests/package-consumer.mjs tests/package-clean.mjs docs/verification.md`.
- [ ] **6.PackReview** Run `npm run check && npm run build && git diff --cached --check && git diff --cached`. Check both consumer versions and reproducible instructions against the observed runs.
- [ ] **6.PackCommit** Run `git commit -m "test(package): qualify the native consumer across Svelte versions" -m "Refs #27"`.

#### Production elimination

- [ ] **6.SizeTest** Add `bundle: independent elimination` to `tests/bundle.mjs`. Require results for `without-dialog`, `without-popover`, `without-disclosure`, `without-select` and `without-textarea` alongside `styles-only`, all five single imports, v0.2 subsets and `all-components`.
- [ ] **6.SizeRed** Run `npm run test:bundle`. Expect absent `without-dialog`.
- [ ] **6.SizeCases** Build each new scenario from the twelve-component fixture omitting just the named import and instance. Require the other eleven JS and style modules and RadioGroup context. Reject the omitted module, style virtual module and emitted selector. Retain shared tokens, no global body reset and existing partial-size comparisons. Print raw/gzip/Brotli bytes separately for JS and CSS via `measureBytes`.
- [ ] **6.Sizes** Run `npm run test:bundle`. Require exact retention and elimination, all scenarios and nonempty size reports. Save the full table and build versions as whole-consumer totals including the Svelte runtime.
- [ ] **6.SizeStage** Stage `git add -- tests/bundle.mjs`.
- [ ] **6.SizeReview** Review `npm run check && npm run build && git diff --cached --check && git diff --cached` for a clean build, whitespace and complete output assertions.
- [ ] **6.SizeCommit** Run `git commit -m "test(bundle): verify independent native component elimination" -m "Refs #27"`.
- [ ] **6.Verify** Run `npm run check && npm run build && CI=true XDG_CONFIG_HOME=/tmp/svelix-chromium-config npm test && npm_config_cache=/workspace/.svelix-npm npm run test:package:clean && git diff --check origin/release_v0.3.0...HEAD` on the final #27 revision. Require exit 0 for all suites and real nonzero assertion coverage.
- [ ] **6.Matrix** Repeat 6.Serve–6.Engines on this revision and verify 6.Record still matches.

### Task 7: Prepare the release candidate (#28 and #22)

**Files:**
- Modify `package.json`, `package-lock.json`, `tests/package-consumer.mjs`, `README.md`, `docs/README.md`, `docs/components.md`, `docs/theming.md`, `docs/accessibility.md`, `docs/compatibility.md`, `docs/verification.md`, `docs/releasing.md` and `CHANGELOG.md`. Create `docs/releases/v0.3.0.md`.
- Test `tests/package-consumer.mjs` and all Task 6 suites. Review `src/lib/index.ts`, `src/lib/styles.css`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/release-policy.mjs`, `tests/release-policy.test.mjs` and `.github/PULL_REQUEST_TEMPLATE.md` unchanged.

**Interfaces:**
- Consume the integrated #23–#27 APIs, browser matrix, consumer diagnostics, full size table and release workflow's exact-archive variables.
- Produce the `@saku0512/svlix@0.3.0` candidate, intended tag name `v0.3.0`, `saku0512-svlix-0.3.0.tgz` for local verification, `docs/releases/v0.3.0.md` and evidence for the work PR and release PR. No release execution.

- [ ] **7.Base** Confirm reviewed #23–#27 changes integrated in `origin/release_v0.3.0`. Compare `git log --oneline origin/main..origin/release_v0.3.0` to the component and integration evidence and `git ls-remote --tags origin` to existing immutable tags. Preserve prior package versions, notes and tags.

#### Public guidance

- [ ] **7.Guide** Under `docs/components.md` add a five-component navigation list and cross-reference modal isolation versus contextual help, explicit names, external form ownership, error discovery and native resets. Check all new examples against the public barrel. Preserve old examples.
- [ ] **7.Themes** Extend `docs/theming.md` Tokens, Component-level overrides and Theme verification for overlay placement and backdrop, summary focus, field invalid/disabled/readonly styles, nested themes and the difference between token and mounted-component checks.
- [ ] **7.Accessibility** Update Automated coverage and Manual and cross-environment checks in `docs/accessibility.md`. Include keyboard paths, focus restoration, AX roles, names and states, discoverable hidden form errors and explicit untested screen readers, zoom, IME and OS high contrast. No WCAG claim.
- [ ] **7.GuideStage** Stage `git add -- docs/components.md docs/theming.md docs/accessibility.md`.
- [ ] **7.GuideCheck** Run `npm run check && npm run build && npm run test:components && npm run test:theme && npm run test:package`. Require exit 0, all new examples compiled and keyboard, accessibility and style claims matching the fixtures.
- [ ] **7.GuideReview** Review `git diff --cached --check && git diff --cached` for just the three guidance files, working links and supported claims.
- [ ] **7.GuideCommit** Run `git commit -m "docs(components): explain native interactions and accessibility" -m "Refs #28"`.

#### Verified compatibility

- [ ] **7.Compatibility** Replace `docs/compatibility.md`'s current scope with `## Verified scope for v0.3.0`. Transfer exact OS, engines, versions, test paths and unsupported outcomes from 6.Record. Separate Svelte peer/type/build coverage from runtime observations. Identify missing native foundations, invokers, grouping and `:user-invalid` separately. Never extrapolate to Safari, mobile or AT.
- [ ] **7.Verification** In `docs/verification.md` check the `Native interaction matrix` against 6.Matrix and document the final #27 scenario list, versioned consumer commands and repeat-build scope under `Individual checks`. Leave the release-notes link for the version commit.
- [ ] **7.EvidenceStage** Stage `git add -- docs/compatibility.md docs/verification.md`.
- [ ] **7.EvidenceCheck** Run `npm run check && npm run build && npm run test:ssr && npm run test:bundle && npm_config_cache=/workspace/.svelix-npm npm run test:package:clean`. Require exit 0 and agreement with 6.Record, 6.Sizes and the documented scope.
- [ ] **7.EvidenceReview** Review `git diff --cached --check && git diff --cached` for accurate measured scope in only these two files.
- [ ] **7.EvidenceCommit** Run `git commit -m "docs(compatibility): record native qualification scope" -m "Refs #28"`.

#### Candidate metadata and release notes

- [ ] **7.VersionTest** In `tests/package-consumer.mjs` change both `pack.version` and `installedSvelix.version` assertions to `'0.3.0'` under `consumer: release version`. Require the same package name and stable version in both lockfile root entries.
- [ ] **7.RED** Run `npm run test:package`. Expect actual version 0.2.0 against expected 0.3.0.
- [ ] **7.Version** Run `npm version 0.3.0 --no-git-tag-version --ignore-scripts`. Keep only the package version, lockfile top-level version and `packages[""].version` updates. No dependency churn.
- [ ] **7.Metadata** Run `npm run build && npm run test:package`. Require 0.3.0 in all assertions and both peer builds passing. Inspect `git diff -- package.json package-lock.json` for only those version changes.
- [ ] **7.Start** Revise README introduction, Components, Compatibility and Changelog and releases for the candidate. List each native foundation, preserve scoped installation, shared CSS and roadmap links, and use absolute repository links for unpacked docs.
- [ ] **7.Index** Link the new notes in `docs/README.md` without removing earlier releases.
- [ ] **7.ReleaseGuide** Link v0.3.0 notes from `docs/verification.md` and `docs/releasing.md`. Distinguish prior bootstrap history from normal guarded release mode. Preserve current verification commands and separate release authorization.
- [ ] **7.Log** Prepend `## [0.3.0]` with Added and Compatibility in `CHANGELOG.md`. State five additive exports, any evidenced Button typing change, unchanged peer/CSS setup, native requirements and remaining limits. Leave prior entries intact.
- [ ] **7.Notes** Create `# Svelix v0.3.0` and the exact prefix `> Draft GitHub Release notes.` in `docs/releases/v0.3.0.md`. Include Install, Included components, Compatibility and accessibility, Verification and publication, and exactly `## Package and release checklist` for workflow extraction. Use measured versions, tested paths, all scenario JS/CSS byte triples, archive allowlist, known gaps and outstanding manual checks. Record measured source revision with its scope. Reserve the final self-referential candidate SHA and digest for PR evidence. Keep post-merge boxes unchecked.
- [ ] **7.Policy** Run `npm run test:release`. Require all registry, stable ordering, staging, downgrade, provenance and exact-integrity rerun tests to pass.
- [ ] **7.Workflow** Inspect the workflow's `prepare`, `verify` and `release` jobs for main ancestry, matching name/version/notes, Node.js 24, npm 11.15.0+, protected npm environment, provenance and immutable tag behavior.
- [ ] **7.Preview** Preview `awk '/^> Draft GitHub Release notes\./ { next } /^## Package and release checklist$/ { exit } { print }' docs/releases/v0.3.0.md` and confirm all public evidence appears without the draft line or checklist.
- [ ] **7.Docs** Run `npm run test:package && git diff --check`. Require all new runnable examples compiled and packed links resolving. Confirm the five API headings, naming duties and modal distinction against the guide.
- [ ] **7.Links** Review `grep -nF '](' README.md CHANGELOG.md docs/*.md docs/releases/v0.3.0.md` and resolve each changed link and anchor against the proposed files, including repository main links targeting future files. Compare headings, versions, examples, claims and matrix to Tasks 1–6. There is no v0.3 site build script.
- [ ] **7.Stage** Stage `git add -- package.json package-lock.json tests/package-consumer.mjs README.md docs/README.md docs/verification.md docs/releasing.md CHANGELOG.md docs/releases/v0.3.0.md`.
- [ ] **7.CandidateCheck** Run `npm run check && npm run build && npm run test:package && npm run test:release`. Require exit 0 with final version assertions, archive allowlist, examples and notes links checked.
- [ ] **7.Review** Review `git diff --cached --check && git diff --cached`. Require clean checks, consistent `0.3.0` and intended `v0.3.0`, no unmeasured claims, unrelated files or workflow changes.
- [ ] **7.Commit** Run `git commit -m "chore(release): prepare Svelix v0.3.0" -m "Refs #28"`.

#### Exact revision gates

Run these checks first on the final #28 work head against `origin/release_v0.3.0`, then again on the integrated `release_v0.3.0` head against `origin/main` before proposing the release PR. Repeat after any revision. Do not transfer a result from an earlier head.

- [ ] **7.Revision** Record `git rev-parse HEAD`, `git status --porcelain`, `node --version` and `npm --version`. Require a clean worktree. Set `base=origin/release_v0.3.0` for #28 or `base=origin/main` for #22. Inspect `git diff "$base"...HEAD` and require `git diff --check "$base"...HEAD` to pass across all paths, including docs and lockfile.
- [ ] **7.Gates** Run this entire sequence on the exact proposed release revision. Every command must exit 0. Capture each result, suite counts and named scenarios, browser versions, warning/error output, complete bundle table, repeat-build result and audit. Require zero diagnostics and nonzero executed tests. Any failure or unavailable check blocks the PR.

```bash
npm ci
npm run check
npm run build
CI=true XDG_CONFIG_HOME=/tmp/svelix-chromium-config npm test
npm_config_cache=/workspace/.svelix-npm npm run test:package:clean
npm audit --audit-level=low
git diff --check
```

- [ ] **7.Archive** Verify a real archive and its installed consumer from the same revision. Require exit 0 and record pack metadata, paths, bytes, npm integrity, shasum and SHA-256. Confirm the 23 existing files plus the five `.svelte` and five `.svelte.d.ts` files (33 total), only `.` and `./styles.css` export paths, matching index types, no tests, internal planning documents, source tree, secrets or new dependencies. Inspect all twelve exports and installed CSS using both peer versions.

```bash
archive=$(mktemp -d)
npm pack --json --ignore-scripts --pack-destination "$archive" > "$archive/npm-pack.json"
tar -tzf "$archive/saku0512-svlix-0.3.0.tgz"
sha256sum "$archive/saku0512-svlix-0.3.0.tgz"
cat "$archive/npm-pack.json"
SVELIX_PACKAGE_METADATA="$archive/npm-pack.json" SVELIX_PACKAGE_TARBALL="$archive/saku0512-svlix-0.3.0.tgz" npm run test:package
```

- [ ] **7.Measurements** Repeat 6.Serve–6.Engines after `export SVELIX_PACKAGE_METADATA="$archive/npm-pack.json" SVELIX_PACKAGE_TARBALL="$archive/saku0512-svlix-0.3.0.tgz"` in a subshell so later checks cannot reuse an older archive. Compare the observed versions, interaction paths, compatibility limits and 7.Gates results to the notes, guides and changelog. Correct discrepancies and rerun the exact revision gates before submission.
- [ ] **7.Evidence** Refresh #22–#28 bodies and comments. Map the complete diff and every applicable row below to final SHA, scenario, result and recorded limitation in the PR template. Verify #28 before its work PR, then all six children and parent on the integrated release head before the release PR. Require passing available branch checks, `git status --porcelain` empty, and no unchecked pre-PR requirements. Report a concrete blocker if any are missing.
- [ ] **7.CI** Once the authorized release PR exists, verify `gh pr view release_v0.3.0 --repo Saku0512/Svelix --json baseRefName,headRefOid,statusCheckRollup` and `gh pr checks release_v0.3.0 --repo Saku0512/Svelix --watch`. Require base `main`, the exact qualified head SHA, successful GitHub CI `Check, Build, and Test` on that final PR head and required review before merge. Recheck after any change.
- [ ] **7.Boundary** Leave release execution outstanding. Only after approved merge and separate explicit maintainer authorization may the guarded Release workflow tag, publish npm or create a GitHub Release. Subsequent verification must observe the immutable `v0.3.0` tag on intended `main`, exact `@saku0512/svlix@0.3.0` archive digest matching the workflow's verified artifact, npm `latest`, provenance and the GitHub Release. Do not perform or report those actions here.

## Acceptance evidence map

Numbers follow the issue checklists in order. The number before the dot identifies the owning task. Each row has one verification step, including the combined #26 verification after both independent commits. All rows remain pending at planning time.

| Issue | Criterion and required observation | Verification step |
| --- | --- | --- |
| #22 | 1. All six children #23–#28 verified on the integrated branch | 7.Evidence |
| #22 | 2. Five documented typed exports and all seven prior imports remain usable | 7.Archive |
| #22 | 3. Exact proposed revision and seven successful release commands | 7.Gates |
| #22 | 4. Archive, in-place hydration, keyboard, AX, theme scopes and production elimination reproduced | 7.Measurements |
| #22 | 5. README, API guide, compatibility, changelog and release notes match observed limits | 7.Measurements |
| #22 | Merge gate. Successful GitHub CI on final release PR head | 7.CI |
| #22 | Post-merge only. Authorization, immutable tag, package, latest and GitHub Release | 7.Boundary |
| #23 | 1. Modal isolation, cancellation, close, dialog submission and focus | 1.Browser |
| #23 | 2. Closed/modeless SSR and early modal hydration | 1.Verify |
| #23 | 3. Attribute, native event, invoker, packed type and Button regression cases | 1.Verify |
| #23 | 4. Scoped theme, backdrop, focus and forced colors | 1.Browser |
| #23 | 5. Runnable named modal and modeless guide examples | 1.Verify |
| #23 | 6. Check, build and component suite on final change | 1.Verify |
| #24 | 1. Auto invocation and dismissal versus manual behavior | 2.Browser |
| #24 | 2. Multiple invokers and surfaces, keyboard, focus and event timing | 2.Browser |
| #24 | 3. In-place hydration, typed handlers and scoped theme overrides | 2.Verify |
| #24 | 4. Guide examples, modes, labeling and browser scope | 2.Verify |
| #24 | 5. Check, build and component suite on final change | 2.Verify |
| #25 | 1. Native summary activation, name and expanded state | 3.Browser |
| #25 | 2. Exact names, independent and exclusive groups, initial/reactive state | 3.Browser |
| #25 | 3. Attributes, callback targets, bindings, stable SSR state and hydration | 3.Verify |
| #25 | 4. Scoped styles, marker, visible focus and direct composition | 3.Browser |
| #25 | 5. Runnable independent and exclusive guide examples and trade-offs | 3.Verify |
| #25 | 6. Check, build and component suite on final change | 3.Verify |
| #26 | 1. Both controls' documented value modes, submission, ownership and reset race outcomes | 5.Forms |
| #26 | 2. Both scope tests, keyboard, disabled, readonly, labels, validation and accessible names | 5.Forms |
| #26 | 3. Both controls' SSR, declarations, actual bindings, themes and consumer overrides | 5.Forms |
| #26 | 4. Manifest and lockfile show no new required runtime dependency | 5.Forms |
| #26 | 5. Separate runnable references and atomic commits | 5.Forms |
| #26 | 6. Check, build and component suite on combined issue head | 5.Forms |
| #27 | 1. Real clean archive, CSS, all exports, positive and negative consumers on both versions | 6.Consumer |
| #27 | 2. All five hydrate in place and work afterward | 6.Hydration |
| #27 | 3. Keyboard, focus, AX roles/names/states, labels and forms | 6.Access |
| #27 | 4. Nested scopes, isolation, visible focus and forced colors | 6.Styles |
| #27 | 5. Independent JS/CSS elimination and whole-consumer raw/gzip/Brotli measurements | 6.Sizes |
| #27 | 6. Recorded engine/version matrix and unverified browser/AT boundaries | 6.Matrix |
| #27 | 7. Final suite, type check, build and clean consumer | 6.Verify |
| #28 | 1. All five references and examples, modal versus popover behavior and consumer labeling | 7.Docs |
| #28 | 2. Version, tag name, docs and notes alignment, earlier release history preserved | 7.Review |
| #28 | 3. Reviewed allowlist, installed exports, types and CSS | 7.Archive |
| #28 | 4. Measured scope and remaining browser and AT limits in notes | 7.Measurements |
| #28 | 5. Seven final commands successful or concrete blocker before PR | 7.Gates |
| #28 | Post-merge only. Authorized guarded publication and independent digest, tag, latest and GitHub Release checks | 7.Boundary |
