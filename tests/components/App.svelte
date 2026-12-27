<script lang="ts">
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
  } from '../../src/lib/index.js';

  let keyboardActivations = $state(0);
  let disabledActivations = $state(0);
  let submissions = $state(0);
  let lastSubmitter = $state('');
  let boundValue = $state<string>();
  let accepted = $state(false);
  let size = $state('m');
  let toppings = $state<string[]>([]);
  let toppingChanges = $state(0);
  let moveableGroup = $state<string[]>(['x']);
  let moveableFormId = $state('form-a');
  let isolatedGroupA = $state<string[]>([]);
  let isolatedGroupB = $state<string[]>([]);
  let sameFormGroupOne = $state<string[]>([]);
  let sameFormGroupTwo = $state<string[]>([]);
  let crossFormSharedGroup = $state<string[]>([]);
  let showMountableGroup = $state(true);
  let mountableGroup = $state<string[]>([]);
  let uploads = $state<FileList | undefined>();
  let dynamicType = $state<'text' | 'checkbox'>('text');
  let dynamicText = $state('switchable');
  let dynamicChecked = $state(false);
  let cbControlled = $state(false);
  let cbIndeterminate = $state(true);
  let cbChanges = $state(0);
  let rgPlan = $state('pro');
  let rgChanges = $state(0);
  let rgSubmissions = $state(0);
  let rgUnnamed = $state('first');
  let rgCrossOwner = $state<string | null>('a');
  let rgDefaultVal = $state('custom');
  let rgExplicitUnchecked = $state<string | null>('a');
  let rgNullable = $state<string | null>(null);
  let rgOuterNested = $state<string | null>('outer-a');
  let rgInnerNested = $state<string | null>('inner-a');
  let rgExternalValue = $state<string | null>('ext-a');
  let labelClicks = $state(0);
  let labelWrappedChecked = $state(false);
  let dynamicSepOrientation = $state<'horizontal' | 'vertical'>('horizontal');
  let dynamicSepDecorative = $state(false);

  const untypedConflictingSpread: Record<string, unknown> = {
    role: 'button',
    'aria-hidden': 'true',
    'aria-orientation': 'vertical',
    tabindex: 0,
    autofocus: true,
    contenteditable: 'true'
  };

  let inspectorOpen = $state(true);
  let inactiveDialogOpen = $state<boolean | null>(null);
  let showDialogReview = $state(true);
  let mountDialog = $state(true);
  let dialogNode = $state.raw<HTMLDialogElement>();
  let dialogCleanups = $state(0);
  let dialogOutsideClicks = $state(0);
  let cancelDialogRequest = $state(false);
  let cancelDialogOpening = $state(false);
  let cancelDialogCommand = $state(false);
  let cancelDialogSubmit = $state(false);
  let dialogSubmits = $state(0);
  let dialogResets = $state(0);
  const closePolicies = [null, 'any', 'closerequest', 'none'] as const;
  let closePolicy = $state<(typeof closePolicies)[number]>(null);

  const captureInspector: Attachment<HTMLDialogElement> = (node) => {
    node.dataset.openAtAttachment = String(node.open);
  };

  const untypedDialogSpread: Record<string, unknown> = {
    tabIndex: 0,
    PoPoVeR: 'auto',
    OPEN: true,
    'ARIA-MODAL': 'false'
  };
  const dialogEvents = $state<{
    listener: string;
    type: string;
    identity: number;
    target: string;
    currentTarget: string;
    cancelable: boolean;
    canceled: boolean;
    open: boolean;
    modal: boolean;
    value: string;
    transition: string | null;
  }[]>([]);
  const dialogEventIds = new WeakMap<Event, number>();
  let dialogEventId = 0;
  function recordDialogEvent(listener: string, event: Event & { currentTarget: HTMLDialogElement }) {
    const node = event.currentTarget;
    let identity = dialogEventIds.get(event);
    if (identity === undefined) dialogEventIds.set(event, (identity = ++dialogEventId));
    dialogEvents.push({
      listener,
      type: event.type,
      identity,
      target: event.target instanceof HTMLElement ? event.target.id : '',
      currentTarget: node.id,
      cancelable: event.cancelable,
      canceled: event.defaultPrevented,
      open: node.open,
      modal: node.matches(':modal'),
      value: node.returnValue,
      transition: 'oldState' in event && 'newState' in event
        ? `${event.oldState}:${event.newState}` : null
    });
  }

  const captureDialog: Attachment<HTMLDialogElement> = (node) => {
    dialogNode = node;
    // Register before the callback's bubble phase without changing the event.
    const observe = (event: Event) => {
      if (event.currentTarget === node) {
        recordDialogEvent('native', event as Event & { currentTarget: HTMLDialogElement });
      }
    };
    const command = (event: Event) => {
      if (cancelDialogCommand) event.preventDefault();
      observe(event);
    };
    const types = ['beforetoggle', 'toggle', 'cancel', 'close'];
    for (const type of types) node.addEventListener(type, observe, true);
    node.addEventListener('command', command);
    return () => {
      for (const type of types) node.removeEventListener(type, observe, true);
      node.removeEventListener('command', command);
      dialogNode = undefined;
      dialogCleanups += 1;
    };
  };

  function onDialogCancel(event: Event & { currentTarget: HTMLDialogElement }) {
    if (cancelDialogRequest) event.preventDefault();
    recordDialogEvent('callback', event);
  }

  function onDialogBeforeToggle(event: ToggleEvent & { currentTarget: HTMLDialogElement }) {
    if (cancelDialogOpening && event.newState === 'open') event.preventDefault();
    recordDialogEvent('callback', event);
  }

  let popoverMode = $state<'auto' | 'manual' | undefined>();
  let mountPopover = $state(true);
  let inlineHelp = $state(typeof HTMLElement === 'undefined' || !('showPopover' in HTMLElement.prototype));
  let popoverNode = $state.raw<HTMLDivElement>();
  let popoverCleanups = $state(0);
  let popoverSubmissions = $state<Record<string, FormDataEntryValue>[]>([]);
  let popoverResets = $state(0);
  let popoverInvalid = $state(0);
  let vetoPopover = $state(false);
  let popoverEvents = $state<{
    listener: string;
    identity: number;
    type: string;
    target: string;
    currentTarget: string;
    cancelable: boolean;
    canceled: boolean;
    open: boolean;
    oldState: string;
    newState: string;
    source: string | null;
  }[]>([]);
  let popoverSurfaceEvents = $state<string[]>([]);
  const popoverEventIds = new WeakMap<Event, number>();
  let popoverEventId = 0;

  function recordPopoverEvent(listener: string, node: HTMLDivElement, event: ToggleEvent) {
    let identity = popoverEventIds.get(event);
    if (identity === undefined) popoverEventIds.set(event, (identity = ++popoverEventId));
    popoverEvents.push({
      listener, identity, type: event.type,
      target: event.target instanceof HTMLElement ? event.target.id : '',
      currentTarget: node.id,
      cancelable: event.cancelable,
      canceled: event.defaultPrevented,
      open: node.matches(':popover-open'),
      oldState: event.oldState,
      newState: event.newState,
      source: event.source instanceof HTMLElement ? event.source.id : null
    });
  }

  const capturePopover: Attachment<HTMLDivElement> = (node) => {
    popoverNode = node;
    const observe = (event: Event) => recordPopoverEvent('native', node, event as ToggleEvent);
    node.addEventListener('beforetoggle', observe, true);
    node.addEventListener('toggle', observe, true);
    return () => {
      node.removeEventListener('beforetoggle', observe, true);
      node.removeEventListener('toggle', observe, true);
      popoverNode = undefined;
      popoverCleanups += 1;
    };
  };

  function beforePopoverToggle(event: ToggleEvent & { currentTarget: HTMLDivElement }) {
    if (vetoPopover) event.preventDefault();
    recordPopoverEvent('callback', event.currentTarget, event);
  }

  let disclosureInput = $state<boolean | undefined>(true);
  let disclosureConfig = $state({ open: true, title: 'first' });
  let disclosureConfigToggles = $state<Record<string, boolean>>({});
  let disclosureBound = $state(false);
  let disclosurePeerOpen = $state(false);
  let disclosurePeerName = $state('faq');
  let disclosureUpdate = $state(0);
  let mountDisclosure = $state(true);
  let disclosureNode = $state.raw<HTMLDetailsElement>();
  let disclosureCleanups = $state(0);
  let disclosureInvalid = $state(0);
  let disclosureSubmissions = $state<[string, FormDataEntryValue][]>([]);
  const disclosureEventIds = new WeakMap<Event, number>();
  let disclosureEventId = 0;
  let disclosureEvents = $state<ReturnType<typeof describeDisclosureEvent>[]>([]);
  const disclosureNames = {
    undefined: undefined, null: null, empty: '', faq: 'faq', upper: 'FAQ',
    padded: ' faq ', space: ' ', spaces: '  '
  };

  function describeDisclosureEvent(listener: string, node: HTMLDetailsElement, event: ToggleEvent) {
    let identity = disclosureEventIds.get(event);
    if (identity === undefined) disclosureEventIds.set(event, (identity = ++disclosureEventId));
    return {
      listener, identity, type: event.type, target: (event.target as HTMLElement).id,
      currentTarget: node.id, cancelable: event.cancelable, canceled: event.defaultPrevented,
      open: node.open, oldState: event.oldState, newState: event.newState, trusted: event.isTrusted
    };
  }

  function recordConfigToggle(event: ToggleEvent & { currentTarget: HTMLDetailsElement }) {
    const { id, open } = event.currentTarget;
    disclosureConfigToggles[id] = open;
  }

  const captureDisclosure: Attachment<HTMLDetailsElement> = (node) => {
    disclosureNode = node;
    const observe = (event: ToggleEvent) => {
      disclosureEvents.push(describeDisclosureEvent('native', node, event));
    };
    node.addEventListener('toggle', observe, true);
    return () => {
      node.removeEventListener('toggle', observe, true);
      disclosureNode = undefined;
      disclosureCleanups += 1;
    };
  };

  const sizes = [{}, { size: undefined }, { size: null }, { size: 1 }, { size: 2 }, { size: 3 },
    { size: 1.5 }, { size: 2.5 }, { size: 0 }, { size: -1 }, { size: NaN }, { size: Infinity }];
  let compactSizes = $state(sizes.map(() => 'pro'));
  let largerSizes = $state<(string | null)[]>(sizes.map(() => 'pro'));
  let sizeInput = $state('pro');

  let selectPlan = $state('pro');
  let selectList = $state<string | null>('pro');
  let selectNoEmpty = $state<string | null>('pro');
  let selectConfig = $state<{ value?: string; title: string }>({ value: 'pro', title: 'First' });
  let multiInput = $state<string[] | undefined>(['pro']);
  const original = ['c'];
  let selectMany = $state.raw(original);
  let previousMany = $state.raw<string[]>();
  let defaults = $state(['b', 'a']);
  let choices = $state(['a', 'b', 'c']);
  let owner = $state('sel-owner-a');
  let showSelect = $state(true);
  let baseline = $state('basic');
  let otherPlan = $state('pro');
  let race = $state('Edited');
  let raceMany = $state(['Edited']);
  let reorderCases = $state(['accept', 'cancel', 'write'].map((action) => ({
    action, letters: ['A', 'B', 'C'], compact: 'C', list: 'C' as string | null, many: ['C']
  })));
  let normalized = $state('C');
  let corrected = $state('C');
  let seenDuringChange = $state<string>();
  let beforeAttachment = $state('C');
  const changeBeforeSelect: Attachment<HTMLSpanElement> = () => { beforeAttachment = 'A'; };
  let cleanups = $state(0);
  let selectedNode = $state<HTMLSelectElement>();
  let selectEvents = $state<unknown[]>([]);
  let submitted = $state<[string, FormDataEntryValue][]>([]);
  const nativeSelectEvents = new WeakSet<Event>();
  const captureSelect: Attachment<HTMLSelectElement> = (node) => {
    selectedNode = node;
    const observe = (event: Event) => nativeSelectEvents.add(event);
    for (const type of ['input', 'change', 'invalid']) node.addEventListener(type, observe, true);
    return () => {
      for (const type of ['input', 'change', 'invalid']) node.removeEventListener(type, observe, true);
      selectedNode = undefined;
      cleanups++;
    };
  };

  function logSelect(event: Event & { currentTarget: HTMLSelectElement }) {
    const node = event.currentTarget;
    if (event.type === 'invalid') event.preventDefault();
    selectEvents.push([node.id, event.type, node.value, node.selectedIndex, event.isTrusted,
      event.target === node, nativeSelectEvents.has(event), event.defaultPrevented]);
  }

  const draft = '  One\nTwo  ';
  let textInput = $state<string | undefined>(draft);
  let textBound = $state(draft);
  let textVersion = $state(0);
  let textSubmitter = $state('');
  let notes = $state('Edited');
  let textBaseline = $state('Original');
  let textOwner = $state('txt-owner-a');
  let showNotes = $state(true);
  let otherNotes = $state('Other');
  let equalNotes = $state('Equal');
  let implicitNotes = $state('Initial');
  let textRace = $state('Edited');
  let textCorrected = $state('C');
  let textDuringInput = $state('');
  let textBeforeAttach = $state('C');
  const changeBeforeTextarea: Attachment<HTMLSpanElement> = () => { textBeforeAttach = 'A'; };
  let editor = $state('');
  let cancelEdit = $state(false);
  let textNode = $state<HTMLTextAreaElement>();
  let textCleanups = $state(0);
  const textEvents = $state<unknown[][]>([]);
  const nativeTextEvents = new WeakSet<Event>();
  const captureTextarea: Attachment<HTMLTextAreaElement> = (node) => {
    node.dataset.textAtAttachment = JSON.stringify([node.value, node.defaultValue]);
    if (node.id === 'txt-notes') textNode = node;
    const observe = (event: Event) => nativeTextEvents.add(event);
    const types = ['input', 'beforeinput', 'paste', 'change', 'invalid',
      'compositionstart', 'compositionupdate', 'compositionend'];
    for (const type of types) node.addEventListener(type, observe, true);
    return () => {
      for (const type of types) node.removeEventListener(type, observe, true);
      delete node.dataset.textAtAttachment;
      if (node.id === 'txt-notes') {
        textNode = undefined;
        textCleanups++;
      }
    };
  };
  function logText(event: Event & { currentTarget: HTMLTextAreaElement }) {
    const node = event.currentTarget;
    if (event.type === 'invalid' || (cancelEdit && event.type === 'beforeinput')) event.preventDefault();
    textEvents.push([node.id, event.type, node.value, event.isTrusted, node === event.target,
      nativeTextEvents.has(event), event.defaultPrevented, 'data' in event ? event.data : null,
      'isComposing' in event ? event.isComposing : null, 'inputType' in event ? event.inputType : null]);
  }
  const editorEvents = {
    onpaste: logText, onbeforeinput: logText, oninput: logText, onchange: logText,
    oncompositionstart: logText, oncompositionupdate: logText, oncompositionend: logText
  };
</script>

<section data-svelix-theme="light">
  <span id="tab-start" tabindex="-1"></span>
  <Button id="keyboard" onclick={() => (keyboardActivations += 1)}>Keyboard action</Button>
  <Button id="disabled" disabled onclick={() => (disabledActivations += 1)}>Disabled</Button>
  <Input id="disabled-input" aria-label="Disabled input" disabled />
  <Input id="tab-input" aria-label="Tab destination" placeholder="Tab destination" />

  <Button id="secondary" variant="secondary">Secondary</Button>
  <Button id="outline" variant="outline">Outline</Button>
  <Button id="ghost" variant="ghost">Ghost</Button>
  <Button id="custom-button" class="consumer-button">Custom</Button>

  <form id="native-form" onsubmit={(event) => {
    event.preventDefault();
    submissions += 1;
    lastSubmitter = event.submitter?.id ?? '';
  }}>
    <label for="email">Email address</label>
    <Input
      id="email"
      name="email"
      type="email"
      autocomplete="email"
      required
      value="person@example.com"
    />

    <label for="bound">Bound value</label>
    <Input id="bound" name="bound" bind:value={boundValue} defaultValue="initial" />

    <label>
      <Input id="accepted" name="accepted" type="checkbox" bind:checked={accepted} value="yes" />
      Accept terms
    </label>

    <fieldset>
      <legend>Size</legend>
      <label>
        <Input id="size-s" type="radio" name="size" value="s" bind:group={size} />
        S
      </label>
      <label>
        <Input id="size-m" type="radio" name="size" value="m" bind:group={size} />
        M
      </label>
    </fieldset>

    <fieldset>
      <legend>Toppings</legend>
      <label>
        <Input
          id="topping-rice"
          type="checkbox"
          name="topping"
          value="rice"
          bind:group={toppings}
          defaultChecked={true}
          onchange={() => (toppingChanges += 1)}
        />
        Rice
      </label>
      <label>
        <Input
          id="topping-beans"
          type="checkbox"
          name="topping"
          value="beans"
          bind:group={toppings}
          onchange={() => (toppingChanges += 1)}
        />
        Beans
      </label>
    </fieldset>

    <fieldset>
      <legend>Plain size</legend>
      <label>
        <Input id="plain-radio-a" type="radio" name="plain" value="a" />
        A
      </label>
      <label>
        <Input id="plain-radio-b" type="radio" name="plain" value="b" checked />
        B
      </label>
    </fieldset>

    <label for="upload">Upload</label>
    <Input id="upload" name="upload" type="file" bind:files={uploads} />

    <Input id="mixed-case-checkbox" type="CHECKBOX" aria-label="Mixed case checkbox" />

    <Button id="submit" name="intent" value="save">Save</Button>
    <Button id="no-submit" type="button" variant="secondary">No submit</Button>
    <!-- Avoid id/name "reset": that shadows HTMLFormElement.prototype.reset on the form. -->
    <Button id="form-reset" type="reset" variant="ghost">Reset</Button>
  </form>

  <label for="readonly">Readonly value</label>
  <Input id="readonly" value="Read only" readonly />

  <label for="invalid">Invalid value</label>
  <Input id="invalid" aria-invalid={true} aria-describedby="invalid-error" />
  <span id="invalid-error">Enter a valid value.</span>

  <label for="native-invalid">Native constraint</label>
  <Input id="native-invalid" pattern="[0-9]{4}" required value="abc" />

  <Input id="custom-input" class="consumer-input" aria-label="Custom input" />

  <Input
    id="dynamic"
    aria-label="Dynamic input"
    type={dynamicType}
    bind:value={dynamicText}
    bind:checked={dynamicChecked}
  />
  <Button id="toggle-dynamic-type" type="button" onclick={() => {
    dynamicType = dynamicType === 'text' ? 'checkbox' : 'text';
  }}>Toggle dynamic type</Button>

  <form id="form-a">
    <Button id="reset-form-a" type="reset" variant="ghost">Reset A</Button>
  </form>
  <form id="form-b">
    <Button id="reset-form-b" type="reset" variant="ghost">Reset B</Button>
  </form>
  <Input
    id="moveable-topping"
    type="checkbox"
    name="moveable"
    value="x"
    form={moveableFormId}
    bind:group={moveableGroup}
    defaultChecked={true}
    aria-label="Moveable topping"
  />
  <Button
    id="reassign-form"
    type="button"
    variant="secondary"
    onclick={() => {
      moveableFormId = moveableFormId === 'form-a' ? 'form-b' : 'form-a';
    }}
  >Reassign form</Button>
  <Button
    id="reset-then-select"
    type="button"
    variant="secondary"
    onclick={() => {
      const form = document.getElementById('native-form');
      if (form instanceof HTMLFormElement) form.reset();
      toppings = ['beans'];
    }}
  >Reset then select beans</Button>
  <Button
    id="synthetic-reset"
    type="button"
    variant="secondary"
    onclick={() => {
      document.getElementById('native-form')?.dispatchEvent(
        new Event('reset', { bubbles: true, cancelable: true })
      );
    }}
  >Synthetic reset</Button>
  <Button
    id="canceled-reset"
    type="button"
    variant="secondary"
    onclick={() => {
      const form = document.getElementById('native-form');
      if (!(form instanceof HTMLFormElement)) return;
      const cancel = (event: Event) => {
        event.preventDefault();
        form.removeEventListener('reset', cancel);
      };
      form.addEventListener('reset', cancel);
      form.reset();
    }}
  >Canceled reset</Button>
  <Button
    id="canceled-then-valid-reset"
    type="button"
    variant="secondary"
    onclick={() => {
      const form = document.getElementById('native-form');
      if (!(form instanceof HTMLFormElement)) return;
      const cancel = (event: Event) => {
        event.preventDefault();
        form.removeEventListener('reset', cancel);
      };
      form.addEventListener('reset', cancel);
      form.reset();
      form.reset();
    }}
  >Canceled then valid reset</Button>
  <Button
    id="double-valid-reset"
    type="button"
    variant="secondary"
    onclick={() => {
      const form = document.getElementById('native-form');
      if (!(form instanceof HTMLFormElement)) return;
      form.reset();
      form.reset();
    }}
  >Double valid reset</Button>

  <form id="isolated-form-a">
    <Input
      id="isolated-a-checkbox"
      type="checkbox"
      name="isolated-a"
      value="x"
      bind:group={isolatedGroupA}
      aria-label="Isolated form A checkbox"
    />
  </form>
  <form id="isolated-form-b">
    <Input
      id="isolated-b-checkbox"
      type="checkbox"
      name="isolated-b"
      value="y"
      bind:group={isolatedGroupB}
      aria-label="Isolated form B checkbox"
    />
  </form>
  <Button
    id="reset-a-then-update-b"
    type="button"
    variant="secondary"
    onclick={() => {
      const form = document.getElementById('isolated-form-a');
      if (form instanceof HTMLFormElement) form.reset();
      isolatedGroupB = ['y'];
    }}
  >Reset A then update B</Button>

  <form id="shared-groups-form">
    <Input
      id="shared-group-one"
      type="checkbox"
      name="shared-one"
      value="x"
      bind:group={sameFormGroupOne}
      aria-label="Shared form group one"
    />
    <Input
      id="shared-group-two"
      type="checkbox"
      name="shared-two"
      value="y"
      bind:group={sameFormGroupTwo}
      aria-label="Shared form group two"
    />
  </form>
  <Button
    id="reset-shared-then-update-two"
    type="button"
    variant="secondary"
    onclick={() => {
      const form = document.getElementById('shared-groups-form');
      if (form instanceof HTMLFormElement) form.reset();
      sameFormGroupTwo = ['y'];
    }}
  >Reset shared then update two</Button>

  <form id="cross-shared-form-a">
    <Input
      id="cross-shared-a"
      type="checkbox"
      name="cross-shared-a"
      value="x"
      bind:group={crossFormSharedGroup}
      aria-label="Cross-form shared group A"
    />
  </form>
  <form id="cross-shared-form-b">
    <Input
      id="cross-shared-b"
      type="checkbox"
      name="cross-shared-b"
      value="y"
      bind:group={crossFormSharedGroup}
      aria-label="Cross-form shared group B"
    />
  </form>
  <Button
    id="reset-cross-shared-both"
    type="button"
    variant="secondary"
    onclick={() => {
      const formA = document.getElementById('cross-shared-form-a');
      const formB = document.getElementById('cross-shared-form-b');
      if (formA instanceof HTMLFormElement) formA.reset();
      if (formB instanceof HTMLFormElement) formB.reset();
    }}
  >Reset both cross-shared forms</Button>

  <form id="mountable-group-form">
    {#if showMountableGroup}
      <Input
        id="mountable-group-checkbox"
        type="checkbox"
        name="mountable"
        value="m"
        bind:group={mountableGroup}
        aria-label="Mountable group checkbox"
      />
    {/if}
  </form>
  <Button
    id="toggle-mountable-group"
    type="button"
    variant="secondary"
    onclick={() => {
      showMountableGroup = !showMountableGroup;
    }}
  >Toggle mountable group</Button>

  <button id="plain-button">Plain button</button>
  <input id="plain-input" aria-label="Plain input" />
  <input id="plain-checkbox" type="checkbox" aria-label="Plain checkbox" />
  <fieldset id="plain-fieldset"><legend>Plain group</legend></fieldset>
  <label id="plain-label" for="plain-input">Plain label</label>
  <hr id="plain-hr" />

  <form
    id="selection-form"
    onsubmit={(event) => {
      event.preventDefault();
      rgSubmissions += 1;
    }}
  >
    <span id="selection-tab-start" tabindex="-1"></span>
    <label id="cb-controlled-label" for="cb-controlled">Controlled checkbox</label>
    <Checkbox
      id="cb-controlled"
      name="cb-controlled"
      value="yes"
      aria-describedby="cb-controlled-help"
      bind:checked={cbControlled}
      bind:indeterminate={cbIndeterminate}
      onchange={() => (cbChanges += 1)}
    />
    <span id="cb-controlled-help">Required for confirmation.</span>
    <Button
      id="cb-set-indeterminate"
      type="button"
      variant="secondary"
      onclick={() => {
        cbIndeterminate = true;
      }}
    >Set indeterminate</Button>
    <label for="cb-disabled">Disabled checkbox</label>
    <Checkbox id="cb-disabled" name="cb-disabled" value="no" disabled checked />
    <label id="cb-uncontrolled-label">
      <Checkbox id="cb-uncontrolled" name="cb-uncontrolled" value="on" defaultChecked />
      Uncontrolled checkbox
    </label>
    <label for="cb-invalid">Invalid checkbox</label>
    <Checkbox id="cb-invalid" aria-invalid={true} aria-describedby="cb-invalid-error" />
    <span id="cb-invalid-error">Accept to continue.</span>

    <RadioGroup id="rg-plan" legend="Billing plan" name="plan" bind:value={rgPlan}>
      <label>
        <Radio id="rg-plan-basic" value="basic" onchange={() => (rgChanges += 1)} />
        Basic
      </label>
      <label>
        <Radio id="rg-plan-disabled" value="legacy" disabled />
        Legacy
      </label>
      <label>
        <Radio id="rg-plan-pro" value="pro" onchange={() => (rgChanges += 1)} />
        Pro
      </label>
    </RadioGroup>

    <RadioGroup id="rg-uncontrolled" name="delivery">
      {#snippet legend()}Delivery method{/snippet}
      <label>
        <Radio id="rg-delivery-standard" value="standard" defaultChecked />
        Standard
      </label>
      <label>
        <Radio id="rg-delivery-express" value="express" />
        Express
      </label>
    </RadioGroup>

    <RadioGroup id="rg-disabled-group" legend="Disabled group" name="locked" disabled>
      <label>
        <Radio id="rg-locked-a" value="a" defaultChecked />
        Locked A
      </label>
      <label>
        <Radio id="rg-locked-b" value="b" />
        Locked B
      </label>
    </RadioGroup>

    <Button id="selection-submit">Submit selection</Button>
    <Button id="selection-reset" type="reset" variant="ghost">Reset selection</Button>
    <Button
      id="selection-reset-then-set"
      type="button"
      variant="secondary"
      onclick={() => {
        const form = document.getElementById('selection-form');
        if (form instanceof HTMLFormElement) form.reset();
        rgPlan = 'basic';
      }}
    >Reset then set basic</Button>

    <RadioGroup id="rg-unnamed" legend="Unnamed group" bind:value={rgUnnamed}>
      <label><Radio id="rg-unnamed-first" value="first" /> First</label>
      <label><Radio id="rg-unnamed-second" name="overridden" value="second" /> Second</label>
    </RadioGroup>

    <RadioGroup id="rg-default-value" legend="Omitted value group" name="default-val" bind:value={rgDefaultVal}>
      <label><Radio id="rg-omitted-value" /> Omitted value</label>
      <label><Radio id="rg-explicit-value" value="custom" /> Custom value</label>
    </RadioGroup>
  </form>

  <form id="rg-owner-form-a">
    <RadioGroup id="rg-cross-owner" legend="Cross-form owner group" name="cross-owner" bind:value={rgCrossOwner}>
      <label><Radio id="rg-owner-a" value="a" /> Owner A</label>
      <label><Radio id="rg-owner-b" value="b" form="rg-owner-form-b" /> Owner B</label>
      <label><input id="rg-unrelated-native" type="radio" name="unrelated-native" value="u" checked /> Unrelated native</label>
    </RadioGroup>
  </form>
  <form id="rg-owner-form-b"></form>

  <form id="rg-explicit-unchecked-form">
    <RadioGroup
      id="rg-explicit-unchecked"
      legend="Explicit unchecked defaults"
      name="explicit-unchecked"
      bind:value={rgExplicitUnchecked}
    >
      <label><Radio id="rg-eu-a" value="a" defaultChecked={false} /> Option A</label>
      <label><Radio id="rg-eu-b" value="b" defaultChecked={false} /> Option B</label>
    </RadioGroup>
  </form>

  <form id="rg-nullable-form">
    <RadioGroup
      id="rg-nullable"
      legend="Initially empty controlled group"
      name="nullable-choice"
      bind:value={rgNullable}
    >
      <label id="rg-null-a-label"><Radio id="rg-null-a" value="a" /> Choice A</label>
      <label id="rg-null-b-label"><Radio id="rg-null-b" value="b" /> Choice B</label>
    </RadioGroup>
    <Button
      id="rg-nullable-clear"
      type="button"
      variant="secondary"
      onclick={() => {
        rgNullable = null;
      }}
    >Clear selection</Button>
    <Button
      id="rg-nullable-synthetic-reset"
      type="button"
      variant="secondary"
      onclick={() => {
        document.getElementById('rg-nullable-form')?.dispatchEvent(
          new Event('reset', { bubbles: true, cancelable: true })
        );
      }}
    >Synthetic reset</Button>
    <Button
      id="rg-nullable-canceled-reset"
      type="button"
      variant="secondary"
      onclick={() => {
        const form = document.getElementById('rg-nullable-form');
        if (!(form instanceof HTMLFormElement)) return;
        const cancel = (event: Event) => {
          event.preventDefault();
          form.removeEventListener('reset', cancel);
        };
        form.addEventListener('reset', cancel);
        form.reset();
      }}
    >Canceled reset</Button>
    <Button
      id="rg-nullable-canceled-then-valid"
      type="button"
      variant="secondary"
      onclick={() => {
        const form = document.getElementById('rg-nullable-form');
        if (!(form instanceof HTMLFormElement)) return;
        const cancel = (event: Event) => {
          event.preventDefault();
          form.removeEventListener('reset', cancel);
        };
        form.addEventListener('reset', cancel);
        form.reset();
        form.reset();
      }}
    >Canceled then valid reset</Button>
    <Button id="rg-nullable-reset-btn" type="reset" variant="ghost">Reset nullable</Button>
  </form>

  <form id="rg-nested-outer-form">
    <RadioGroup id="rg-nested-outer" legend="Outer group" name="outer-choice" bind:value={rgOuterNested}>
      <label><Radio id="rg-outer-a" value="outer-a" /> Outer A</label>
      <label><Radio id="rg-outer-b" value="outer-b" /> Outer B</label>
      <RadioGroup id="rg-nested-inner" legend="Inner group" name="inner-choice" bind:value={rgInnerNested}>
        <label><Radio id="rg-inner-a" value="inner-a" /> Inner A</label>
        <label><Radio id="rg-inner-b" value="inner-b" /> Inner B</label>
      </RadioGroup>
    </RadioGroup>
  </form>

  <form id="rg-external-form"></form>
  <RadioGroup id="rg-external" legend="External form group" name="external-choice" bind:value={rgExternalValue}>
    <label><Radio id="rg-ext-a" value="ext-a" form="rg-external-form" /> External A</label>
    <label><Radio id="rg-ext-b" value="ext-b" form="rg-external-form" /> External B</label>
  </RadioGroup>

  <form id="standalone-radio-form">
    <label><Radio id="standalone-a" name="standalone" value="a" defaultChecked /> Standalone A</label>
    <label><Radio id="standalone-b" name="standalone" value="b" /> Standalone B</label>
  </form>

  <form id="label-separator-form">
    <Label
      id="svelix-label-for"
      for="labeled-account-input"
      data-testid="account-label"
      onclick={() => (labelClicks += 1)}
    >Account handle</Label>
    <Input id="labeled-account-input" name="handle" value="ada" />

    <Label id="svelix-label-wrap">
      <Checkbox id="labeled-wrap-checkbox" name="wrap-opt" bind:checked={labelWrappedChecked} />
      Enable notifications
    </Label>

    <Label id="svelix-label-unbound">Unassociated label text</Label>
    <Label id="svelix-label-custom" class="consumer-label" for="labeled-account-input">Custom label</Label>

    <Separator id="sep-horizontal" data-section="account" />
    <Separator id="sep-decorative-horizontal" decorative />

    <div id="sep-toolbar-row" style="display: flex; align-items: center; min-block-size: 2.5rem;">
      <span>Left item</span>
      <Separator id="sep-vertical" orientation="vertical" aria-label="Toolbar group divider" />
      <span>Middle item</span>
      <Separator id="sep-decorative-vertical" orientation="vertical" decorative />
      <span>Right item</span>
    </div>

    <Separator id="sep-custom" class="consumer-separator" />
    <Button id="sep-tab-before" type="button" variant="secondary">Before separators</Button>
    <Separator
      id="sep-dynamic"
      orientation={dynamicSepOrientation}
      decorative={dynamicSepDecorative}
      {...(untypedConflictingSpread as Record<string, never>)}
    />
    <Separator
      id="sep-decorative-untyped-focus"
      decorative
      {...(untypedConflictingSpread as Record<string, never>)}
    />
    <Button id="sep-tab-after" type="button" variant="secondary">After separators</Button>
    <Button
      id="toggle-sep-orientation"
      type="button"
      variant="secondary"
      onclick={() => {
        dynamicSepOrientation = dynamicSepOrientation === 'horizontal' ? 'vertical' : 'horizontal';
      }}
    >Toggle separator orientation</Button>
    <Button
      id="toggle-sep-decorative"
      type="button"
      variant="secondary"
      onclick={() => {
        dynamicSepDecorative = !dynamicSepDecorative;
      }}
    >Toggle separator decorative</Button>
  </form>

  <output id="keyboard-count">{keyboardActivations}</output>
  <output id="disabled-count">{disabledActivations}</output>
  <output id="submission-count">{submissions}</output>
  <output id="last-submitter">{lastSubmitter}</output>
  <output id="bound-value">{boundValue}</output>
  <output id="accepted-value">{String(accepted)}</output>
  <output id="size-value">{size}</output>
  <output id="toppings-value">{toppings.join(',')}</output>
  <output id="topping-changes">{toppingChanges}</output>
  <output id="moveable-group">{moveableGroup.join(',')}</output>
  <output id="moveable-form">{moveableFormId}</output>
  <output id="isolated-a-group">{isolatedGroupA.join(',')}</output>
  <output id="isolated-b-group">{isolatedGroupB.join(',')}</output>
  <output id="shared-one-group">{sameFormGroupOne.join(',')}</output>
  <output id="shared-two-group">{sameFormGroupTwo.join(',')}</output>
  <output id="cross-shared-group">{crossFormSharedGroup.join(',')}</output>
  <output id="upload-count">{uploads?.length ?? 0}</output>
  <output id="upload-name">{uploads?.[0]?.name ?? ''}</output>
  <output id="dynamic-type">{dynamicType}</output>
  <output id="dynamic-text">{dynamicText}</output>
  <output id="dynamic-checked">{String(dynamicChecked)}</output>
  <output id="cb-controlled-value">{String(cbControlled)}</output>
  <output id="cb-indeterminate-value">{String(cbIndeterminate)}</output>
  <output id="cb-changes-value">{cbChanges}</output>
  <output id="rg-plan-value">{rgPlan}</output>
  <output id="rg-changes-value">{rgChanges}</output>
  <output id="rg-submissions-value">{rgSubmissions}</output>
  <output id="rg-unnamed-value">{rgUnnamed}</output>
  <output id="rg-cross-owner-value">{JSON.stringify(rgCrossOwner)}</output>
  <output id="rg-default-val-value">{rgDefaultVal}</output>
  <output id="rg-explicit-unchecked-value">{JSON.stringify(rgExplicitUnchecked)}</output>
  <output id="rg-nullable-value">{JSON.stringify(rgNullable)}</output>
  <output id="rg-outer-nested-value">{JSON.stringify(rgOuterNested)}</output>
  <output id="rg-inner-nested-value">{JSON.stringify(rgInnerNested)}</output>
  <output id="rg-external-value">{JSON.stringify(rgExternalValue)}</output>
  <output id="label-clicks-value">{labelClicks}</output>
  <output id="label-wrapped-checked-value">{String(labelWrappedChecked)}</output>
</section>

<section data-svelix-theme="dark" id="dark-theme">
  <Button id="dark-primary">Dark primary</Button>
  <Input id="dark-email" type="email" aria-label="Dark email" value="dark@example.com" />
  <Input id="dark-checkbox" type="checkbox" aria-label="Dark checkbox" checked />
  <Checkbox id="dark-svelix-checkbox" aria-label="Dark Svelix checkbox" defaultChecked />
  <RadioGroup id="dark-radio-group" legend="Dark options" name="dark-opt">
    <label><Radio id="dark-radio-a" value="a" defaultChecked /> Option A</label>
  </RadioGroup>
  <Label id="dark-label" for="dark-email">Dark email label</Label>
  <Separator id="dark-separator" />
</section>

<section aria-label="Dialog fixtures">
  <button id="dlg-outside" type="button" onclick={() => (dialogOutsideClicks += 1)}>Outside</button>
  {#if showDialogReview}
    <Button id="dlg-review" type="button" command="show-modal" commandfor="dlg-confirm">Review</Button>
  {/if}
  <button id="dlg-review-native" type="button" command="show-modal" commandfor="dlg-confirm">Native review</button>
  <button id="dlg-remove-review" type="button" onclick={() => (showDialogReview = !showDialogReview)}>Remove review</button>
  <button id="dlg-toggle-initial" type="button" onclick={() => {
    inspectorOpen = !inspectorOpen;
    inactiveDialogOpen = true;
  }}>Change initial props</button>
  <button id="dlg-remount" type="button" onclick={() => (mountDialog = !mountDialog)}>Toggle confirmation</button>
  <button id="dlg-veto-cancel" type="button" onclick={() => (cancelDialogRequest = !cancelDialogRequest)}>Veto cancel</button>
  <button id="dlg-veto-opening" type="button" onclick={() => (cancelDialogOpening = !cancelDialogOpening)}>Veto opening</button>
  <button id="dlg-veto-command" type="button" onclick={() => (cancelDialogCommand = !cancelDialogCommand)}>Veto command</button>
  <button id="dlg-veto-submit" type="button" onclick={() => (cancelDialogSubmit = !cancelDialogSubmit)}>Veto submit</button>
  <button id="dlg-clear-events" type="button" onclick={() => (dialogEvents.length = 0)}>Clear events</button>
  <button id="dlg-enable-backdrop" type="button" onclick={() => document.getElementById('dlg-confirm')?.classList.add('confirm')}>Override backdrop</button>

  {#if mountDialog}
    <Dialog
      id="dlg-confirm"
      class="dialog-fixture"
      style="--fixture-dialog: forwarded"
      data-dialog-kind="confirmation"
      aria-labelledby="dlg-title"
      aria-describedby="dlg-description"
      {...untypedDialogSpread}
      oncancel={onDialogCancel}
      onclose={(event) => {
        recordDialogEvent('callback', event);
        if (!showDialogReview) document.getElementById('dlg-outside')?.focus();
      }}
      onbeforetoggle={onDialogBeforeToggle}
      ontoggle={(event) => recordDialogEvent('callback', event)}
      {@attach captureDialog}
    >
      <h2 id="dlg-title">Confirm deletion</h2>
      <p id="dlg-description">This action removes the document.</p>
      <Button id="dlg-cancel" type="button" autofocus onclick={() => dialogNode?.close()}>Cancel</Button>
      <button id="dlg-native-close" type="button" command="close" commandfor="dlg-confirm" value="native-result">Native close</button>
      <Button id="dlg-request-close" type="button" command="request-close" commandfor="dlg-confirm" value="button-result">Request close</Button>
    </Dialog>
  {/if}
  <output id="dlg-state">{JSON.stringify({
    attached: dialogNode?.id ?? 'undefined',
    cleanups: dialogCleanups,
    outside: dialogOutsideClicks,
    events: dialogEvents
  })}</output>

  <Dialog id="dlg-inspector" style="position: relative; margin: 0" aria-label="Inspector" data-updated={inspectorOpen} open={inspectorOpen} {@attach captureInspector}>
    <button id="dlg-inspector-action" type="button">Inspector action</button>
  </Dialog>
  <Dialog id="dlg-initial-null" aria-label="Initially null" open={inactiveDialogOpen} />
  <Dialog id="dlg-initial-false" aria-label="Initially false" open={false} />

  <Dialog id="dlg-form-dialog" aria-label="Dialog form">
    <form
      id="dlg-form"
      method="dialog"
      onreset={() => (dialogResets += 1)}
      onsubmit={(event) => {
        dialogSubmits += 1;
        if (cancelDialogSubmit) event.preventDefault();
      }}
    >
      <label for="dlg-form-value">Name</label>
      <input id="dlg-form-value" name="name" required />
      <Button id="dlg-form-submit" type="submit" value="accepted">Apply</Button>
    </form>
  </Dialog>
  <output id="dlg-form-state">{JSON.stringify({ submits: dialogSubmits, resets: dialogResets })}</output>

  <button id="dlg-peer-review" type="button" command="show-modal" commandfor="dlg-peer">Review before native dialog</button>
  <dialog id="dlg-peer" aria-label="Native dialog"><button id="dlg-peer-action" type="button">Native action</button></dialog>
  {#each closePolicies as policy (policy)}
    <button id={`dlg-policy-${policy}`} type="button" onclick={() => (closePolicy = policy)}>
      Apply {policy ?? 'default'} close policy
    </button>
  {/each}
  <Dialog id="dlg-policy" aria-label="Close policy" closedby={closePolicy}>
    <button type="button">Policy action</button>
  </Dialog>
</section>

<section>
  <Dialog id="dlg-light" aria-label="Light dialog" />
  <section data-svelix-theme="dark">
    <Dialog id="dlg-dark" aria-label="Dark dialog" />
    <section data-svelix-theme="light">
      <Dialog id="dlg-nested-light" aria-label="Nested light dialog" />
    </section>
    <Dialog id="dlg-token" aria-label="Token override" style="--svelix-background: rgb(124 58 237)" />
    <Dialog id="dlg-class" class="consumer-dialog" aria-label="Class override" />
    <dialog id="dlg-host" aria-label="Plain adjacent dialog"></dialog>
  </section>
  <div id="dlg-anonymous"><Dialog aria-label="Anonymous dialog" /></div>
  <Dialog id="dlg-overflow" aria-label="Large dialog">
    <div style="inline-size: 100rem; block-size: 100rem">Large content</div>
    <button id="dlg-overflow-end" type="button">End of large content</button>
  </Dialog>
</section>

<section id="pop-fixture">
  <button id="pop-away" type="button">Outside</button>
  <form id="pop-form" onsubmit={(event) => {
    event.preventDefault();
    popoverSubmissions.push(Object.fromEntries(new FormData(event.currentTarget, event.submitter)));
  }} onreset={() => (popoverResets += 1)}>
    <Button id="pop-trigger" type="button" name="invoker" value="help" popovertarget="pop-help">Help</Button>
    {#if mountPopover}
      <Popover
        id="pop-help"
        class="popover-fixture"
        style="--fixture-popover: forwarded"
        data-popover-kind="help"
        aria-describedby="pop-help-description"
        popover={popoverMode}
        onbeforetoggle={beforePopoverToggle}
        ontoggle={(event) => recordPopoverEvent('callback', event.currentTarget, event)}
        {@attach capturePopover}
      >
        <p id="pop-help-description">Enter a topic to see relevant help.</p>
        <label for="pop-topic">Topic</label>
        <input id="pop-topic" name="topic" value="Billing" required oninvalid={(event) => {
          event.preventDefault();
          popoverInvalid += 1;
        }} />
        <button id="pop-nested-trigger" type="button" popovertarget="pop-nested">More help</button>
        <Popover id="pop-nested" popover="auto"><p>Nested help</p></Popover>
      </Popover>
    {/if}
    <button id="pop-form-submit" type="submit" name="submitter" value="save">Save topic</button>
    <button id="pop-form-reset" type="reset">Reset topic</button>
  </form>
  <button id="pop-native-toggle" type="button" popovertarget="pop-help">Toggle help</button>
  <Button id="pop-show" type="button" popovertarget="pop-help" popovertargetaction="show">Show help</Button>
  <button id="pop-hide" type="button" popovertarget="pop-help" popovertargetaction="hide">Hide help</button>
  <Button id="pop-disabled" type="button" popovertarget="pop-help" disabled>Disabled help</Button>
  <button id="pop-missing" type="button" popovertarget="pop-missing-target">Missing help</button>
  <Button id="pop-sibling-trigger" type="button" popovertarget="pop-sibling">Sibling help</Button>
  <Popover id="pop-sibling" popover="auto">
    <Button id="pop-autofocus" type="button" autofocus>Sibling action</Button>
  </Popover>
  <Button id="pop-panel-trigger" type="button" popovertarget="pop-panel" popovertargetaction="show">Show panel</Button>
  <Popover id="pop-panel" popover="manual">
    <p>Panel contents</p>
    <Button id="pop-panel-hide" type="button" popovertarget="pop-panel" popovertargetaction="hide">Hide panel</Button>
  </Popover>
  <Popover id="pop-second" popover="manual"><p>Second panel</p></Popover>
  <button id="pop-peer-trigger" type="button" popovertarget="pop-peer">Native help</button>
  <div id="pop-peer" popover={popoverMode ?? 'auto'} aria-describedby="pop-peer-description">
    <p id="pop-peer-description">Native peer</p>
    <label for="pop-peer-topic">Native topic</label>
    <input id="pop-peer-topic" />
  </div>
  <button id="pop-native-panel-trigger" type="button" popovertarget="pop-native-panel" popovertargetaction="show">Show native panel</button>
  <div id="pop-native-panel" popover="manual">
    <button id="pop-native-panel-hide" type="button" popovertarget="pop-native-panel" popovertargetaction="hide">Hide native panel</button>
  </div>

  <button id="pop-mode" type="button" onclick={() => {
    popoverMode = popoverMode === 'manual' ? 'auto' : 'manual';
  }}>Switch popover mode</button>
  <button id="pop-remount" type="button" onclick={() => (mountPopover = !mountPopover)}>Toggle popover mount</button>
  <button id="pop-veto" type="button" onclick={() => (vetoPopover = !vetoPopover)}>Toggle event veto</button>
  <button id="pop-clear-events" type="button" onclick={() => (popoverEvents = [])}>Clear popover events</button>
  <button id="pop-fallback-control" type="button" onclick={() => (inlineHelp = true)}>Show inline help alternative</button>
  {#if inlineHelp}
    <p id="pop-inline-help">Visit account settings for billing help.</p>
  {:else}
    <button id="pop-fallback-trigger" type="button" popovertarget="pop-enhanced-help">Billing help</button>
    <Popover id="pop-enhanced-help">Visit account settings for billing help.</Popover>
  {/if}
  <output id="pop-state" hidden>{JSON.stringify({
    attached: popoverNode?.id ?? 'undefined', cleanups: popoverCleanups,
    submissions: popoverSubmissions, resets: popoverResets, invalid: popoverInvalid,
    events: popoverEvents, surface: popoverSurfaceEvents
  })}</output>
</section>

<section id="pop-styles" style="font-family: monospace; font-size: 19px">
  <Popover id="pop-light" popover="manual" />
  <section data-svelix-theme="dark">
    <Popover id="pop-dark" popover="manual" />
    <section data-svelix-theme="light">
      <Popover id="pop-nested-light" popover="manual" />
    </section>
    <Popover id="pop-token" popover="manual" style="--svelix-background: rgb(124 58 237)" />
    <Popover id="pop-class" class="help" popover="manual" />
    <div id="pop-host" popover="manual"></div>
  </section>
  <button id="pop-focus-trigger" type="button" popovertarget="pop-focus">Focus surface</button>
  <Popover
    id="pop-focus" tabindex={0}
    onfocus={(event) => popoverSurfaceEvents.push(`focus:${event.currentTarget.id}`)}
    onkeydown={(event) => popoverSurfaceEvents.push(`${event.key}:${event.currentTarget.id}`)}
  >Keyboard-focusable help</Popover>
  <Popover id="pop-overflow" popover="manual">
    <p style="inline-size: 100rem; block-size: 100rem">Large content</p>
  </Popover>
  <div id="pop-style-peer" popover="manual"></div>
  <div id="pop-anonymous"><Popover /></div>
</section>

{#snippet disclosureSummary()}
  <span aria-hidden="true">★</span> Second answer
{/snippet}

<!-- Keep the preceding fixtures' page height while testing popover placement and pointer actions. -->
<div id="disc-fixtures" hidden>
  <section id="disc-examples">
    <button id="disc-start" type="button">Start</button>
    <Disclosure id="disc-faq" summary="A < B" name="faq" data-updated={disclosureUpdate}>
      <p id="disc-description">First answer</p>
      <button id="disc-answer" type="button">Use first answer</button>
    </Disclosure>
    <Disclosure id="disc-peer" summary={disclosureSummary} name={disclosurePeerName} bind:open={disclosurePeerOpen} />
    <details id="disc-native" name="faq">
      <summary>Native answer</summary>
      <button id="disc-native-answer" type="button">Use native answer</button>
    </details>
    <button id="disc-after-native" type="button">After native answer</button>
    <details id="disc-space-native" name=" "><summary>Native whitespace answer</summary></details>

    <Disclosure id="disc-omitted" summary="Omitted state" />
    <Disclosure id="disc-undefined" summary="Undefined state" open={undefined} />
    <Disclosure id="disc-expanded" summary="Initially expanded" open />
    <Disclosure id="disc-one-way" summary="One-way state" open={disclosureInput} data-updated={disclosureUpdate} />
    <Disclosure id="disc-config-expression" summary="One-way expression" open={disclosureConfig.open}
      title={disclosureConfig.title} ontoggle={recordConfigToggle} />
    <Disclosure id="disc-config-spread" summary="One-way spread" {...disclosureConfig} ontoggle={recordConfigToggle} />
    {#if mountDisclosure}
      <Disclosure
        id="disc-bound"
        class="disclosure-fixture"
        style="--fixture-disclosure: forwarded"
        data-disclosure-kind="binding"
        aria-describedby="disc-explanation"
        summary="Bound answer"
        bind:open={disclosureBound}
        {@attach captureDisclosure}
        ontoggle={(event) => {
          event.preventDefault();
          disclosureEvents.push(describeDisclosureEvent('callback', event.currentTarget, event));
        }}
      />
    {/if}
    <p id="disc-explanation">Bound disclosure description</p>
    <button id="disc-update" type="button" onclick={() => (disclosureUpdate += 1)}>Unrelated update</button>
    <button id="disc-one-way-false" type="button" onclick={() => (disclosureInput = false)}>Close one-way</button>
    <button id="disc-one-way-true" type="button" onclick={() => (disclosureInput = true)}>Open one-way</button>
    <button id="disc-one-way-release" type="button" onclick={() => (disclosureInput = undefined)}>Release one-way</button>
    <button id="disc-config-replace" type="button" onclick={() => {
      disclosureConfig = { ...disclosureConfig, title: disclosureConfig.title === 'first' ? 'second' : 'third' };
    }}>Replace config title</button>
    <button id="disc-config-write" type="button" onclick={() => {
      disclosureConfig = { ...disclosureConfig, open: !disclosureConfig.open };
    }}>Change config open</button>
    <button id="disc-parent-write" type="button" onclick={() => (disclosureBound = !disclosureBound)}>Write bound state</button>
    <button id="disc-remount" type="button" onclick={() => (mountDisclosure = !mountDisclosure)}>Toggle fixture mount</button>
    <button id="disc-clear-events" type="button" onclick={() => (disclosureEvents = [])}>Clear toggle events</button>
    <button id="disc-rename" type="button" onclick={() => {
      disclosurePeerName = disclosurePeerName === 'faq' ? 'other' : 'faq';
    }}>Rename group member</button>
    <button id="disc-space-name" type="button" onclick={() => (disclosurePeerName = ' ')}>Join whitespace group</button>

    <Disclosure id="disc-name-absent" summary="Absent name" />
    {#each Object.entries(disclosureNames) as [label, name] (label)}
      <Disclosure id={`disc-name-${label}`} summary={label} {name} />
    {/each}
    <Disclosure id="disc-other-tree" summary="Separate tree" name="faq" />

    <form id="disc-form" onsubmit={(event) => {
      event.preventDefault();
      disclosureSubmissions = [...new FormData(event.currentTarget, event.submitter)];
    }}>
      <Disclosure id="disc-form-details" summary="Form options" name="disc-form-group">
        <label>Reference <input id="disc-form-input" name="reference" value="Original" required
          oninvalid={() => (disclosureInvalid += 1)} /></label>
      </Disclosure>
      <button id="disc-submit" name="action" value="save" type="submit">Save reference</button>
      <button id="disc-reset" type="reset">Reset reference</button>
    </form>
    <output id="disc-model" hidden>{JSON.stringify({
      input: disclosureInput ?? 'undefined', bound: disclosureBound, peer: disclosurePeerOpen,
      config: disclosureConfig, configToggles: disclosureConfigToggles,
      attached: disclosureNode?.id ?? 'undefined', cleanups: disclosureCleanups,
      invalid: disclosureInvalid, submissions: disclosureSubmissions, events: disclosureEvents
    })}</output>
  </section>

  <section id="disc-styles">
    <Disclosure id="disc-light" summary="Default theme">Default body</Disclosure>
    <section data-svelix-theme="dark">
      <Disclosure id="disc-dark" summary="Dark theme" />
      <section data-svelix-theme="light">
        <Disclosure id="disc-nested-light" summary="Nested light theme" />
      </section>
      <Disclosure id="disc-token" summary="Token override" style="--svelix-background: rgb(124 58 237)" />
      <Disclosure id="disc-class" summary="Class override" class="consumer-disclosure" open>Styled body</Disclosure>
      <details id="disc-host"><summary>Adjacent native details</summary></details>
    </section>
    <button id="disc-focus-start" type="button">Before keyboard focus</button>
    <Disclosure id="disc-focus" summary="Keyboard focus" />
  </section>
</div>

<div id="sel-examples" hidden>
  {#snippet prices()}
    <option value="basic">Basic</option>
    <option value="pro">Pro</option>
  {/snippet}

  {#snippet plans()}
    <option value="">Choose a plan</option>
    <option value="basic">Basic</option>
    <option value="retired" disabled>Retired</option>
    <option value="pro">Pro</option>
  {/snippet}

  <form id="sel-owner-a" onsubmit={(event) => {
    event.preventDefault();
    submitted = [...new FormData(event.currentTarget, event.submitter)];
  }}>
    <button type="button" id="sel-focus">Start</button>
    <Select id="sel-disabled" name="disabled" disabled required {...{ autofocus: true }}>{@render plans()}</Select>
    <fieldset disabled>
      <Select id="sel-fieldset" name="fieldset" required>{@render plans()}</Select>
    </fieldset>
    <label for="sel-plan">Billing plan</label>
    <p id="sel-help">Select a billing plan.</p>
    <p id="sel-error">A plan is required.</p>
    <button id="sel-reset" type="reset">Reset plan</button>
    <button id="sel-submit" name="action" value="save" type="submit">Save</button>
    <Select name=""><option>Unnamed</option></Select>
    <Select><option>Anonymous</option></Select>
  </form>
  <form id="sel-owner-b">
    <Select id="sel-other" name="other" bind:value={otherPlan} defaultValue="basic">{@render plans()}</Select>
  </form>
  <button id="sel-start" type="button">Before plan</button>
  {#if showSelect}
    <Select id="sel-plan" form={owner} class="plan" style="--example: yes" data-field="plan"
      autocomplete="off" name="plan" required aria-describedby="sel-help sel-error"
      bind:value={selectPlan} defaultValue={baseline} oninput={logSelect} onchange={logSelect}
      oninvalid={logSelect} {@attach captureSelect}>{@render plans()}</Select>
  {/if}

  <form id="sel-lists">
    <label>Available plans
      <Select id="sel-list" name="list" size={3} required bind:value={selectList} defaultValue={null}
        oninput={logSelect} onchange={logSelect}>{@render plans()}</Select>
    </label>
    <Select id="sel-no-empty" name="noEmpty" size={3} required bind:value={selectNoEmpty}
      oninput={logSelect} onchange={logSelect}>{@render prices()}</Select>
    <select id="sel-plain-list" name="plain" size="3" required>
      <option value="">Choose a plan</option><option value="pro" selected>Pro</option>
    </select>
    <label>Extras
      {#key choices.includes('a')}
        <Select id="sel-many" name="many" size={8} multiple bind:value={selectMany} defaultValue={defaults}>
          <optgroup label="Extras">
            {#each choices as choice (choice)}
              <option value={choice}>{choice}</option>
            {/each}
            <option value="disabled" disabled>Unavailable</option>
          </optgroup>
          <optgroup label="Retired" disabled><option value="old">Old</option></optgroup>
        </Select>
      {/key}
    </label>
  </form>
  <form id="sel-ownership">
    <Select id="sel-empty" required />
    <Select id="sel-auto" multiple={false} value={undefined}><option disabled>Skip</option><option>First</option></Select>
    <Select id="sel-selected" multiple={null}><option>First</option><option selected>Second</option></Select>
    <Select id="sel-unset-list" size={2}>{@render prices()}</Select>
    <Select id="sel-unset-many" multiple>{@render prices()}</Select>
    <Select id="sel-required" required oninvalid={logSelect}>{@render plans()}</Select>
    <Select id="sel-default" name="default" defaultValue="pro">{@render plans()}</Select>
    <Select id="sel-default-list" name="defaults" size={3} defaultValue="pro">{@render plans()}</Select>
    <Select id="sel-default-many" name="defaultMany" multiple defaultValue={['pro']}>{@render plans()}</Select>
    <Select id="sel-single-input" name="one" {...selectConfig} defaultValue="">{@render plans()}</Select>
    <Select id="sel-list-input" name="two" size={3} {...selectConfig} defaultValue={null}>{@render plans()}</Select>
    <Select id="sel-many-input" name="three" size={4} multiple value={multiInput} defaultValue={[]}>
      {@render plans()}
    </Select>
    <select id="sel-plain-many" name="plain" multiple><option>First</option></select>
  </form>

  <form id="sel-races">
    <Select id="sel-race" name="race" bind:value={race} defaultValue="Original">
      <option value="Original">Original</option>
      <option value="Revised">Revised</option>
      <option value="Edited">Edited</option>
    </Select>
    <Select id="sel-race-many" multiple name="extras" bind:value={raceMany} defaultValue={[]}>
      <option value="Edited">Edited</option><option value="Revised">Revised</option>
    </Select>
    <button type="reset" id="sel-reset-race">Reset selections</button>
    <button type="button" id="sel-same-race" onclick={() => (race = 'Edited')}>Repeat scalar value</button>
  </form>

  {#snippet letters(options: string[])}
    {#each options as letter}
      <option value={letter}>{letter}</option>
    {/each}
  {/snippet}

  {#each reorderCases as item (item.action)}
    <form id={`sel-reorder-${item.action}`}>
      <Select id={`sel-${item.action}-compact`} name="compact" defaultValue="B" bind:value={item.compact}>
        {@render letters(item.letters)}
      </Select>
      <Select id={`sel-${item.action}-list`} name="list" defaultValue="B" size={3} bind:value={item.list}>
        {@render letters(item.letters)}
      </Select>
      <Select id={`sel-${item.action}-many`} name="many" multiple defaultValue={['B']} bind:value={item.many}>
        {@render letters(item.letters)}
      </Select>
      <button id={`sel-run-${item.action}`} type="button" onclick={(event) => {
        event.currentTarget.form?.reset();
        item.letters = item.action === 'cancel' ? ['A', 'C', 'B'] : ['B', 'A', 'C'];
        if (item.action === 'write') {
          item.compact = item.list = 'A';
          item.many = ['A'];
        }
      }}>Reset and reorder</button>
    </form>
  {/each}

  <form id="sel-binding">
    <span {@attach changeBeforeSelect}></span>
    <Select id="sel-before-attach" name="before" bind:value={beforeAttachment}>
      {@render letters(['A', 'B', 'C'])}
    </Select>
    <Select id="sel-normalized" name="normalized" onchange={logSelect}
      bind:value={() => normalized, (next) => { normalized = next === 'B' ? 'A' : next; }}>
      {@render letters(['A', 'B', 'C'])}
    </Select>
    <Select id="sel-corrected" name="corrected"
      bind:value={() => corrected, (next) => { corrected = next === 'B' ? 'A' : next; }}
      onchange={(event) => {
        logSelect(event);
        seenDuringChange = corrected;
        corrected = 'C';
      }}>
      {@render letters(['A', 'B', 'C'])}
    </Select>
  </form>

  <button type="button" id="sel-update" onclick={() => {
    selectConfig = { ...selectConfig, title: 'Updated' };
    baseline = 'pro';
  }}>Update defaults</button>
  <button type="button" id="sel-release" onclick={() => {
    selectConfig.value = undefined;
    multiInput = undefined;
  }}>Release</button>
  <button type="button" id="sel-write" onclick={() => {
    selectConfig.value = 'basic';
    multiInput = ['basic'];
    selectPlan = 'basic';
    selectList = selectNoEmpty = 'basic';
  }}>Choose Basic</button>
  <button type="button" id="sel-remember" onclick={() => (previousMany = selectMany)}>Remember selection</button>
  <button type="button" id="sel-clear" onclick={() => {
    selectList = selectNoEmpty = null;
    selectMany = [];
  }}>Clear lists</button>
  <button type="button" id="sel-edit" onclick={() => {
    otherPlan = selectPlan = 'pro';
    race = 'Edited';
    raceMany = ['Edited'];
  }}>Edit</button>
  <button type="button" id="sel-revise" onclick={() => {
    race = 'Revised';
    raceMany.push('Revised');
  }}>Revise</button>
  <button type="button" id="sel-move" onclick={() => (owner = 'sel-owner-b')}>Change owner</button>
  <button type="button" id="sel-toggle" onclick={() => (showSelect = !showSelect)}>Toggle plan</button>
  <button type="button" id="sel-disabled-values" onclick={() => (selectMany = ['disabled', 'c', 'old'])}>Select disabled</button>
  <button type="button" id="sel-reorder" onclick={() => {
    choices = ['c', 'b', 'd', 'a'];
    defaults.splice(0, 2, 'c');
  }}>Change extras</button>
  <button type="button" id="sel-remove" onclick={() => {
    choices = ['b', 'c'];
    selectMany = ['b'];
  }}>Replace extras</button>
  <output id="sel-model" hidden>{JSON.stringify({
    selectPlan, selectList, selectNoEmpty, selectMany, original, selectConfig, input: selectConfig.value,
    multiInput, otherPlan, race, raceMany, submitted, selectEvents, cleanups, attached: selectedNode?.id,
    compactSizes, largerSizes, sizeInput, freshArray: selectMany !== previousMany,
    normalized, corrected, seenDuringChange, beforeAttachment, reorderCases
  }, (_, value) => value === undefined ? 'undefined' : value)}</output>

  <Select id="sel-light" />
  <section data-svelix-theme="dark">
    <Select id="sel-dark" />
    <section data-svelix-theme="light"><Select id="sel-nested" /></section>
    <Select id="sel-token" style="--svelix-background: rgb(124 58 237)" />
    <Select id="sel-class" class="consumer-select" />
    <select id="sel-host"></select>
  </section>
  <form id="sel-sizes">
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
          {@const id = `sel-size-${i}-${mode}`}
          {@const peer = `sel-native-${i}-${mode}`}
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
    <button type="button" id="sel-size-write" onclick={() => {
      sizeInput = 'basic';
      compactSizes.fill('basic');
      largerSizes.fill('basic');
    }}>Choose Basic</button>
  </form>
</div>

<div id="txt-examples" hidden data-svelix-theme="light">
  <form id="txt-ownership" onsubmit={(event) => {
    event.preventDefault();
    textSubmitter = event.submitter?.id ?? '';
  }}>
    <Textarea id="txt-empty" name="empty" />
    <Textarea id="txt-unset" name="unset" value={undefined} />
    <Textarea id="txt-default" name="initial" defaultValue={draft} />
    <Textarea id="txt-one" name="one" value={textInput} defaultValue="" data-version={textVersion}
      oninput={logText} onchange={logText} {@attach captureTextarea} />
    <Textarea id="txt-bound" name="bound" bind:value={textBound} defaultValue="Start"
      rows={4} cols={8} wrap="soft" dirname="direction" autocomplete="off" placeholder="Your notes"
      data-version={textVersion} oninput={logText} onchange={logText} {@attach captureTextarea} />
    <Textarea id="txt-hard" name="hard" cols={4} wrap="hard" style="font: 16px monospace" value="abcdefghijk" />
    <textarea id="txt-native-hard" name="native-hard" cols={4} wrap="hard" style="font: 16px monospace">abcdefghijk</textarea>
    {#each ['empty', 'unset', 'initial', 'one', 'bound'] as name (name)}
      <textarea id={`txt-peer-${name}`} name={`peer-${name}`}></textarea>
    {/each}
    <button id="txt-submit">Submit</button>
  </form>
  <button id="txt-update" onclick={() => textVersion++}>Rerender</button>
  <button id="txt-release" onclick={() => (textInput = undefined)}>Release</button>
  <button id="txt-write" onclick={() => { textInput = 'New'; textBound = 'New'; }}>Write</button>

  <form id="txt-owner-a">
    <label for="txt-notes">Notes</label>
    <p id="txt-info">Two to five characters.</p>
    <p id="txt-error">Notes are required.</p>
    <button type="button" id="txt-start">Start</button>
    <Textarea id="txt-disabled" name="disabled" disabled required {...{ autofocus: true }} />
    <fieldset disabled><Textarea id="txt-fieldset" name="fieldset" required /></fieldset>
    <label>Archive<Textarea id="txt-readonly" name="archive" readonly required value="Saved" /></label>
    <button type="reset" id="txt-reset">Reset notes</button>
    <Textarea name="" /><Textarea />
  </form>
  <button type="button" id="txt-before">Before notes</button>
  {#if showNotes}
    <Textarea id="txt-notes" class="notes" style="--example: yes" data-field="notes"
      name="notes" form={textOwner} required minlength={2} maxlength={5} autocomplete="off"
      aria-describedby="txt-info txt-error" bind:value={notes} defaultValue={textBaseline}
      oninvalid={logText} {...editorEvents} {@attach captureTextarea} />
  {/if}
  <form id="txt-owner-b">
    <Textarea id="txt-other" name="other" bind:value={otherNotes} defaultValue="" />
    <Textarea id="txt-equal" name="equal" bind:value={equalNotes} defaultValue="Equal" />
    <Textarea id="txt-implicit" name="implicit" bind:value={implicitNotes} />
  </form>
  <button id="txt-edit" onclick={() => {
    notes = 'Edited'; otherNotes = equalNotes = implicitNotes = 'Edited'; textBaseline = 'Next';
  }}>Edit drafts</button>
  <button id="txt-move" onclick={() => (textOwner = 'txt-owner-b')}>Change owner</button>
  <button id="txt-toggle" onclick={() => (showNotes = !showNotes)}>Toggle notes</button>

  <textarea id="txt-copy">Copy&#10;this</textarea>
  <textarea id="txt-native" {...editorEvents} {@attach captureTextarea}></textarea>
  <Textarea id="txt-editor" bind:value={editor} {...editorEvents} {@attach captureTextarea} />
  <button id="txt-cancel" onclick={() => (cancelEdit = !cancelEdit)}>Toggle veto</button>
  <form id="txt-races">
    <Textarea id="txt-race" name="race" bind:value={textRace} defaultValue="Original" />
    <button id="txt-reset-race" type="reset">Reset draft</button>
  </form>
  <button id="txt-revise" onclick={() => (textRace = 'Revised')}>Revise</button>
  <button id="txt-restore" onclick={() => (textRace = 'Edited')}>Restore</button>
  <form id="txt-binding">
    <span {@attach changeBeforeTextarea}></span>
    <Textarea id="txt-before-attach" name="before" bind:value={textBeforeAttach} />
    <Textarea id="txt-corrected" name="corrected"
      bind:value={() => textCorrected, next => { textCorrected = next === 'B' ? 'A' : next; }}
      oninput={() => {
        textDuringInput = textCorrected;
        if (textCorrected === 'A') textCorrected = 'C';
      }} />
  </form>
  <output id="txt-model">{JSON.stringify({
    textCorrected, textDuringInput, textBeforeAttach,
    textInput: textInput ?? 'undefined', textBound, textSubmitter, notes, otherNotes, equalNotes,
    implicitNotes, textRace, editor, textEvents, attached: textNode?.id ?? 'undefined', textCleanups
  })}</output>
  <Textarea id="txt-light" />
  <section data-svelix-theme="dark">
    <Textarea id="txt-dark" />
    <section data-svelix-theme="light"><Textarea id="txt-nested" /></section>
    <Textarea id="txt-token" style="--svelix-background: rgb(124 58 237)" />
    <Textarea id="txt-class" class="consumer-textarea" />
    <textarea id="txt-host"></textarea>
  </section>
</div>

<style>
  :global(.consumer-textarea) {
    background-color: rgb(4 120 87);
  }

  :global(.consumer-select) {
    background-color: rgb(4 120 87);
  }

  :global(.consumer-disclosure) {
    background-color: rgb(4 120 87);
  }

  :global(.consumer-disclosure[open] > summary) {
    margin-block-end: 21px;
  }

  :global(.help:popover-open) {
    background-color: rgb(4 120 87);
    inset: 2rem auto auto 1rem;
    margin: 0;
  }

  :global(.consumer-dialog) {
    background-color: rgb(4 120 87);
  }

  :global(.confirm::backdrop) {
    background-color: rgb(4 120 87 / 60%);
  }

  :global(.consumer-button) {
    background-color: rgb(4 120 87);
    color: white;
  }

  :global(.consumer-input) {
    --svelix-border: rgb(124 58 237);
  }

  :global(.consumer-label) {
    color: rgb(4 120 87);
  }

  :global(.consumer-separator) {
    --svelix-border: rgb(124 58 237);
  }
</style>
