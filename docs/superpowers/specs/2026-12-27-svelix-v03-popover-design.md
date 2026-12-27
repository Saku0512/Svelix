# Svelix v0.3.0 Popover design

**Status** — Proposed, awaiting maintainer approval before implementation planning.
Applies to [#24](https://github.com/Saku0512/Svelix/issues/24) under [#22](https://github.com/Saku0512/Svelix/issues/22) and the [approved v1 design](2026-12-27-svelix-v1-roadmap-design.md).

## Intent and goals

A user needs contextual help or a small set of controls while the surrounding page stays interactive. Provide a themed non-modal surface that works with ordinary invokers, exposes native events and preserves the browser's dismissal rules.

## Approaches considered and non-goals

Bare HTML already handles visibility. A focused wrapper adds scoped theme styles and typed modes without assigning semantics to arbitrary content. A trigger/content pair with context would make native external invokers harder to use. A positioned portal and document listeners would duplicate platform behavior.

**Selected approach** — Render one in-place `<div popover="auto">` or `<div popover="manual">`. A neutral block container accepts flow content. The [Popover API](https://html.spec.whatwg.org/multipage/popover.html#attr-popover) owns top-layer placement and visibility. Exclude a trigger component, menu, tooltip, dialog, positioning engine, focus trap, global manager and wrapper visibility state.

## Public API proposal

Add only the named export `Popover` from `@saku0512/svlix`. The declaration has the shape `Component<PopoverProps, {}, ''>`. Keep the props type local. Consumers can use `ComponentProps<typeof Popover>` from `svelte`.

```ts
import type { HTMLAttributes } from 'svelte/elements'

type PopoverProps = Omit<HTMLAttributes<HTMLDivElement>,
  'popover' | `bind:${string}` | `on:${string}`> & {
  popover?: 'auto' | 'manual'
}
```

- Always emit the native `popover` attribute. Omitted or `undefined` means `'auto'`. The empty string, `null`, booleans and `'hint'` are outside this typed contract. Changing between supported modes updates the attribute on the same element. Keep the browser’s resulting visibility without forcing a close or reopen.
- Render `children?: Snippet` from `svelte` once with no arguments, directly inside the div. Omission gives an empty surface. Content stays mounted when hidden.
- Forward all other native attributes and Svelte 5 callbacks, including `id`, `class`, `style`, `role`, `aria-*`, `data-*`, `tabindex`, `autofocus` and keyboard and focus events. No generated ID, role, label, focus target or other default.
- For a DOM reference use `<Popover {@attach capture}>`. Forward the consumer's `capture: Attachment<HTMLDivElement>` from `svelte/attachments` to the div. It may retain the mounted node and return cleanup that clears the reference. Component `bind:this` exposes an instance. No `ref`, `open`, `bind:open` or other component binding.

## Invocation, events and form behavior

The consumer gives a declarative target a unique, stable `id`. In the same tree, use a native button or `<Button type="button" popovertarget="help">Help</Button>` for `id="help"`. The invoker's `popovertarget?: string | null` defaults to absent and `popovertargetaction?: 'toggle' | 'show' | 'hide' | null` defaults to native toggle. Show and hide request only their named state. Svelte 5.59.0 already declares these attributes on `HTMLButtonAttributes`. Keep Button's existing types, forwarding, variants and omitted `type` behavior.

| Mode | Native dismissal and coexistence |
| --- | --- |
| `auto` | Outside light dismissal and platform close requests such as Escape apply. Opening an unrelated auto popover dismisses the previous one. Related nested popovers can remain open together under the native ancestor rules. |
| `manual` | Outside interaction and Escape do not automatically dismiss it. Multiple manual surfaces can coexist with each other and auto popovers. Provide a reachable hide or toggle control. |

With a connected node, applications may use `showPopover()`, `hidePopover()`, `togglePopover()` and `matches(':popover-open')`. Platform errors propagate. There is no controlled mode. Applications own decisions to open or hide and can observe native state.

Forward `onbeforetoggle` and `ontoggle` as the native `ToggleEvent` with `currentTarget: HTMLDivElement`, `oldState` and `newState` (`'closed'` or `'open'`) and `source` where supported. Opening `beforetoggle` is synchronous and cancelable. Preventing it leaves the surface hidden. Closing `beforetoggle` cannot veto dismissal. The noncancelable `toggle` is queued and rapid changes may coalesce. Keep original objects, ordering and cancellation without synthetic callbacks.

The div has no form value. Use `type="button"` for invokers inside a form to avoid submission. Child controls retain their actual form owners, values, validation and reset behavior even while hidden. Hiding does not disable, submit or reset them. The application must make invalid controls reachable before reporting errors.

## Keyboard, focus and accessibility

Keep the invoker visibly named and near its target in reading order. Preserve button activation with Enter and Space, native invoker relationships and sequential Tab and Shift+Tab navigation. Opening leaves focus in place by default. An appropriate focusable `autofocus` target can receive it. Outside content remains available. Preserve browser focus restoration when it applies and respect a user moving focus elsewhere. Manual popovers and removed triggers may require the application to choose a focus destination on hide.

Supply meaningful child semantics, labels and descriptions appropriate to the content. A generic div needs no automatic accessible name. Any chosen role requiring a name or additional keyboard behavior is the consumer's responsibility. Do not inject `aria-expanded`, `aria-haspopup`, modal semantics or a live region. Native invoker exposure varies by platform.

## Styling and tokens

Use scoped `:where(div[popover])`, `:popover-open` for open-state overrides and `:focus-visible` for a focusable surface. Reuse the `--svelix-` tokens `background`, `foreground`, `border`, `border-width`, `radius-md`, `spacing-md`, `focus-ring`, `focus-ring-width` and `focus-ring-offset`. Keep inherited font, viewport-bounded size, scrollable overflow and visible descendant focus. Preserve native display and default placement. Consumers can position a particular instance with a class such as `.help:popover-open` in their stylesheet. No guaranteed trigger-relative alignment, backdrop styling, new token, animation or forced-color suppression.

## SSR, hydration and browser limits

Emit the div with its explicit mode, supplied ID and content in place. Supporting browsers start hidden. Hydrate the identical node without calling visibility methods, moving focus or undoing a native invocation before hydration. Attachments and event callbacks become active on the client without replay.

Without native popover support, Popover is unsupported. The div may appear inline. Consumers must provide an accessible alternative, such as inline help with no inert trigger. Where only declarative invocation is missing, consumers can wire a button to supported methods and own any missing relationship or focus behavior. Record missing event features separately. No bundled polyfill or simulated light dismissal.

## Required evidence and documentation

These are future acceptance requirements. No implementation results are claimed.

- Compare pointer and keyboard activation on native and Svelix invokers, ID targeting, disabled and missing targets, toggle/show/hide, methods, light dismissal and Escape in both modes. Exercise sibling and nested autos, simultaneous manual instances, mode changes, event timing, cancellation, focus entry and dismissal, Tab order and actual form participation.
- Inspect the Accessibility Tree for named triggers, native relationships where exposed, hidden versus exposed children and absence of implied widget roles. Check nested light/dark themes, class overrides, adjacent host elements, keyboard focus and forced colors.
- Verify deterministic SSR, warning-free in-place hydration including early invocation, post-hydration operation and attachment cleanup. Check packed declarations, both modes, rejected unsupported modes and bindings, callback targets, Button attributes and unused JS and CSS elimination.
- Require `npm run check`, `npm run build`, `npm run test:components`, `npm run test:ssr`, `npm run test:theme`, `npm run test:package` and `npm run test:bundle`. Under [#27](https://github.com/Saku0512/Svelix/issues/27) record Chrome and Firefox or WebKit versions, feature gaps and remaining manual screen-reader, zoom and OS contrast checks.
- Publish runnable auto help and manual panel examples with visible invokers, explicit hide, attachment access, event and focus behavior, styling overrides, naming duties, differences from modal Dialog and measured browser limits.

## Compatibility and compiler implications

Additive to v0.2 with the same stylesheet and Svelte `>=5.59.0 <6`. Use Node.js 24 LTS for tooling. Keep Popover independently tree-shakeable with no new runtime dependency or v0.3 transform. In v0.4 retain ordinary Svelte wherever equivalence of mode, invoker relationships, snippets, attachments, native events, CSS, SSR and hydration is unproven.

## Decisions awaiting maintainer approval

Approve the neutral div, explicit auto default and two-mode limit, element access through attachments, native placement and the support boundary for missing platform features.
