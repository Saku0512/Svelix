# Component API and examples

[Documentation index](README.md) · [Getting started](../README.md) · [Theming](theming.md) · [Accessibility](accessibility.md)

Import the shared stylesheet once in the application, then import components from the package entry point.

## Button

Button renders a native `<button>` and forwards native button attributes and event callbacks. It does not supply a `type`, so the browser default remains `submit` inside a form. Set `type="button"` for non-submit actions. The available variants are `primary` (default), `secondary`, `outline`, and `ghost`.

### API

| Svelix prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost'` | `'primary'` | Selects the component style through `data-svelix-variant`. |

All native `HTMLButtonAttributes` are forwarded, including `type`, `disabled`, `name`, `value`, `form*`, `aria-*`, `data-*`, and event callbacks. Child content is rendered inside the native button.

```svelte
<script lang="ts">
  import { Button } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';
</script>

<form action="/profile" method="post">
  <Button name="intent" value="save">Save profile</Button>
  <Button type="button" variant="ghost" onclick={() => history.back()}>Cancel</Button>
</form>
```

Button content normally provides its accessible name. Icon-only buttons must receive a native naming attribute such as `aria-label`. Disabled buttons use the native `disabled` attribute; no loading behavior is simulated.

## Input

Input renders a native `<input>`, forwards native attributes and event callbacks, and applies the Svelte binding or native checked-state behavior that matches the input type. `type` matching is ASCII case-insensitive.

### API

| Svelix prop / binding | Type | Default | Behavior |
| --- | --- | --- | --- |
| `type` | Native input type string | `'text'` | Selects the native input type and corresponding state handling. |
| `bind:value` | Native input value type | `undefined` | Used by text-like and other value-based inputs. |
| `bind:checked` | `boolean` | `undefined` | Provides two-way checked-state binding for ungrouped checkbox inputs. |
| `checked` | `boolean` | `undefined` | Sets an ungrouped radio's native checked state. User selection is not written back through `bind:checked`; use `bind:group` for reactive radio selection. |
| `bind:files` | `FileList \| undefined` | `undefined` | Used by file inputs; browsers do not accept a path string. |
| `bind:group` | `string \| number \| boolean \| Array<string \| number \| boolean> \| null` | omitted | Enables reactive radio or checkbox grouping. |
| `defaultChecked` | `boolean` | inferred from initial state | Sets the mount-time form-reset baseline for ungrouped checkboxes/radios and grouped checkboxes. It is not forwarded for grouped radios. |

All other native `HTMLInputAttributes` except `children` are forwarded.

| `type` | Binding |
| --- | --- |
| `checkbox` | `bind:checked` by default, or `bind:group` for checkbox groups (array). Optional HTML `value` for form submission. |
| `radio` | native `checked` / `defaultChecked` when `group` is omitted; `bind:group` when grouping reactively (provide a non-`undefined` initial value such as `null` or a selected option) |
| `file` | `bind:files` (`FileList`; leave unset initially; do not assign a path string) |
| other | `bind:value` (supports `defaultValue` form reset) |

For ungrouped checkboxes/radios and grouped checkboxes, `defaultChecked` (and the inferred initial checked/`group` membership used when it is omitted) is snapshotted when the Input instance mounts. Later updates to a reactive `defaultChecked` prop do not change the form-reset baseline. A grouped radio does not forward `defaultChecked`; initialize its bound `group` to the desired option or `null`. Grouped checkbox reset follows trusted reset-button activation and `HTMLFormElement.reset()`, ignores synthetic `dispatchEvent(new Event('reset'))`, and does not overwrite a newer `group` write that happens immediately after `reset()`.

```svelte
<script lang="ts">
  import { Input } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let email = $state('');
  let accepted = $state(false);
  let size = $state('m');
  let toppings = $state([]);
  let uploads = $state();
</script>

<label for="email">Email address</label>
<Input
  id="email"
  name="email"
  type="email"
  autocomplete="email"
  bind:value={email}
  required
/>

<label>
  <Input type="checkbox" bind:checked={accepted} value="yes" />
  Accept terms
</label>

<label><Input type="checkbox" value="rice" bind:group={toppings} /> Rice</label>
<label><Input type="checkbox" value="beans" bind:group={toppings} /> Beans</label>

<label><Input type="radio" name="size" value="s" bind:group={size} /> S</label>
<label><Input type="radio" name="size" value="m" bind:group={size} /> M</label>

<label>
  <Input type="radio" name="plain" value="a" />
  A
</label>
<label>
  <Input type="radio" name="plain" value="b" checked />
  B
</label>

<label for="upload">Upload</label>
<Input id="upload" type="file" bind:files={uploads} />
```

Use a visible `<label>` associated with `for` and `id`; a placeholder is not a label. Native constraint failures receive invalid styling after user interaction through `:user-invalid`. For custom or server-side validation, set `aria-invalid="true"` and associate visible error text with `aria-describedby`. Svelix does not add validation timing, messages, or submission logic. Checkbox and radio controls use `accent-color` from the shared primary token.

## Checkbox

`Checkbox` renders a native `<input type="checkbox">` and forwards `HTMLInputAttributes` (omitting `type` and `children`). It supports both controlled/bound and uncontrolled state ownership:

### API

| Svelix prop / binding | Type | Default | Behavior |
| --- | --- | --- | --- |
| `bind:checked` | `boolean` | omitted | Enables controlled/bound ownership; omit it for browser-owned state. |
| `bind:indeterminate` | `boolean` | `false` | Synchronizes the DOM `indeterminate` property. |
| `defaultChecked` | `boolean` | `undefined` | Sets the initial and form-reset checked state. |

Native input attributes and event callbacks are forwarded except `type` and `children`; the rendered input type is always `checkbox`.

When binding `checked` or `indeterminate`, initialize the parent state to a defined boolean (`true` or `false`). Svelte rejects an initially `undefined` binding because these bindable props provide fallback values.

- **Controlled / bound**: Pass `bind:checked` (or `checked`). The mount-time `defaultChecked` (or initial `checked`) is snapshotted so native `form.reset()` restores the baseline and syncs the binding.
- **Uncontrolled**: Omit `checked` and optionally pass `defaultChecked`. The browser owns checked state and form reset natively.
- **Indeterminate**: Pass `indeterminate` or `bind:indeterminate` to control the DOM `indeterminate` property (for example, partial "select all" state). User activation clears `indeterminate` natively and updates the binding.

Always associate each `Checkbox` with a visible `<label>` using `for`/`id` or by wrapping the control so the label expands the clickable target area.

```svelte
<script lang="ts">
  import { Checkbox } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let selectAll = $state(false);
  let partial = $state(true);
</script>

<label for="select-all">Select all items</label>
<Checkbox id="select-all" name="all" bind:checked={selectAll} bind:indeterminate={partial} />

<label>
  <Checkbox name="newsletter" value="yes" defaultChecked />
  Receive release updates
</label>
```

## RadioGroup and Radio

`RadioGroup` renders a native `<fieldset>` with an optional `<legend>` (`legend` prop accepts a string or a Svelte snippet; omit it to place your own `<legend>` as the first child). `Radio` renders a native `<input type="radio">` and forwards `HTMLInputAttributes` (omitting `type` and `children`). No custom ARIA radio widget or focus-management layer is introduced; native arrow-key navigation, `Tab` order, `disabled` skipping, and `FormData` submission are preserved.

### RadioGroup API

| Svelix prop / binding | Type | Default | Behavior |
| --- | --- | --- | --- |
| `legend` | `string \| Snippet` | `undefined` | Renders the group label in a native `<legend>`. |
| `name` | `string` | generated | Sets the shared radio name; blank or omitted values receive an SSR-safe name. |
| `bind:value` | `string \| null` | omitted | Enables controlled/bound selection; `null` represents no selection. |

Native `HTMLFieldsetAttributes`, including `disabled`, are forwarded. Child content is rendered inside the fieldset.

### Radio API

| Svelix prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `value` | Native input value | `'on'` | Supplies the DOM value, `FormData` value, and group model value. |
| `checked` | `boolean` | `undefined` | Controls checked state outside a controlled `RadioGroup`. |
| `defaultChecked` | `boolean` | `undefined` | Sets the initial and form-reset checked state. |
| `name` | `string` | inherited/generated in a group | Used outside `RadioGroup`; the group name wins inside one. |

Native input attributes and event callbacks are forwarded except `type` and `children`; the rendered input type is always `radio`.

- **Shared `name`**: Set `name` on `RadioGroup` so descendant `Radio` controls form one native radio group (when omitted or blank, `RadioGroup` generates an SSR-safe unique name; inside a `RadioGroup`, the group's `name` always wins so native mutual exclusion stays aligned with the group model).
- **Controlled / bound**: Pass `bind:value` on `RadioGroup` with a non-`undefined` initial value (`string` or `null` for no selection; omit `value` for uncontrolled mode). Omitting `value` on a `Radio` uses the native `"on"` default consistently across DOM, `FormData`, and `bind:value`. Native `form.reset()` syncs only owned `Radio` controls belonging to the reset form—restoring the form's checked default or clearing to `null` when no option in that form has a checked default—and preserves newer application writes immediately after `reset()`.
- **Uncontrolled**: Omit `value` on `RadioGroup` and set `defaultChecked` on the default `Radio`. The browser owns selection and form reset natively.
- **Disabled**: Set `disabled` on an individual `Radio` to disable one option, or set `disabled` on `RadioGroup` (`<fieldset disabled>`) to disable the entire group natively.

```svelte
<script lang="ts">
  import { Radio, RadioGroup } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let plan = $state('pro');
</script>

<RadioGroup legend="Billing plan" name="plan" bind:value={plan}>
  <label><Radio value="basic" /> Basic</label>
  <label><Radio value="legacy" disabled /> Legacy (unavailable)</label>
  <label><Radio value="pro" /> Pro</label>
</RadioGroup>

<RadioGroup name="delivery">
  {#snippet legend()}Delivery method{/snippet}
  <label><Radio value="standard" defaultChecked /> Standard</label>
  <label><Radio value="express" /> Express</label>
</RadioGroup>
```

## Label

`Label` renders a semantic `<label>` and forwards `HTMLLabelAttributes` (`for`, `form`, `id`, `class`, event callbacks, and ARIA/data attributes). It does not generate hidden IDs or implicit context relationships; associate it explicitly via `for` and `id` or implicitly by wrapping a single labelable control.

### API

`Label` adds no Svelix-specific props. It forwards native `HTMLLabelAttributes` and renders child content inside the native label.

```svelte
<script lang="ts">
  import { Checkbox, Input, Label } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let accepted = $state(false);
</script>

<Label for="username">Username</Label>
<Input id="username" name="username" autocomplete="username" required />

<Label>
  <Checkbox name="terms" value="yes" bind:checked={accepted} />
  Accept terms of service
</Label>
```

## Separator

`Separator` renders a static native `<hr>` styled with logical borders from `--svelix-border`, `--svelix-border-width`, and `--svelix-spacing-sm` so lines remain visible in forced-colors modes. It forwards standard `<hr>` attributes except `children`, the component-managed ARIA attributes (`role`, `aria-orientation`, `aria-hidden`—owned exclusively by `orientation` and `decorative`), and focusability attributes (`tabindex`, `autofocus`, `contenteditable`—reserved in TypeScript and stripped at runtime because `Separator` is a non-interactive structural divider rather than a focusable splitter widget).

| Prop | Values | Default | Behavior |
| --- | --- | --- | --- |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | Horizontal spans full inline size (`100%`) with block spacing; vertical stretches along the cross axis (`min-block-size: 1em`) with inline spacing. |
| `decorative` | `boolean` | `false` | `false` exposes the native `<hr>` separator semantics (adding `aria-orientation="vertical"` only when vertical, with no redundant `role="separator"`). `true` sets `aria-hidden="true"`, omits `aria-orientation`, and keeps the element non-focusable so assistive technologies always ignore purely visual dividers. |

```svelte
<script lang="ts">
  import { Button, Separator } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';
</script>

<section>
  <h2>Profile</h2>
  <p>Public account details.</p>
  <Separator />
  <h2>Security</h2>
  <p>Authentication and active sessions.</p>
</section>

<div style="display: flex; align-items: center;">
  <Button type="button" variant="ghost">Cut</Button>
  <Separator orientation="vertical" decorative />
  <Button type="button" variant="ghost">Copy</Button>
</div>
```

## Dialog

`Dialog` renders a native `<dialog>` in place. Open it modally for a confirmation that blocks interaction with the rest of the document, or modelessly for an inspector that keeps the surrounding page usable.

### API

Use `ComponentProps<typeof Dialog>` to refer to the props in TypeScript.

| Prop | Type | Default | Ownership |
| --- | --- | --- | --- |
| `children` | `Snippet` | omitted | Svelte renders the snippet directly inside the dialog. |
| `open` | `boolean \| null` | omitted | The initial state only. `true` starts modeless without moving focus. Omitted, `false`, and `null` start closed. |
| `closedby` | `'any' \| 'closerequest' \| 'none' \| null` | omitted | The browser applies its default close policy or the supplied native policy. |
| `oncancel`, `onclose` | `(event: Event & { currentTarget: HTMLDialogElement }) => void` | omitted | The browser delivers the original events. The application may veto a cancelable request or read the result on close. |
| `onbeforetoggle`, `ontoggle` | `(event: ToggleEvent & { currentTarget: HTMLDialogElement }) => void` | omitted | The browser reports transitions where supported. A cancelable opening may be vetoed and queued toggle events may coalesce. |
| Other native attributes | `HTMLDialogAttributes` | native defaults | The application supplies the ID, accessible name, content and other attributes. Dialog reserves `tabindex`, `popover`, and `aria-modal`. |
| `{@attach capture}` | `Attachment<HTMLDialogElement>` | omitted | Svelte passes the native element to the application's attachment. |

### Behavior and limits

- Give the dialog a meaningful accessible name with `aria-labelledby` referring to a visible heading, or with `aria-label`. Use `aria-describedby` for a short description and include a keyboard-reachable close control. The browser owns Tab and Shift+Tab navigation. Use one suitable `autofocus` target, such as Cancel for a destructive action.
- Use a unique ID and `command="show-modal"` with `commandfor` on a native button or Svelix `Button` in the same tree. Where commands are unavailable, use a button that calls `showModal()` on the connected dialog. For a modeless inspector, call `show()`. Close before switching modes. Calling `showModal()` on an open modeless dialog throws `InvalidStateError`.
- Read `node.open` and `node.matches(':modal')` for live state. Use native methods or invokers for changes after mount. The server renders the initial state and hydration preserves the live dialog, including invocations before hydration. To start with a modal, render it closed and have the application call `showModal()` after mount.
- By default, modal dialogs accept platform close requests such as Escape, and modeless dialogs require explicit dismissal. Where `closedby` is supported, `any` also allows clicking outside, `closerequest` allows platform requests, and `none` requires explicit dismissal. `requestClose(result?)` permits cancellation through `oncancel` even with `closedby="none"`. An internal `command="request-close"` button can also supply a `value`. Use `close(result?)` or an internal `command="close"` button for direct dismissal, which bypasses `cancel`. If `requestClose()` is unavailable, explicitly decide whether to use direct dismissal.
- A successful `<form method="dialog">` submission closes with the submitter's value and leaves the form values intact, with no network submission. Native validation or `preventDefault()` on submit can keep it open. The queued `close` event reports the result through `event.currentTarget.returnValue`. The result starts as an empty string and may persist through a close without a result. Clear it before reopening if each session needs a fresh result.
- The browser restores focus when applicable and respects focus that has moved outside a modeless dialog. If the opener is removed or the workflow continues elsewhere, use `onclose` to focus a logical destination.
- The surface uses the inherited Svelix theme, scrolls when content exceeds the viewport, and keeps native placement. Use a class to override the surface or `.confirm::backdrop` to customize the backdrop. The browser supplies the fallback backdrop where CSS color mixing is unavailable.
- Chromium 156.0.8078.79 was verified for native modal isolation, invoker commands, `requestClose()`, `closedby`, toggle events and dialog forms. Check those features separately in target browsers. If native methods or modal isolation are unavailable, offer a separate confirmation flow such as a dedicated page. Screen-reader announcements, zoom and operating system contrast settings require manual checks.
- Standard Svelte 5 compilation is sufficient. The application owns decisions about validation, persistence and what to do with the result.

### Examples

#### Modal confirmation

```svelte
<script lang="ts">
  import { Button, Dialog } from '@saku0512/svlix';
  import type { Attachment } from 'svelte/attachments';
  import '@saku0512/svlix/styles.css';

  const id = $props.id();
  let dialog: HTMLDialogElement | undefined;
  let requireExplicitChoice = $state(false);
  let result = $state('');

  const capture: Attachment<HTMLDialogElement> = (node) => {
    dialog = node;
    return () => { dialog = undefined; };
  };
</script>

<h2 id={id + '-documents'} tabindex="-1">Documents</h2>
<Button
  id={id + '-review'}
  type="button"
  command="show-modal"
  commandfor={id + '-confirm'}
  onclick={(event) => {
    if (!dialog) return;
    dialog.returnValue = '';
    if (!('commandForElement' in event.currentTarget)) dialog.showModal();
  }}
>Review deletion</Button>

<Dialog
  id={id + '-confirm'}
  class="confirm"
  aria-labelledby={id + '-confirm-title'}
  {@attach capture}
  oncancel={(event) => {
    if (requireExplicitChoice) event.preventDefault();
  }}
  onclose={(event) => {
    result = event.currentTarget.returnValue;
    if (!document.getElementById(id + '-review')) {
      document.getElementById(id + '-documents')?.focus();
    }
  }}
>
  <h2 id={id + '-confirm-title'}>Confirm deletion</h2>
  <form method="dialog">
    <label>
      <input type="checkbox" bind:checked={requireExplicitChoice} />
      Require an explicit choice
    </label>
    <Button type="button" autofocus onclick={() => dialog?.close('cancel')}>Cancel</Button>
    <Button type="submit" value="delete">Delete</Button>
  </form>
</Dialog>

<output>{result}</output>

<style>
  :global(.confirm::backdrop) {
    background-color: rgb(15 23 42 / 60%);
  }
</style>
```

#### Modeless inspector

```svelte
<script lang="ts">
  import { Button, Dialog } from '@saku0512/svlix';
  import type { Attachment } from 'svelte/attachments';
  import '@saku0512/svlix/styles.css';

  let inspector: HTMLDialogElement | undefined;
  const capture: Attachment<HTMLDialogElement> = (node) => {
    inspector = node;
    return () => { inspector = undefined; };
  };
</script>

<Button type="button" onclick={() => inspector?.show()}>Open inspector</Button>
<Dialog aria-label="Document inspector" {@attach capture}>
  <p>Document status: ready for review.</p>
  <Button type="button" onclick={() => inspector?.close()}>Close inspector</Button>
</Dialog>
```

## Popover

`Popover` renders one native `<div popover>` in place and styles it with the inherited Svelix theme. The browser places the open surface in the top layer and keeps the rest of the page interactive. Use a modal [Dialog](#dialog) when the page must wait for the user's response.

### API

Use `ComponentProps<typeof Popover>` to refer to the props in TypeScript.

| Prop | Type | Default | Ownership |
| --- | --- | --- | --- |
| `popover` | `'auto' \| 'manual'` | `'auto'` | The browser applies the selected mode. Changing modes updates the same div and follows the browser's visibility rules. |
| `children` | `Snippet` | omitted | Svelte renders the snippet directly inside the div. The content stays mounted while hidden. |
| `onbeforetoggle`, `ontoggle` | `(event: ToggleEvent & { currentTarget: HTMLDivElement }) => void` | omitted | The browser delivers the original events. |
| Other native attributes | `HTMLAttributes<HTMLDivElement>` | native defaults | The application supplies IDs, classes, styles, semantics and native callbacks as needed. |
| `{@attach capture}` | `Attachment<HTMLDivElement>` | omitted | Svelte passes the native element to the application for observation, method calls and cleanup. |

### Behavior and limits

- Give the target a stable, unique ID and use a visibly named native button or Svelix `Button` in the same tree. Set `type="button"` and `popovertarget` to that ID. The default action toggles the target. Use `popovertargetaction="show"` or `"hide"` to request a specific state.
- Auto popovers dismiss on outside interaction or Escape. Opening an unrelated auto popover closes the previous one. Related nested auto popovers can stay open together. Manual popovers can coexist with each other and with an auto popover and need a reachable hide or toggle control.
- Use `showPopover()`, `hidePopover()` and `togglePopover()` on a connected element. Read live visibility with `matches(':popover-open')`. The browser supplies method errors. Use methods when declarative invokers are unavailable and arrange focus and accessible relationships as needed.
- Opening `beforetoggle` is synchronous. Call `preventDefault()` to veto it. The browser always completes a closing transition once it delivers `beforetoggle`. The queued, noncancelable `toggle` may combine rapid changes. Both events report `oldState` and `newState`, and browsers that expose `source` can identify an invoker.
- Enter and Space activate a focused button. Opening usually leaves focus on the invoker. A suitable `autofocus` target can receive it. Tab and Shift+Tab follow the browser's sequential navigation. The browser restores focus when applicable and respects focus that has moved outside. Choose a destination after hiding a manual panel or when its invoker has been removed.
- The generic div needs no automatic name. Give controls and meaningful sections their own labels. If you assign a role that requires a name or specific keyboard behavior, implement that behavior in the application. Native invoker relationships can vary by platform.
- Children retain form ownership, values, validation and reset behavior while hidden. The surface has no form value. Open it before reporting an invalid control that needs focus.
- The surface uses the existing theme, inherits the surrounding font and scrolls when content exceeds the viewport. Browser placement is the default. Use a selector such as `.help:popover-open` to position one instance.
- Server rendering emits the mode, supplied ID and content in place. Supporting browsers start hidden. Hydration preserves a native opening and focus established before it runs. Callbacks and attachments become active during hydration.
- Chromium 156.0.8078.79 was verified for auto and manual modes, declarative invocation, both events and the event `source`. Check methods, invokers and event features separately in target browsers. Where the Popover API is unavailable, the div may render inline. Provide inline help without an inactive invoker. Screen-reader announcements, zoom and operating system contrast settings require manual checks.
- Use the standard Svelte 5 compiler. The application owns the content and decides when to open and hide it.

### Examples

#### Auto help

```svelte
<script lang="ts">
  import { onMount } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import { Button, Popover } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  const helpId = $props.id();
  let supported = $state(false);
  let help: HTMLDivElement | undefined;

  onMount(() => {
    supported = typeof HTMLElement.prototype.showPopover === 'function' &&
      CSS.supports('selector(:popover-open)');
  });

  const capture: Attachment<HTMLDivElement> = (node) => {
    help = node;
    return () => { help = undefined; };
  };
</script>

{#snippet helpText()}
  <p>Find your invoices under Billing in account settings.</p>
{/snippet}

{#if supported}
  <Button
    type="button"
    popovertarget={helpId}
    onclick={(event) => {
      if (!('popoverTargetElement' in event.currentTarget)) help?.togglePopover();
    }}
  >Billing help</Button>
  <Popover id={helpId} class="help" {@attach capture}>
    {@render helpText()}
  </Popover>
{:else}
  {@render helpText()}
{/if}

<style>
  :global(.help:popover-open) {
    inset: 2rem 1rem auto auto;
    margin: 0;
  }
</style>
```

#### Manual panel

```svelte
<script lang="ts">
  import { onMount } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import { Button, Popover } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  const openerId = $props.id();
  let supported = $state(false);
  let panel: HTMLDivElement | undefined;

  onMount(() => {
    supported = typeof HTMLElement.prototype.showPopover === 'function';
  });

  const capture: Attachment<HTMLDivElement> = (node) => {
    panel = node;
    return () => { panel = undefined; };
  };
</script>

{#snippet summary()}
  <h2>Account summary</h2>
  <p>Your next bill is due on July 1.</p>
{/snippet}

{#if supported}
  <Button id={openerId} type="button" onclick={() => panel?.showPopover()}>Open account summary</Button>
  <Popover popover="manual" {@attach capture}>
    {@render summary()}
    <Button type="button" onclick={() => {
      panel?.hidePopover();
      document.getElementById(openerId)?.focus();
    }}>Hide account summary</Button>
  </Popover>
{:else}
  {@render summary()}
{/if}
```

## Disclosure

`Disclosure` renders one native `<details>` with a visible `<summary>` first and the body directly after it. Each disclosure works independently by default.

### API

Use `ComponentProps<typeof Disclosure>` to refer to the props in TypeScript.

| Prop | Type | Default | Ownership |
| --- | --- | --- | --- |
| `summary` | `string \| Snippet` | required | The application supplies a meaningful visible name as text or a zero-argument snippet. Svelte escapes strings as text. |
| `children` | `Snippet` | omitted | Svelte renders the body once, including while collapsed. Supply ordinary flow content. |
| `open` / `bind:open` | `boolean` | omitted, starts closed | A supplied boolean sets the initial state and later changed values. Native activation can change the live state. `bind:open` also updates the parent after native delivery. Initialize the binding to a defined boolean. |
| `name` | `string \| null` | omitted | The application opts into native exclusivity with an exact, shared name. |
| `ontoggle` | `(event: ToggleEvent & { currentTarget: HTMLDetailsElement }) => void` | omitted | The browser delivers the original noncancelable event. Read `event.currentTarget.open` for live state and `oldState` and `newState` for the queued transition. |
| Other native attributes | `HTMLDetailsAttributes` | native defaults | Svelte forwards attributes and callbacks to the details element. |
| `{@attach capture}` | `Attachment<HTMLDetailsElement>` | omitted | Svelte gives the application the native node for observation and cleanup. |

### Behavior and limits

- Tab reaches the summary. Enter, Space and pointer activation toggle it. Tab and Shift+Tab include visible body controls. Use concise summary text and hide decorative icons with `aria-hidden="true"`. Keep competing links and controls in the body. Move focus to an appropriate visible summary before application code collapses a focused descendant.
- A constant `open` prop allows native edits. Returning a one-way prop to `undefined` preserves the live state. With `bind:open`, read the synchronized parent value after native event delivery and the Svelte update. The browser may coalesce rapid changes into one `toggle`.
- Absent, `undefined`, `null` and empty names omit the attribute. All other strings are used verbatim, including surrounding spaces and whitespace-only names. Equal names in the same tree can group Svelix and plain `<details>` together. Distinct names stay independent. A reader can close the last open section.
- Use independent sections when readers need to compare answers side by side. For an exclusive group, use a visible heading and a name unique to that group. Supply at most one initially open member and avoid nesting members with the same name or issuing competing writes.
- The browser keeps collapsed controls mounted, with their values, validation, submission and native reset behavior intact. The group name contributes no form data. Reset leaves `open` as it was. Make invalid controls discoverable and open their section when they need focus.
- The native marker, theme tokens and visible keyboard focus apply by default. Use a class and a selector such as `.faq[open] > summary` to customize expanded spacing. Render static text when interaction is unavailable. Details has no disabled mode.
- Server rendering emits `open` only for true. Hydration preserves the live state and updates defined bindings, including after an early native toggle. Use ordinary Svelte 5 compilation with the shared stylesheet.
- Chromium 156.0.8078.79 was verified for summary activation and exact native name grouping. Where grouping is unavailable, the sections can open independently. Show essential content inline if native details and summary interaction is unavailable. Screen-reader announcements, zoom and operating system contrast settings require manual checks.

### Examples

#### Independent answers

```svelte
<script lang="ts">
  import { Disclosure } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';
</script>

<h2>Compare delivery options</h2>
<Disclosure summary="Standard delivery" open>
  <p>Arrives in three to five business days.</p>
</Disclosure>
<Disclosure summary="Express delivery">
  <p>Arrives on the next business day.</p>
</Disclosure>
```

#### Exclusive answers

```svelte
<script lang="ts">
  import { Disclosure } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  const id = $props.id();
  const group = id + '-billing';
  let invoiceOpen = $state(true);
  let paymentOpen = $state(false);
</script>

<h2>Billing questions</h2>
<Disclosure summary="Where are my invoices?" name={group} bind:open={invoiceOpen}>
  <p>Open Billing in account settings to download invoices.</p>
</Disclosure>
<Disclosure name={group} bind:open={paymentOpen}>
  {#snippet summary()}<span aria-hidden="true">★</span> How can I update payment details?{/snippet}
  <p>Choose Payment methods in account settings.</p>
</Disclosure>

<p>Invoice answer is {invoiceOpen ? 'expanded' : 'collapsed'}.</p>
```

## Select

Select renders one native `<select>`. Supply `<option>` elements directly or group them with labeled `<optgroup>` elements. Use a visible wrapping label or match a label's `for` with a unique `id`.

### API

| Prop | Type | Default | Ownership |
| --- | --- | --- | --- |
| `children` | `Snippet` | Omitted | Your options render directly inside the select. Omission gives an empty list. |
| `multiple` | `true` or `false \| null` | Omitted, single | Choose a known mode. Use separate Svelte branches to switch modes. |
| `size` | `number \| null` | Browser default | Forwarded as written. The browser determines display size. |
| `value`, `bind:value` | `string`, `string \| null` or `string[]` | Omitted | Only `value` is bindable. Choose the model below and initialize a binding to a defined value. |
| `defaultValue` | Same model as `value` | Initial defined `value`, otherwise native defaults | Sets the reset selection for this mount. Arrays are copied. |
| `oninput`, `onchange`, `oninvalid` | Native `Event` callbacks with `currentTarget: HTMLSelectElement` | Omitted | Read the native node during delivery. The binding updates on change. |
| Other native attributes and attachments | `HTMLSelectAttributes`, `Attachment<HTMLSelectElement>` | Native defaults | Includes `name`, `form`, `autocomplete`, `required`, `disabled`, ARIA, `class` and `style`. Select has no `readonly`. |

Use `ComponentProps<typeof Select>` from `svelte` for the prop type. Use callback props and the exact spelling `defaultValue`.

### Behavior and limits

For single selection, match the binding to the **display size**. TypeScript requires a numeric size for nullable values. It cannot prove how the browser parses the number or distinguish a one-way string from a string binding.

| Single-select `size` | Native behavior | Supported binding |
| --- | --- | --- |
| Omitted, `undefined`, `null` or `1` | Compact | `string` |
| `2`, `3` or another valid positive HTML integer above one | Larger list | `string \| null` |
| `size={1.5}` | Invalid integer, parsed prefix gives one | `string` while compact |
| `size={2.5}` | Invalid integer, parsed prefix gives two | Neither string nor nullable binding. Native use and one-way strings are supported. |
| `0`, `-1`, `NaN` or `Infinity` | Invalid positive integer | `string` only if compact, otherwise no binding |

In a larger single list, `null` clears selection. Both no selection and a real empty-valued option report `.value === ''`. Check `selectedIndex`. Index `-1` contributes no form entry and fails `required`. A selected, enabled empty option contributes `''` and satisfies a required larger list. In a required compact select, make the first option a direct empty-valued placeholder. That placeholder fails validation.

For `multiple` use an array of distinct strings. A change or successful reset writes a fresh array in option order. Read `selectedOptions` for all selections and `FormData.getAll(name)` for submitted values. The scalar `.value` reports only the first selection. Disabled options and disabled groups are excluded from submission. Disabled controls, including those in disabled fieldsets, skip focus, validation and submission. An empty or missing name contributes no value.

With neither value prop, native `selected` attributes supply the defaults. Option text can supply the value. A compact single select normally falls back to the first enabled option. Larger and multiple lists may start empty.

With either value prop, give each option an explicit unique string value and omit option-level `selected`. Keep matches for live and reset strings present on the server and client. You can add and reorder options. When removing a choice, update the live model with the options. Remount if you remove a reset choice or need a new baseline.

With only `defaultValue` the browser owns edits. A defined one-way `value` applies initially and when it changes. Edits and resets stay visible until a changed input arrives. Setting an unbound input to `undefined` releases the current selection. Keep two-way bindings defined throughout.

An explicit `defaultValue` wins on reset, including `''`, `null` in a larger single list or `[]` in multiple mode. Later prop updates leave the original reset baseline intact. Reset buttons and `form.reset()` use the current form owner. Read the synchronized binding after the native default action and deferred update. A newer edit or observable parent change wins. Assigning the same string while Svelte still holds it leaves the reset in effect. Canceled and synthetic resets have no effect. Parent writes and resets generate no input or change events.

Server HTML marks the initial live options as selected. With `value="pro" defaultValue="basic"`, reset before hydration restores Pro. In-place hydration preserves early edits, adopts them into bindings and installs Basic as the reset default. Standard Svelte compilation suffices. Local JavaScript tracks prop and option changes, hydration and form resets.

Tab moves between controls. The browser provides arrows, type-ahead, the picker, indicator and multiple-selection gestures. In Chromium 156.0.8078.79 on Linux, Ctrl-click extended multiple selection and retained an already selected single-list option. The tests exercised single-list clearing through a parent write and DOM deselection with synthetic change. Native clearing gestures on other platforms, picker shortcuts, screen readers, zoom and OS contrast modes still need manual verification.

Scoped styles use the shared surface, border, focus, disabled and danger tokens. Override them with a class or local tokens. Native validity works independently of `:user-invalid` support. For application errors, set `aria-invalid="true"` and connect visible instructions or error text with `aria-describedby`. Your application owns submission and validation timing.

### Examples

#### Compact choice and a native default

```svelte
<script lang="ts">
  import { Select } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let plan = $state('pro');
</script>

<form method="get">
  <label>Plan
    <Select name="plan" required bind:value={plan} defaultValue="basic">
      <option value="">Choose a plan</option>
      <option value="basic">Basic</option>
      <option value="pro">Pro</option>
      <option value="legacy" disabled>Legacy</option>
    </Select>
  </label>
  <label>Billing
    <Select name="billing">
      <option>Monthly</option>
      <option selected>Annual</option>
    </Select>
  </label>
  <button type="submit">Apply</button>
  <button type="reset">Restore defaults</button>
</form>
```

#### Nullable single list

```svelte
<script lang="ts">
  import { Select } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  const id = $props.id();
  let region = $state<string | null>(null);
</script>

<form method="get">
  <label for={id}>Region</label>
  <Select {id} name="region" size={3} required bind:value={region}>
    <option value="">Any region</option>
    <option value="east">East</option>
    <option value="west">West</option>
  </Select>
  <button type="button" onclick={() => (region = null)}>Clear selection</button>
  <button type="submit">Search</button>
  <button type="reset">Reset</button>
</form>
```

#### Multiple choices

```svelte
<script lang="ts">
  import { Select } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let topics = $state<string[]>([]);
  let submitted = $state<string[]>([]);
</script>

<form onsubmit={(event) => {
  event.preventDefault();
  submitted = new FormData(event.currentTarget).getAll('topic').map(String);
}}>
  <label>Topics
    <Select name="topic" multiple bind:value={topics}>
      <optgroup label="News">
        <option value="events">Events</option>
        <option value="jobs">Jobs</option>
      </optgroup>
    </Select>
  </label>
  <button type="submit">Preview</button>
  <button type="reset">Clear choices</button>
  <output>{submitted.join(', ')}</output>
</form>
```

## Textarea

Textarea renders one native `<textarea>`. Supply plain text through props and give the editor a visible label. Use a wrapping label or match its `for` to the editor's unique `id`.

### API

| Prop | Type | Default | Ownership |
| --- | --- | --- | --- |
| `value`, `bind:value` | `string` | Omitted | Only `value` is bindable. Initialize a binding to a string and keep it defined. |
| `defaultValue` | `string` | Initial defined `value`, otherwise `''` | Sets the reset text for this mount. An explicit empty string counts. |
| `onbeforeinput` | Native `InputEvent` callback | Omitted | Cancel a cancelable edit with `preventDefault()`. |
| `oninput`, `onchange`, `oninvalid` | Native `Event` callbacks | Omitted | Read `event.currentTarget.value` during delivery. The binding follows input. |
| `oncompositionstart`, `oncompositionupdate`, `oncompositionend` | Native `CompositionEvent` callbacks | Omitted | The browser controls event order and composition data. |
| Other native attributes and attachments | `HTMLTextareaAttributes`, `Attachment<HTMLTextAreaElement>` | Native defaults | Includes `name`, `form`, `rows`, `cols`, `wrap`, `dirname`, `autocomplete`, `placeholder`, length constraints, ARIA, `class` and `style`. |

Use `ComponentProps<typeof Textarea>` from `svelte`. Each callback targets an `HTMLTextAreaElement`. Use the exact spelling `defaultValue` and callback props. Children, numeric values, arrays and `null` are unsupported.

### Behavior and limits

Omit `value` for browser-owned editing. The field starts with `defaultValue` or empty text. A one-way `value` applies initially and when changed. Edits and resets stay visible across unrelated updates. Passing `undefined` releases the current text to the browser. A later defined input resumes updates.

With `bind:value`, each native input updates the model, including input during composition. Read the settled model after Svelte updates. Text retains whitespace and the live DOM string uses LF line breaks. The component adds no formatting, debounce or final input event. A committed edit fires native `change` on blur. Parent writes and resets generate no input or change events.

A successful control with a nonempty name submits its text, even `''`. The browser handles wrapping, line endings and direction entries. Use `form` to associate an external editor with a form by ID. Readonly controls stay focusable and submit their text without allowing edits or participating in validation. Disabled controls, including those in disabled fieldsets, skip focus, validation and submission.

Reset buttons and `form.reset()` use the current form owner. The reset text is frozen on mount, even if either prop later changes. Remount to choose a new baseline. Canceled and synthetic resets leave edits alone. Binding updates follow the native reset action in a later task. A newer edit or observable parent write wins. For a draft of `'Edited'` with default `'Original'`, assigning `'Revised'` immediately after reset wins. Reassigning `'Edited'` while Svelte still holds it lets reset finish. Once the model reads `'Original'`, assigning `'Edited'` applies again.

Server HTML contains the escaped draft as text. A reset before hydration restores that draft. Hydration preserves early edits, focus and selection, adopts the live text into a binding and installs any distinct reset default. Standard Svelte compilation suffices. Local JavaScript synchronizes the native control and its binding.

Use `required` for nonempty text and `minlength` and `maxlength` for native length checks on edits. Link visible instructions and errors with `aria-describedby`. Use `aria-invalid="true"` for application errors. Scoped styles use shared surface, border, focus, muted and danger tokens. Override them with local tokens or a class. Native validity and application error styling work even without `:user-invalid` support.

Enter adds a line, Tab moves focus and the browser handles selection, paste and resizing. The control requires native textarea and form behavior. Chromium 156.0.8078.79 on Linux exercised keyboard paste and DevTools composition updates and commit. Synthetic composition events checked forwarding only. Physical input methods, screen readers, zoom and OS contrast settings still need manual checks.

### Examples

```svelte
<script lang="ts">
  import { Textarea } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let draft = $state('First line\nSecond line');
  let preview = $state('');
</script>

<form onsubmit={(event) => {
  event.preventDefault();
  preview = String(new FormData(event.currentTarget).get('notes'));
}}>
  <label>Notes
    <Textarea name="notes" rows={5} maxlength={500} bind:value={draft} defaultValue="Original" />
  </label>
  <label>Optional comment <Textarea name="comment" /></label>
  <label>Author <Textarea name="author" readonly value="Ada" /></label>
  <label>Private draft <Textarea name="private" disabled /></label>
  <button type="button" onclick={() => (draft = '')}>Clear notes</button>
  <button type="reset">Reset</button>
  <button type="submit">Preview</button>
  <output>{preview}</output>
</form>
```
