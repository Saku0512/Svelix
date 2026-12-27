# Svelix v0.3.0 Select and Textarea design

**Status** — Proposed, awaiting maintainer approval before implementation planning.
Applies to [#26](https://github.com/Saku0512/Svelix/issues/26) under [#22](https://github.com/Saku0512/Svelix/issues/22) and the [approved v1 design](2026-12-27-svelix-v1-roadmap-design.md).

## Intent and goals

A form needs a native choice control and a multiline editor alongside Input, Checkbox and RadioGroup. Both must work with ordinary forms, application state and Svelte bindings. The displayed value, the value restored on reset and the submitted data must each be predictable.

## Approaches considered and non-goals

An options array and a custom listbox duplicate HTML composition and keyboard behavior. Svelte permits arbitrary option values, but object identity does not survive HTML submission. An unrestricted value union also permits an array for a single select. Using children for textarea content creates a second source of truth alongside `value`.

**Selected approach** — Use one native [select](https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element) with ordinary option markup and one native [textarea](https://html.spec.whatwg.org/multipage/form-elements.html#the-textarea-element) with string props. Use strings for form values and reserve `null` for a larger single list with no selection. Distinguish selection modes in TypeScript and keep reset defaults separate from live edits. No combobox, virtualized list, option component, hidden mirror input, auto-resize behavior, form framework or validation policy.

## Public API proposal

Add two independent named exports, `Select` and `Textarea`, to `@saku0512/svlix`. The declarations have shapes `Component<SelectProps, {}, 'value'>` and `Component<TextareaProps, {}, 'value'>`. Keep the types local, available through `ComponentProps<typeof Select>` and `ComponentProps<typeof Textarea>` from `svelte`.

```ts
import type { HTMLSelectAttributes, HTMLTextareaAttributes } from 'svelte/elements'

type ValueKeys =
  | 'value' | 'defaultValue' | 'defaultvalue'
  | `bind:${string}` | `on:${string}`

type SelectProps = Omit<HTMLSelectAttributes, ValueKeys | 'multiple'> & (
  | { multiple?: false | null, value?: string, defaultValue?: string }
  | { multiple?: false | null, size: number, value?: string | null, defaultValue?: string | null }
  | { multiple: true, value?: string[], defaultValue?: string[] }
)

type TextareaProps = Omit<HTMLTextareaAttributes, ValueKeys | 'children'> & {
  value?: string
  defaultValue?: string
}
```

Only `value` is bindable. `value` and `defaultValue` both default to absent. Use the exact spelling `defaultValue`. No lowercase alias, `bind:defaultValue`, numeric or object value. The union requires a known selection mode. Use distinct Svelte branches to switch between compact, larger single and multiple modes so each receives the correct model and a fresh reset baseline.

Forward the native `size` attribute even when its value is invalid. Do not round, clamp or substitute a fallback. For a single select, distinguish the forwarded attribute from the [native display size](https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-size) the browser derives from it.

- **Unbound** usage preserves native selection and deselection for every forwarded size. With one-way string `value` or `defaultValue`, apply the matching option as usual. A user can leave the DOM with no selection wherever the browser allows it. This requires no write to the parent. Read `selectedIndex` in the native callback.
- **Two-way** `bind:value` requires the parent model to represent every possible native selection. Only a compact single select with display size one supports a string-only binding. A **larger single list** requires an explicit `size` that serializes as a valid positive HTML integer and yields a display size greater than one. Only this mode permits nullable `value` and `defaultValue` and its binding must accept `string | null`.
- Any other single-select configuration is outside the binding contract. In particular, an invalid `size` that yields a display size above one supports neither string-only nor nullable binding. Keep the chosen mode valid through SSR, hydration, user edits and reset. TypeScript requires a numeric size for nullable values but cannot verify the browser's interpretation or distinguish a one-way string prop from a string binding.

| Single-select `size` | Native interpretation | Supported `bind:value` model |
| --- | --- | --- |
| Omitted, `undefined`, `null` or `size={1}` | Display size one | `string` |
| `size={2}` or `size={3}` | Valid larger list | `string \| null` |
| `size={1.5}` | Invalid integer, parsed prefix gives display size one | `string` while compact |
| `size={2.5}` | Invalid integer, parsed prefix gives display size two and permits deselection | No binding |
| `size={0}`, `size={-1}`, `size={NaN}` or `size={Infinity}` | Invalid positive HTML integers | `string` only if native display size is one, otherwise no binding |

Forward the remaining native attributes, Svelte 5 callback props and attachments to the respective control. This includes `id`, `class`, `style`, `name`, `form`, `autocomplete`, `autofocus`, `required`, `disabled`, ARIA and data attributes. No generated names or IDs. Omitted native attributes retain browser defaults. With no explicit flags the controls are enabled, optional and editable.

## State ownership and reset

| Usage | Live value | Effect of user edits and reset |
| --- | --- | --- |
| Uncontrolled, omit `value` or pass `undefined` without binding | Browser-owned. Start from `defaultValue` when given, otherwise use native defaults below. | The DOM changes without a parent write. Preserve changes across unrelated renders. |
| One-way, supply a defined `value` | Apply it initially and on changed parent input. | Edits and reset remain visible until the next changed input. A constant prop neither locks the field nor writes back. |
| Controlled with `bind:value={field}` | Initialize the parent to a defined value of the correct shape. Parent changes update the control. | Reflect user changes and successful reset in the parent. Use `''` for empty text or an explicit empty-valued option, `null` for no selection in a larger single list and `[]` for no multiple selection. |

Keep bound values defined throughout. Switching an unbound prop to `undefined` releases the current live value to the browser. Supplying a new defined value resumes one-way updates. There is no separate controlled flag.

At initial render capture **one reset baseline** per instance. An explicit `defaultValue` wins, including `''`, `null` for a larger single list or `[]`. Otherwise use the initial defined `value`. When both are absent, follow the native defaults below. Copy array contents when capturing them. Live edits, later `value` assignments and later `defaultValue` changes never retarget that snapshot. Remount to establish a new prop baseline.

Where both props are given, show `value` initially and restore `defaultValue` on reset. For example, a bound draft of `'Edited'` with `defaultValue="Original"` displays the draft until reset. A successful reset returns both the field and its binding to `'Original'`.

Honor native reset-button activation and `form.reset()` on the control's actual form owner, including external ownership via `form`. After a successful reset and synchronization, DOM, binding and form data must agree under the submission rules below. The reset event itself occurs before the default action. Do not depend on synchronous parent updates inside it. Canceled resets and synthetic reset events do nothing. Repeated resets must preserve the baseline. Never overwrite another form's state or update an unmounted control. Do not patch browser methods or synthesize input or change events.

A user edit after the native reset or a later parent change observable through Svelte takes precedence over pending reset synchronization. An assignment Svelte suppresses because the parent still holds that value leaves the reset in effect. The following outcomes assume the binding still holds `'Edited'` immediately after `form.reset()` and the baseline is `'Original'`.

| Parent action before synchronization | Settled DOM and binding |
| --- | --- |
| Change the field to `'Revised'` | `'Revised'` |
| Reassign `'Edited'` with no observable change, or make no assignment | `'Original'` |

Once the binding reflects `'Original'`, assigning `'Edited'` again is an observable change and applies normally.

## Select

### Composition and values

Render `children?: Snippet` from `svelte` with no arguments directly inside the select. Omission produces an empty list. Accept native `<option>` and labeled `<optgroup>` markup, including options generated by an each block. Forward `size` and `multiple` with native semantics. Omitted, `false` or `null` means single selection. There is no `readonly` attribute for select.

- With no value props, let native `selected` attributes set initial selection and remain the native reset defaults. With none selected, a single control of display size one falls back to the first enabled option if present. A larger single list or multiple list can start empty. Plain native options can derive their value from their text.
- With either value prop, provide explicit unique string option values. Do not also set `selected`. The baseline controls `option.defaultSelected` and the live model controls current selection. The snippet type cannot validate its option markup.
- A single supplied string selects its exact matching option. Use a real `<option value="">Choose a plan</option>` for an empty choice. A compact single select (display size one) requires strings for supplied values and defaults because the browser can select the first enabled option on parse and reset.
- A larger single list allows native deselection. Bind a `string | null` parent. A user clearing the selection writes `null` on change. A parent write of `null` clears the selection. In either case `selectedIndex === -1`, even when an empty-valued option exists. A `null` baseline leaves every `option.defaultSelected` false and reset restores no selection and a bound `null`. An explicit string baseline restores that option instead.
- A multiple model is an array of distinct strings. Match by membership. Write back a fresh array to the binding on change and reset in option order, independent of click order. Never mutate the caller's array.
- For value-driven selection keep matching options present for each live and reset string, including on the server. A `null` selection needs no matching option. Support additions and reorderings that preserve those matches. When removing choices, update the live model with the list and remount if the baseline is removed. Missing matches, duplicate option values in value-driven mode and mixing `selected` with control-level values are outside the supported composition. Use native ownership for an initially empty compact list with no matching option.

### Events, submission and interaction

`oninput`, `onchange` and `oninvalid` receive native `Event` objects with `currentTarget: HTMLSelectElement`. Synchronize the binding on native `change`. For multiple selection read `selectedOptions` in handlers. The DOM's scalar `.value` exposes only the first selected value. Preserve native event timing and cancellation. Observe settled state after Svelte's update. Parent assignments do not dispatch user events.

A successful named select contributes one entry per selected, enabled option in tree order. Use `FormData.getAll(name)` for multiple selection. Disabled options, including those disabled by an optgroup, do not submit even when programmatically selected. No selection contributes no entry and fails `required`. Selecting an enabled empty-valued option contributes `''`. Check `selectedIndex` to distinguish these cases because the DOM's `.value` is `''` for both. A required, single, display-size-one select needs a first direct empty-valued placeholder option. That option alone fails the required constraint.

Keep the native picker, indicator, type-ahead, arrow navigation and platform-specific multiple-selection gestures. Preserve Tab order and disabled-option behavior. The browser and operating system control popup rendering and shortcuts.

## Textarea

### Content and values

Render one textarea. Accept no children or content snippet. Supply plain text through `value` or `defaultValue`. With neither, the live and reset values start as `''`. Store the baseline in the native `.defaultValue` and edits in `.value`. Use browser newline handling, with LF for the live DOM string. No trimming, HTML interpretation, validation transform or keystroke formatting.

Forward `rows`, `cols`, `wrap`, `placeholder`, `minlength`, `maxlength`, `readonly` and `dirname`. Retain native resizing, selection, caret movement, multiline Enter, Tab traversal, editing shortcuts, paste and input method behavior.

### Events, submission and interaction

- `onbeforeinput` receives `InputEvent`. `oninput`, `onchange` and `oninvalid` use Svelte's native `Event` types. `oncompositionstart`, `oncompositionupdate` and `oncompositionend` receive `CompositionEvent`. All have `currentTarget: HTMLTextAreaElement`.
- Reflect native `input` in the binding, including input the browser emits during composition. Preserve original events, cancellation, composition order and native commit-time `change`. Neither debounce nor manufacture a final input. Read the DOM in handlers and the synchronized binding after Svelte updates.
- A successful named textarea contributes its text, including an empty string, under native form encoding and wrapping rules. An enabled readonly field remains focusable and submitted, resists user edits and is exempt from constraint validation. A mutable required field fails when empty. Preserve native length constraints and validity reporting.

## Shared accessibility and styling

Use a visible wrapping label or a label with `for` matching a unique `id`. Placeholders cannot replace labels. Consumers supply understandable option names, instructions, validation timing and visible error text linked with `aria-describedby`. Use `aria-invalid="true"` for application errors. Preserve native roles and validity. Disabled controls and controls disabled through a fieldset follow native focus, validation and submission exclusions. A control without a nonempty name contributes no ordinary value. The application owns submission, asynchronous work and persistence.

Match Input's scoped `:where(...)` styling and inherited font. Use the existing `--svelix-` tokens `background`, `foreground`, `border`, `border-width`, `radius-sm`, `spacing-xs` and `spacing-sm`. Use `focus-ring`, `focus-ring-width` and `focus-ring-offset` on `:focus-visible`, `danger` on `:user-invalid` or `[aria-invalid="true"]`, `muted` and `muted-foreground` for disabled or readonly surfaces and `muted-foreground` for placeholder text. Keep class and token overrides possible. No global option styling, new token, animation or forced-color suppression.

## SSR, hydration and browser limits

Render deterministic labels, attributes and options. Serialize initial live selection through option `selected` attributes and initial textarea text as escaped content, preserving leading newlines. For an initial `null` in a larger single list, emit its `size` and no selected attributes. Preserve `selectedIndex === -1` and the bound `null` through hydration unless the user has made a choice. Neither control uses a literal `value` or `defaultValue` HTML attribute. With only a default, render that default. With neither prop, preserve native markup.

HTML encodes only one initial state. Before hydration a native reset returns to the serialized state. During in-place hydration establish any distinct reset baseline without changing live selection or text. Preserve early user edits and adopt them into bindings. For example, `value="pro"` and `defaultValue="basic"` render Pro selected, then hydrate with Pro still selected and Basic as the reset default. Do not replace controls, duplicate options, steal focus or replay input events.

Each control requires its native element and form behavior. A missing foundation makes that control unsupported. No polyfill or simulated picker. If `:user-invalid` is unavailable, native validity still applies and application-set invalid styling remains available. Record browser, picker and input-method limits from evidence.

## Required evidence and documentation

These are future acceptance requirements for **each control independently**.

- Verify unbound, one-way and bound cases against native controls. Check DOM, parent type and value, validity and FormData through edit, reset, clear, reselect and later writes. Include distinct and omitted defaults, changed defaults, canceled, synthetic and repeated resets, real pointer and keyboard resets, external and changed form owners, concurrent forms and unmount.
- For each control exercise both reset examples above, including an immediate changed value, a suppressed same-value assignment and a later observable reassignment after synchronization. Check a newer user edit as well.
- Compare every single-select `size` case in the table with native markup through SSR, hydration and reset. Inspect the forwarded attribute and selection with an enabled first option. Require nullable binding only for valid larger lists, including the boundary `size={2}`.
- Exercise `size={1.5}` and `size={2.5}` in native unbound and one-way string usage. Check the compact selection and string binding for `1.5`. For `2.5`, verify native deselection, `selectedIndex === -1`, change delivery, missing form entry, unchanged one-way parent and subsequent reset. Document both binding models as unsupported for this invalid larger size, even if a string passes type checking.
- For a bound single `size={3}` list, clear an existing selection through native interaction and a parent write, both with and without an empty-valued option. Check events, `selectedIndex`, `null`, required validity and missing form entry. Select the empty-valued option separately and verify its `''` entry. Cover reselecting, SSR and hydration of `null`, an early deselection, and reset to both `null` and a real option.
- For Select cover single, multiple, `size`, empty placeholder, no options, option defaults, optgroups, disabled choices, dynamic lists, ordering, keyboard navigation and input/change delivery. For Textarea cover empty and multiline text, escaped content, readonly, length constraints, paste, composition and input/change ordering. Distinguish synthetic event forwarding from real input-method verification.
- Verify named labels and native states in the Accessibility Tree, focus, disabled fieldsets, required validation, nested light/dark themes, host isolation, consumer overrides and forced colors. Check SSR, pre-hydration edits, node identity, warning-free hydration and subsequent form behavior.
- Check emitted declarations and actual Svelte bindings from a packed consumer with Svelte 5.59.0 and the locked version. Accept each valid value shape, a nullable single list with explicit `size` and typed callbacks. Reject wrong single/multiple shapes, a `null` selection without a numeric `size`, invalid defaults, numeric values and Textarea children. Confirm unused control JS and CSS disappear independently.
- Require `npm run check`, `npm run build`, `npm run test:components`, `npm run test:ssr`, `npm run test:theme`, `npm run test:package` and `npm run test:bundle`. Under [#27](https://github.com/Saku0512/Svelix/issues/27) record Chrome and Firefox or WebKit versions plus remaining manual screen-reader, zoom, input-method and OS contrast checks.
- Publish separate API references with runnable labeled single and multiple selects, a multiline editor, native defaults, bindings, submission, reset, readonly and disabled examples. Document option restrictions, the pre-hydration reset distinction, keyboard differences, invalid styling and measured limits.

## Compatibility and compiler implications

Keep Select and Textarea **separate atomic implementation changes**, each including its own types, direct evidence and documentation. Both are additive to v0.2 and preserve existing Input and group behavior. Use the same stylesheet, standard Svelte `>=5.59.0 <6` and Node.js 24 LTS tooling. No new required runtime dependency or v0.3 transform. For v0.4 retain ordinary Svelte whenever composition, value and reset semantics, event timing, focus, styling, SSR or hydration cannot be proven equivalent.

## Decisions awaiting maintainer approval

Approve string values with nullable larger single lists, a discriminated Select API with matching options, defined binding initializers, frozen prop defaults, reset precedence for observable changes, live edits during hydration and separate implementation boundaries.
