# Svelix v0.3.0 Disclosure design

**Status** — Proposed, awaiting maintainer approval before implementation planning.
Applies to [#25](https://github.com/Saku0512/Svelix/issues/25) under [#22](https://github.com/Saku0512/Svelix/issues/22) and the [approved v1 design](2026-12-27-svelix-v1-roadmap-design.md).

## Intent and goals

Readers should be able to reveal extra information, compare several answers or deliberately keep a single section open. Provide a visible summary, scoped spacing and keyboard focus, optional Svelte state synchronization and the browser's own grouping behavior.

## Approaches considered and non-goals

Free-form children alone make the first summary easy to omit. Separate trigger and panel exports with a required accordion parent duplicate native activation and group state. A string-only summary rules out a useful inline count or icon.

**Selected approach** — Render a single [native details element](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-details-element) with its own first `<summary>` and caller content immediately following it. Follow the string-or-snippet convention of RadioGroup's legend. No panel wrapper, generated group, context, custom accordion state, roving focus, animation or lazy mounting.

## Public API proposal

Add only the named export `Disclosure` from `@saku0512/svlix`. Its declaration has the shape `Component<DisclosureProps, {}, 'open'>`. The local props type is available through `ComponentProps<typeof Disclosure>` from `svelte`.

```ts
import type { Snippet } from 'svelte'
import type { HTMLDetailsAttributes } from 'svelte/elements'

type DisclosureProps = Omit<HTMLDetailsAttributes,
  'open' | `bind:${string}` | `on:${string}`> & {
  summary: string | Snippet
  open?: boolean
}
```

- `summary` is required with no default. Escape a string as text or render the zero-argument snippet inside the summary. Consumers supply meaningful, nonblank content. There is no inferred fallback title. TypeScript cannot ensure a snippet produces a name.
- `children?: Snippet` supplies the body. Render it once without arguments after the summary, including when closed. Omission renders an empty body. Pass ordinary flow content without a second summary.
- `open` is the only bindable prop. `name?: string | null` and other attributes come from `HTMLDetailsAttributes`. Forward `id`, `class`, `style`, data and ARIA attributes, Svelte 5 callbacks and attachments to the details element. No attribute bag for the summary.
- `ontoggle` receives the original noncancelable `ToggleEvent` with `currentTarget: HTMLDetailsElement`. Read `event.currentTarget.open` for the current boolean. `oldState` and `newState` report the browser's transition. A queued event may combine rapid changes. Forward the native event once when delivered, including changes caused by other group members. No extra change callback.

## State ownership and grouping

| Usage | Initial and subsequent behavior |
| --- | --- |
| Omit `open` or pass `undefined` initially | Start closed. Native activation and group changes own the live state. Unrelated rerenders preserve it. |
| Supply `open` or `open={expression}` | Bare `open` starts expanded. Apply a supplied boolean at initialization and when the parent value changes. The user can still toggle. There is no parent write-back or continuous enforcement of a constant prop. Returning to `undefined` leaves the current DOM state in place. |
| `bind:open={expanded}` | Initialize the parent with a defined boolean. Parent writes set the native property. Native changes update the parent through the toggle cycle, including closing a sibling. Read the DOM during the event and the synchronized binding after delivery and Svelte's update. |

No `defaultOpen` or separate controlled flag. A native toggle can occur during initial rendering. There is no promised callback count per assignment or ordering across siblings. For a programmatic close or open, change the bound boolean or use the native property through a Svelte attachment.

Omit the `name` attribute only when the prop is absent, `undefined`, `null` or the empty string. Preserve every nonempty string verbatim, including whitespace-only strings and surrounding spaces; do not trim or normalize names. Equal names in the same tree opt into native exclusivity, including with plain `<details>` outside Svelix. Distinct names and unnamed items remain independent. Closing the last open member is allowed. Name changes update the native attribute and follow the browser's exclusivity rules. No generated ID or local group boundary.

Supply at most one initially open member per group, avoid conflicting simultaneous writes and never nest members of the same group. Conflicting initial markup is outside the contract because parsing can already change it. Choose unique names for unrelated groups. Keep related sections together under a useful heading and use exclusivity only if readers can work without comparing open sections.

## Keyboard, focus, accessibility and forms

Use a concise visible name in the summary. Keep snippet content simple, with text and optional decorative icons hidden from assistive technology. Avoid nested controls or links that compete with activation. Preserve the native marker and expanded state without adding `role="button"`, `aria-expanded` or custom key handlers.

Tab reaches the summary. Enter, Space and pointer activation toggle it. Preserve normal focus on activation and native traversal of visible descendants. Collapsed descendants leave sequential navigation. If application code hides a focused descendant, the application should move focus to an appropriate visible summary first. No arrow-key navigation or automatic focus movement.

There is no native disabled state or `disabled` prop. If interaction is unavailable, render ordinary static text explaining why or omit the disclosure. Disable individual controls inside it where needed. `aria-disabled` alone cannot prevent activation.

The details `name` groups disclosures and contributes no form data. A reset does not reset `open`. Collapsing does not disable, clear or unmount form controls. Their native submission, validation and reset continue. Applications must keep invalid controls discoverable and reachable.

## Styling and tokens

Use scoped `:where(details)`, `:where(summary)`, `:where(details[open] > summary)` and `:where(summary:focus-visible)`. Keep the native list-item marker. Apply surface, text, border and padding to details and add space below the summary when expanded so arbitrary body content needs no child selectors.

Reuse `--svelix-` tokens `background`, `foreground`, `border`, `border-width`, `radius-sm`, `spacing-sm`, `focus-ring`, `focus-ring-width` and `focus-ring-offset`. Allow consumer classes, `[open]` and `> summary` selectors. No new token, global style, transition or forced-color suppression.

## SSR, hydration and browser limits

Render the same summary, body, verbatim nonempty name and initial boolean attribute on the server. Omit `name` only when absent, `undefined`, `null` or empty; preserve whitespace-only values without trimming or normalization. Emit `open` only for true. Hydrate valid markup in place without warnings, toggling on mount or replaying events. Preserve a user toggle made before hydration and synchronize a bound parent to that live state. Later parent writes still apply.

Without native details and summary interaction Disclosure is unsupported. Consumers should show essential information inline. If only `name` exclusivity is missing, disclosures still work independently and exclusive behavior is unsupported. Do not use grouping to enforce business constraints. No polyfill or JavaScript grouping fallback.

## Required evidence and documentation

These are requirements for the future implementation.

- Compare trusted pointer, Enter, Space, Tab and Shift+Tab behavior to native markup. Check summary naming, expanded state, marker, collapsed focus order and exposed content in the Accessibility Tree. Verify hidden form controls retain data and reset behavior.
- Exercise omitted and explicit initial state, reactive changes, binding in both directions, queued toggles, unrelated updates and sibling closure. Cover absent, `undefined`, `null`, empty, whitespace-only and other distinct, shared, changed and case-sensitive names. Include a native whitespace-named `<details>` peer in grouping evidence, as well as plain details peers, closing the last member and lack of native grouping support. Verify all nonempty names are preserved verbatim without trimming or normalization.
- Verify string escaping, snippets, multiple body nodes, deterministic SSR, retained nodes, pre-hydration toggles and subsequent interactions. Check nested light/dark themes, class overrides, host isolation, keyboard focus and forced colors. Verify packed declarations accept both summary forms, callbacks and boolean binding and reject missing summaries, invalid values and `disabled`. Measure unused JS and CSS elimination.
- Require `npm run check`, `npm run build`, `npm run test:components`, `npm run test:ssr`, `npm run test:theme`, `npm run test:package` and `npm run test:bundle`. Under [#27](https://github.com/Saku0512/Svelix/issues/27) record Chrome and Firefox or WebKit versions, grouping support and remaining manual screen-reader, zoom and OS contrast checks.
- Publish runnable independent and exclusive examples with visible names, a summary snippet, reactive binding, keyboard guidance, form implications, grouping trade-offs and measured browser limits.

## Compatibility and compiler implications

Additive to v0.2 with unchanged stylesheet setup, Svelte `>=5.59.0 <6` and Node.js 24 LTS tooling. Keep Disclosure independently tree-shakeable with no new runtime dependency or v0.3 transform.

Disclosure is the **required stateful lowering case in v0.4**. Prove the native structure, both summary forms, children, attribute forwarding, attachments, name handling, bound and unbound behavior, event identity, focus, CSS scoping, SSR and hydration against the ordinary Svelte version. Report unresolved dynamic uses and preserve them unchanged when analysis cannot prove equivalence.

## Decisions awaiting maintainer approval

Approve required string-or-snippet `summary`, direct body content, boolean `bind:open`, live state on hydration, omission of `name` only when absent, `undefined`, `null` or empty, verbatim preservation of every nonempty name including whitespace-only values, and independent behavior where grouping is unavailable.
