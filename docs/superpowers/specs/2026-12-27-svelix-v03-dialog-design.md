# Svelix v0.3.0 Dialog design

**Status** — Proposed, awaiting maintainer approval before implementation planning.
Applies to [#23](https://github.com/Saku0512/Svelix/issues/23) under [#22](https://github.com/Saku0512/Svelix/issues/22) and the [approved v1 design](2026-12-27-svelix-v1-roadmap-design.md).

## Intent and goals

A confirmation needs modal isolation, a meaningful name, a safe initial focus target and an observable result. A modeless inspector needs to leave the rest of the page usable. Give both a themed [native dialog](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element) with ordinary child content. Let the application decide when to open, confirm, cancel or persist changes.

## Approaches considered and non-goals

A controlled `bind:open` boolean loses the distinction between modal and modeless display. Removing the attribute manually can bypass `close` and leave the document blocked. A portal with a focus trap duplicates the browser's top layer and breaks theme ancestry.

**Selected approach** — Render one in-place `<dialog>`. Keep its live state in the browser and expose the platform methods on the element. No wrapper methods, separate trigger export, global store, custom trap, scroll lock or synthetic dismissal.

## Public API proposal

Add only the named export `Dialog` from `@saku0512/svlix`. The declaration has the shape `Component<DialogProps, {}, ''>`. The props type is local and available to consumers through `ComponentProps<typeof Dialog>` from `svelte`.

```ts
import type { HTMLDialogAttributes } from 'svelte/elements'

type DialogProps = Omit<HTMLDialogAttributes,
  'tabindex' | 'popover' | 'aria-modal' | `bind:${string}` | `on:${string}`>
```

- Render `children?: Snippet` from `svelte` once, without arguments, directly inside the dialog. Omission renders no content.
- `open?: boolean | null` is an initial attribute only. Omitted, `null` or `false` starts closed. `true` starts **modeless** without running the opening or focusing steps. Ignore subsequent prop changes. There is no controlled mode or component binding.
- `closedby?: 'any' | 'closerequest' | 'none' | null` defaults to absent. Native defaults allow platform close requests for modal dialogs and explicit dismissal only for modeless ones. Where implemented, `any` also permits light dismissal, `closerequest` permits platform requests and `none` leaves dismissal to explicit actions.
- Forward remaining attributes and Svelte 5 callbacks to the dialog, including `id`, `class`, `style`, `autofocus`, naming, description and data attributes. No generated ID or other defaults. Exclude `tabindex` (invalid on dialog), the competing `popover` mode and a manual `aria-modal` override, including from untyped spreads.
- Use `<Dialog aria-label="Inspector" {@attach capture}>` for element access. Forward Svelte attachments to the native node. A consumer's `capture: Attachment<HTMLDialogElement>` from `svelte/attachments` can store the node while mounted and return cleanup to clear it. Component `bind:this` gives the component instance. There is no `ref` prop.

## Opening, closing and forms

| Action | Native behavior |
| --- | --- |
| `node.showModal()` | Open in the top layer, make the surrounding document inert and run dialog focus placement. |
| `node.show()` | Open modelessly, run focus placement and keep outside content interactive. |
| `node.close(result?)` | Close directly without a `cancel` request. A supplied string sets `returnValue`. |
| `node.requestClose(result?)` | Request dismissal even with `closedby="none"`. Respect cancellation before closing with the optional string. |
| `<form method="dialog">` inside the dialog | Successful native submission closes with the submitter's value when supplied. Validation and a prevented submit can block closing. No network submission or implicit reset. |

Call methods on a connected node. Close before switching modes. Native errors, including an invalid attempt to promote an open modeless dialog with `showModal()`, reach the caller. Read `node.open`, `node.matches(':modal')` and `node.returnValue` for state. The result starts as `''` and can survive subsequent closes without a result. Applications needing a fresh result clear it before reopening.

For declarative invocation, give the dialog a unique, stable `id`. Use a native button or `<Button type="button" command="show-modal" commandfor="confirm">Review</Button>` targeting that ID in the same tree. Use `close` or `request-close` on an internal invoker with an optional `value`. The browser dispatches the cancelable `command` event at the target where supported. A consumer can listen through the attachment. Svelte 5.59.0 already types `command` and `commandfor` in `HTMLButtonAttributes`. Keep Button's forwarding, variants and omitted `type` behavior intact.

Use `oncancel` and `onclose` with the original `Event` and `currentTarget: HTMLDialogElement`. A permitted Escape request fires `cancel`. Calling `preventDefault()` on a cancelable request keeps the dialog open. Successful close queues noncancelable `close`. Forward native `onbeforetoggle` and `ontoggle` as `ToggleEvent` with the same target where supported. Opening can be vetoed in cancelable `beforetoggle`. Queued toggle events can coalesce. Never replay or synthesize events.

## Keyboard, focus and accessibility

The consumer must supply a meaningful `aria-labelledby` pointing to a visible heading or an `aria-label`, plus an explicit keyboard-reachable close control. Use `aria-describedby` only for useful concise descriptions. Keep native dialog semantics. Prefer one appropriate descendant with `autofocus`, such as Cancel for a destructive action. Otherwise the browser chooses a focus delegate or the dialog itself.

Preserve native Tab and Shift+Tab navigation, modal outside inertness and platform Escape behavior. On close, let the browser restore the previous focus when applicable. A modeless close must respect focus already moved outside. If the invoker disappears, becomes unavailable or the workflow continues elsewhere, the application chooses a logical destination in `onclose`.

## Styling and tokens

Use scoped `:where(dialog)` rules, inherited font, viewport-bounded dimensions and reachable scrollable content. Reuse the `--svelix-` tokens `background`, `foreground`, `border`, `border-width`, `radius-md`, `spacing-md`, `focus-ring`, `focus-ring-width` and `focus-ring-offset`. Preserve descendant focus indicators. Keep native visibility and position defaults.

Use scoped `:where(dialog)::backdrop` with `background-color: color-mix(in srgb, var(--svelix-foreground) 32%, transparent)`. The browser's backdrop remains if the declaration is unsupported. A consumer stylesheet can override `.confirm::backdrop` for `class="confirm"`. No new token, global selector, animation or forced-color suppression.

## SSR, hydration and browser limits

Render deterministic content, IDs and initial `open` on the server. Hydrate the same node without calling methods, stealing focus, replaying events or undoing an invoker action that already happened. No attachment runs on the server. For an initial modal the application explicitly calls `showModal()` after mounting a closed dialog.

Without native dialog methods and modal isolation, Dialog is unsupported. Consumers must offer another usable flow there. Check invoker commands, `requestClose`, `closedby` and toggle events separately. Where commands are absent use explicit method buttons. Where `requestClose` is absent an application can decide whether to call `close()` directly, which bypasses `cancel`. No bundled polyfill.

## Required evidence and documentation

These are acceptance requirements for the eventual component, with no implementation results claimed.

- In a real browser compare pointer and keyboard invocation, `:modal`, blocked outside interaction, modeless outside interaction, Tab order, initial and restored focus, Escape, prevented cancellation, direct and requested close, form validation, submitter result and event delivery against native controls. Inspect the Accessibility Tree for role, name and modal state.
- Verify closed and initially open SSR, in-place hydration without warnings, early invocation, attachment cleanup and subsequent interaction. Exercise native and Svelix invokers and unchanged v0.2 Button cases.
- Check nested light/dark scopes, class and backdrop overrides, adjacent host dialogs, keyboard focus and forced colors. Check packed declarations for accepted attributes, callback targets and attachments and rejected bindings and reserved props. Measure unused JS and CSS elimination.
- Require `npm run check`, `npm run build`, `npm run test:components`, `npm run test:ssr`, `npm run test:theme`, `npm run test:package` and `npm run test:bundle`. Under [#27](https://github.com/Saku0512/Svelix/issues/27) record Chrome and Firefox or WebKit versions, feature gaps and outstanding manual screen-reader, zoom and OS contrast checks.
- Publish runnable, explicitly named modal confirmation and modeless inspector examples. Show focus choice, invokers, attachment cleanup, form results, cancellation, method alternatives, backdrop override and measured browser limits.

## Compatibility and compiler implications

Additive to v0.2 with the same stylesheet and Svelte `>=5.59.0 <6`. Use Node.js 24 LTS for tooling. Keep Dialog independently tree-shakeable with no new runtime dependency or v0.3 compiler transform. In v0.4 retain ordinary Svelte when equivalence of initial state, methods, attachments, callbacks, snippets, CSS, focus and hydration is unproven. Only diagnose a missing name when statically provable.

## Decisions awaiting maintainer approval

Approve initial-only modeless `open`, native methods through attachments, the excluded attributes, a class-overridable backdrop without a new token and the feature-specific support limits.
