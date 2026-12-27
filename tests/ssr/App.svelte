<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import {
    Button,
    Checkbox,
    Dialog,
    Input,
    Label,
    Popover,
    Radio,
    RadioGroup,
    Separator
  } from '@saku0512/svlix';
  import '@saku0512/svlix/styles.css';

  let { initialEmail = 'ada@example.com' }: { initialEmail?: string } = $props();

  let clicks = $state(0);
  // Seed from prop once so defaultValue/reset and live binding both work after hydration.
  let email = $state((() => initialEmail)());
  let accepted = $state(false);
  let partial = $state(true);
  let plan = $state<string | null>('pro');
  let mode = $state<string | null>('light');
  let sepOrientation = $state<'horizontal' | 'vertical'>('vertical');
  let sepDecorative = $state(false);

  let freshInspector = $state(false);
  let dialogAttachments = $state(0);
  let dialogEvents = $state<string[]>([]);
  const captureDialog: Attachment<HTMLDialogElement> = (node) => {
    untrack(() => { dialogAttachments += 1; });
    node.dataset.capturedDialog = String(!node.hasAttribute('data-svelix-ssr'));
    return () => { delete node.dataset.capturedDialog; };
  };

  let popoverAttachments = $state(0);
  let popoverEvents = $state<string[]>([]);
  const capturePopover: Attachment<HTMLDivElement> = (node) => {
    untrack(() => { popoverAttachments += 1; });
    node.dataset.capturedPopover = 'true';
    return () => { delete node.dataset.capturedPopover; };
  };

  onMount(() => {
    document.body.dataset.hydrated = 'true';
  });
</script>

<main data-svelix-theme="light">
  <form id="ssr-form" onsubmit={(event) => event.preventDefault()}>
    <Label id="ssr-label" for="ssr-email">Account email</Label>
    <Input
      id="ssr-email"
      name="email"
      type="email"
      autocomplete="email"
      required
      bind:value={email}
      defaultValue={initialEmail}
    />

    <Separator id="ssr-sep-dynamic" orientation={sepOrientation} decorative={sepDecorative} />
    <Separator id="ssr-sep-decorative" decorative />

    <Label id="ssr-checkbox-label">
      <Checkbox
        id="ssr-checkbox"
        name="accepted"
        value="yes"
        bind:checked={accepted}
        bind:indeterminate={partial}
      />
      Accept terms
    </Label>

    <RadioGroup id="ssr-plan-group" legend="Billing plan" name="plan" bind:value={plan}>
      <Label><Radio id="ssr-plan-basic" value="basic" /> Basic</Label>
      <Label><Radio id="ssr-plan-pro" value="pro" /> Pro</Label>
    </RadioGroup>

    <RadioGroup id="ssr-unnamed-group" legend="Display mode" bind:value={mode}>
      <Label><Radio id="ssr-unnamed-light" value="light" /> Light</Label>
      <Label><Radio id="ssr-unnamed-dark" value="dark" /> Dark</Label>
    </RadioGroup>

    <Button id="ssr-count-btn" type="button" onclick={() => (clicks += 1)}>
      Count ({clicks})
    </Button>
    <Button
      id="ssr-toggle-sep"
      type="button"
      variant="secondary"
      onclick={() => {
        sepOrientation = sepOrientation === 'vertical' ? 'horizontal' : 'vertical';
        sepDecorative = !sepDecorative;
      }}
    >Toggle divider</Button>
    <Button id="ssr-reset-btn" type="reset" variant="ghost">Reset</Button>
  </form>

  <output id="ssr-clicks-out">{clicks}</output>
  <output id="ssr-email-out">{email}</output>
  <output id="ssr-accepted-out">{String(accepted)}</output>
  <output id="ssr-partial-out">{String(partial)}</output>
  <output id="ssr-plan-out">{JSON.stringify(plan)}</output>
  <output id="ssr-mode-out">{JSON.stringify(mode)}</output>

  <Button id="ssr-review" type="button" command="show-modal" commandfor="ssr-confirm">Review</Button>
  <Dialog
    id="ssr-confirm"
    aria-labelledby="ssr-confirm-label"
    onbeforetoggle={(event) => dialogEvents.push(event.type)}
    ontoggle={(event) => dialogEvents.push(event.type)}
    onclose={(event) => dialogEvents.push(event.type)}
    {@attach captureDialog}
  >
    <h2 id="ssr-confirm-label">Confirm deletion</h2>
    <Button id="ssr-dialog-cancel" type="button" autofocus command="close" commandfor="ssr-confirm">Cancel</Button>
  </Dialog>
  <Dialog id="ssr-inspector" aria-label="Inspector" open data-updated={freshInspector} style="position: relative; margin: 0" {@attach captureDialog}>
    <Button id="ssr-inspector-close" type="button" command="close" commandfor="ssr-inspector">Close inspector</Button>
  </Dialog>
  <Dialog id="ssr-dialog-collision" aria-label="Marker collision" data-svelix-ssr="user" data-updated={freshInspector} />
  <Button id="ssr-mount-inspector" type="button" onclick={() => (freshInspector = !freshInspector)}>Toggle new inspector</Button>
  {#if freshInspector}
    <Dialog id="ssr-fresh-inspector" aria-label="New inspector" open style="position: relative; margin: 0" />
  {/if}
  <output id="ssr-dialog-attachments">{dialogAttachments}</output>
  <output id="ssr-dialog-events">{JSON.stringify(dialogEvents)}</output>

  <section id="ssr-popover-example">
    <Button id="ssr-help-trigger" type="button" popovertarget="ssr-help">Help</Button>
    <Popover
      id="ssr-help"
      onbeforetoggle={(event) => popoverEvents.push(event.type)}
      ontoggle={(event) => popoverEvents.push(event.type)}
      {@attach capturePopover}
    >
      <p id="ssr-help-text">Find your billing settings.</p>
      <Button id="ssr-help-hide" type="button" popovertarget="ssr-help" popovertargetaction="hide">Hide help</Button>
    </Popover>
    <Popover id="ssr-panel" popover="manual"><p id="ssr-panel-text">Account summary</p></Popover>
  </section>
  <output id="ssr-popover-attachments">{popoverAttachments}</output>
  <output id="ssr-popover-events">{JSON.stringify(popoverEvents)}</output>
</main>
