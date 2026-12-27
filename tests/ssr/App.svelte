<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import {
    Button,
    Checkbox,
    Dialog,
    Disclosure,
    Input,
    Label,
    Popover,
    Radio,
    RadioGroup,
    Select,
    Separator,
    Textarea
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

  let faqOpen = $state(true);
  let peerOpen = $state(false);
  let freshDisclosure = $state(false);
  let showDisclosureCollision = $state(true);
  let disclosureEvents = $state<string[]>([]);
  const disclosureNames = {
    undefined: undefined, null: null, empty: '', faq: 'faq', upper: 'FAQ',
    padded: ' faq ', space: ' ', spaces: '  '
  };
  const captureDisclosure: Attachment<HTMLDetailsElement> = (node) => {
    node.dataset.capturedDisclosure = JSON.stringify([
      node.open, node.getAttribute('data-svelix-ssr'), node.hasAttribute('data-svelix-ssr-x')
    ]);
    return () => { delete node.dataset.capturedDisclosure; };
  };

  function onDisclosureToggle(event: ToggleEvent & { currentTarget: HTMLDetailsElement }) {
    disclosureEvents.push(`${event.currentTarget.id}:${event.oldState}:${event.newState}`);
  }

  onMount(() => {
    document.body.dataset.hydrated = 'true';
  });

  let selectedPlan = $state('pro');
  let selectedList = $state<string | null>('pro');
  let selectedNull = $state<string | null>(null);
  let selectedMany = $state(['pro', 'basic']);
  let mountedSelect = $state(false);
  let notes = $state('Edited');
  let freshNotes = $state('Edited');
  let showNotes = $state(false);
  let noteEvents = $state(0);
  const escapedNotes = '\r\n<& </textarea>\rText';
  const captureTextarea: Attachment<HTMLTextAreaElement> = (node) => {
    node.dataset.textAtAttachment = JSON.stringify([node.value, node.defaultValue]);
    node.dataset.selectionAtAttachment = JSON.stringify([node.selectionStart, node.selectionEnd, node.selectionDirection]);
    return () => {
      delete node.dataset.textAtAttachment;
      delete node.dataset.selectionAtAttachment;
    };
  };
  let selectEvents = $state<string[]>([]);
  const captureSelect: Attachment<HTMLSelectElement> = (node) => {
    node.dataset.capturedSelect = JSON.stringify([node.selectedIndex, node.hasAttribute('data-svelix-ssr-x')]);
    return () => { delete node.dataset.capturedSelect; };
  };
  function logSelect(event: Event & { currentTarget: HTMLSelectElement }) {
    selectEvents.push(event.currentTarget.id + ':' + event.type);
  }
  const sizes = [{}, { size: undefined }, { size: null }, { size: 1 }, { size: 2 }, { size: 3 },
    { size: 1.5 }, { size: 2.5 }, { size: 0 }, { size: -1 }, { size: NaN }, { size: Infinity }];
  let compactSizes = $state(sizes.map(() => 'pro'));
  let largerSizes = $state<(string | null)[]>(sizes.map(() => 'pro'));
  let sizeInput = $state('pro');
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

  {#snippet peerSummary()}
    <span aria-hidden="true">★</span> Second answer
  {/snippet}

  <section id="ssr-disclosures">
    <Disclosure id="ssr-faq" summary="A < B" name="faq" bind:open={faqOpen}
      ontoggle={onDisclosureToggle} {@attach captureDisclosure}>
      <p id="ssr-faq-text">First answer</p>
      <span id="ssr-faq-extra">More information</span>
    </Disclosure>
    <Disclosure id="ssr-peer" summary={peerSummary} name="faq" bind:open={peerOpen}
      ontoggle={onDisclosureToggle} {@attach captureDisclosure} />
    <Disclosure id="ssr-expanded" summary="Initially expanded" open data-updated={freshDisclosure}
      ontoggle={onDisclosureToggle} {@attach captureDisclosure}>Initially visible answer</Disclosure>
    {#if showDisclosureCollision}
      <Disclosure id="ssr-disclosure-collision" summary="Caller-owned marker" data-svelix-ssr="user"
        data-updated={freshDisclosure} {@attach captureDisclosure} />
    {/if}
    <Disclosure id="ssr-disc-name-absent" summary="Absent name" open={false} />
    {#each Object.entries(disclosureNames) as [label, name] (label)}
      <Disclosure id={`ssr-disc-name-${label}`} summary={label} {name} />
    {/each}
    <Button id="ssr-disclosure-write" type="button" onclick={() => { peerOpen = false; faqOpen = true; }}>Show first answer</Button>
    <Button id="ssr-mount-disclosure" type="button" onclick={() => (freshDisclosure = !freshDisclosure)}>Toggle fresh disclosure</Button>
    <Button id="ssr-remount-disclosure" type="button" onclick={() => (showDisclosureCollision = !showDisclosureCollision)}>Toggle marker fixture</Button>
    {#if freshDisclosure}
      <Disclosure id="ssr-fresh-disclosure" summary="Fresh and expanded" open {@attach captureDisclosure} />
    {/if}
    <output id="ssr-disc-model" hidden>{JSON.stringify([faqOpen, peerOpen])}</output>
    <output id="ssr-disc-events" hidden>{JSON.stringify(disclosureEvents)}</output>
  </section>

  <form id="ssr-selects">
    <label for="ssr-select-plan">Plan</label>
    <Select id="ssr-select-plan" name="plan" bind:value={selectedPlan} defaultValue="basic"
      oninput={logSelect} onchange={logSelect} {@attach captureSelect}>{@render prices()}</Select>
    <Select id="ssr-select-list" name="list" size={3} bind:value={selectedList} data-svelix-ssr="user"
      data-update={mountedSelect} oninput={logSelect} onchange={logSelect} {@attach captureSelect}>
      <option value="">None</option>{@render prices()}
    </Select>
    <Select id="ssr-select-null" name="empty" size={3} bind:value={selectedNull}
      oninput={logSelect} onchange={logSelect}>{@render prices()}</Select>
    <Select id="ssr-select-many" name="many" multiple bind:value={selectedMany} defaultValue={['basic']}
      oninput={logSelect} onchange={logSelect}>{@render prices()}</Select>
    <Select id="ssr-select-default" defaultValue="pro">{@render prices()}</Select>
    <Select id="ssr-select-native"><option>First</option><option selected>Second</option></Select>
    <button type="button" id="ssr-select-new" onclick={() => (mountedSelect = !mountedSelect)}>Toggle new</button>
    {#if mountedSelect}
      <Select id="ssr-select-fresh" size={3} value="pro" defaultValue={null} data-svelix-ssr="user"
        {@attach captureSelect}>{@render prices()}</Select>
    {/if}
    <output id="ssr-select-model" hidden>{JSON.stringify({
      selectedPlan, selectedList, selectedNull, selectedMany, selectEvents, compactSizes, largerSizes, sizeInput
    }, (_, value) => value === undefined ? 'undefined' : value)}</output>
    {#snippet prices()}
      <option value="basic">Basic</option>
      <option value="pro">Pro</option>
    {/snippet}

    {#snippet peerPrices(preselected: boolean)}
      <option value="basic">Basic</option>
      {#if preselected}
        <option value="pro" selected>Pro</option>
      {:else}
        <option value="pro">Pro</option>
      {/if}
    {/snippet}

    {#each sizes as attrs, i (i)}
      {@const nativeSize: Record<string, string> = attrs.size == null ? {} : { size: String(attrs.size) }}
      {#each ['native', 'one-way', 'bound'] as mode (mode)}
        {#if i !== 7 || mode !== 'bound'}
          {@const id = `ssr-sel-size-${i}-${mode}`}
          {@const peer = `ssr-sel-native-${i}-${mode}`}
          {#if mode === 'native'}
            <Select {id} name={id} {...attrs}>{@render prices()}</Select>
          {:else if mode === 'one-way'}
            <Select {id} name={id} {...attrs} value={sizeInput} defaultValue="basic">{@render prices()}</Select>
          {:else if attrs.size === 2 || attrs.size === 3}
            <Select {id} name={id} size={attrs.size} bind:value={largerSizes[i]}>{@render prices()}</Select>
          {:else}
            <Select {id} name={id} {...attrs} bind:value={compactSizes[i]}>{@render prices()}</Select>
          {/if}
          <select id={peer} name={peer} {...nativeSize}>{@render peerPrices(mode !== 'native')}</select>
        {/if}
      {/each}
    {/each}
    <button type="button" id="ssr-sel-size-write" onclick={() => {
      sizeInput = 'basic';
      compactSizes.fill('basic');
      largerSizes.fill('basic');
    }}>Choose Basic</button>
  </form>
  <form id="ssr-editor">
    <label for="ssr-notes">Notes</label>
    <Textarea id="ssr-notes" name="notes" bind:value={notes} defaultValue="Original"
      oninput={() => noteEvents++} onchange={() => noteEvents++} {@attach captureTextarea} />
    <Textarea id="ssr-notes-default" defaultValue={escapedNotes} />
    <Textarea id="ssr-notes-empty" />
    <button type="button" id="ssr-add-notes" onclick={() => (showNotes = true)}>Add notes</button>
    {#if showNotes}
      <Textarea id="ssr-fresh-notes" bind:value={freshNotes} defaultValue="Original" />
    {/if}
    <output id="ssr-notes-model">{JSON.stringify({ notes, noteEvents, freshNotes })}</output>
  </form>
</main>
