<script lang="ts">
  import { untrack } from 'svelte';
  import { createAttachmentKey } from 'svelte/attachments';
  import type { HTMLSelectAttributes } from 'svelte/elements';

  type ValueKeys =
    | 'value' | 'defaultValue' | 'defaultvalue'
    | `bind:${string}` | `on:${string}`;

  type SelectProps = Omit<HTMLSelectAttributes, ValueKeys | 'multiple'> & (
    | { multiple?: false | null; value?: string; defaultValue?: string }
    | { multiple?: false | null; size: number; value?: string | null; defaultValue?: string | null }
    | { multiple: true; value?: string[]; defaultValue?: string[] }
  );

  type Selection = string | null | string[];

  // Read parent input separately because local writeback may override a one-way prop.
  let {
    value: parentValue, value = $bindable(), defaultValue, multiple, size, children, onchange, ...rest
  }: SelectProps = $props();

  function snapshot(input: Selection | undefined) {
    return Array.isArray(input) ? [...input] : input;
  }

  function sameContents(a: Selection | undefined, b: Selection | undefined) {
    if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
    return a.length === b.length && a.every((item, i) => item === b[i]);
  }

  const initialInput = untrack(() => parentValue);
  const baseline = untrack(() => snapshot(defaultValue !== undefined ? defaultValue : initialInput));
  const initialSelection = untrack(() => initialInput === undefined ? baseline : snapshot(initialInput));
  // Preserve serialized sizes, including fractions, instead of assigning the integer IDL property.
  const sizeAttrs: Record<string, string | undefined> = $derived(size == null ? {} : { size: String(size) });
  const server = typeof document === 'undefined';
  const marker = untrack(() => {
    const keys = new Set(Object.keys(rest).map((key) => key.toLowerCase()));
    let name = 'data-svelix-ssr';
    while (keys.has(name)) name += '-x';
    return name;
  });
  const initialization = { [createAttachmentKey()]: attachSelect };

  function readSelection(node: HTMLSelectElement): Selection {
    if (node.multiple) return Array.from(node.selectedOptions, (option) => option.value);
    return node.selectedIndex === -1 ? null : node.value;
  }

  function matches(selection: Selection, option: HTMLOptionElement) {
    return Array.isArray(selection) ? selection.includes(option.value) : selection === option.value;
  }

  function applySelection(node: HTMLSelectElement, next: Selection): void {
    if (Array.isArray(next)) {
      for (const option of node.options) option.selected = matches(next, option);
    } else if (next === null) {
      node.selectedIndex = -1;
    } else {
      node.value = next;
    }
  }

  function attachSelect(node: HTMLSelectElement): () => void {
    let live = initialSelection;
    // Another attachment may have updated the parent since initial render.
    let previous = initialInput;
    let contents = initialInput === undefined ? undefined : initialSelection;
    let transformed = false;
    let optionsChanged = false;
    let revision = 0;
    const pending = new Map<ReturnType<typeof setTimeout>, Event>();

    function cancelPending() {
      for (const timer of pending.keys()) clearTimeout(timer);
      pending.clear();
    }

    function syncFromNode() {
      live = readSelection(node);
      if (parentValue !== undefined) {
        value = live;
        const result = parentValue;
        if (sameContents(result, live)) {
          transformed = false;
          previous = result;
          contents = snapshot(previous);
        } else if (result !== previous || !sameContents(result, contents)) {
          // A setter transformed the edit. The callback can still restore the
          // previous input, which must reach the node even if the values match.
          transformed = true;
        }
      }
    }

    function syncOptions() {
      optionsChanged = false;
      if (baseline !== undefined) {
        for (const option of node.options) {
          const selected = matches(baseline, option);
          if (option.defaultSelected !== selected) option.defaultSelected = selected;
        }
      }
      if (live !== undefined) applySelection(node, live);
    }

    untrack(() => {
      if (node.hasAttribute(marker)) {
        node.removeAttribute(marker);
        // Adopt edits only. Unedited multi-selects can have a parent array in
        // a different order from the options serialized by the server.
        if (initialSelection !== undefined && Array.from(node.options).some(
          (option) => option.selected !== matches(initialSelection, option)
        )) syncFromNode();
      }
      syncOptions();
    });

    $effect(() => {
      const next = parentValue;
      const values = snapshot(next);
      if (!transformed && next === previous && sameContents(values, contents)) return;
      transformed = false;
      previous = next;
      contents = values;
      revision++;
      live = values === undefined ? readSelection(node) : values;
      if (optionsChanged) syncOptions();
      else if (values !== undefined) applySelection(node, values);
    });

    // Reused options may now have different values. Wait for the reset outcome
    // before choosing between the frozen baseline and the pre-reset selection.
    const observer = new MutationObserver(() => {
      optionsChanged = true;
      if (pending.size === 0) syncOptions();
    });
    observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['value'] });

    const change = (event: Event) => {
      cancelPending();
      if (live !== undefined || parentValue !== undefined) syncFromNode();
      if (optionsChanged) syncOptions();
      onchange?.call(node, event as Event & { currentTarget: HTMLSelectElement });
    };

    const reset = (event: Event) => {
      const form = node.form;
      if (!event.isTrusted || !form || event.target !== form) return;
      const atReset = revision;
      // Trusted activation can restore native defaults after a parent write
      // flushed during reset dispatch. Reconcile the last successful reset.
      const timer = setTimeout(() => {
        pending.delete(timer);
        if (!node.isConnected) return;
        if (event.defaultPrevented || node.form !== form) {
          if (optionsChanged && pending.size === 0) syncOptions();
          return;
        }
        for (const later of pending.values()) {
          if (later.target === form && !later.defaultPrevented) return;
        }
        if (revision !== atReset) {
          if (previous === undefined) live = readSelection(node);
          if (optionsChanged) syncOptions();
          else if (contents !== undefined) applySelection(node, contents);
          return;
        }
        if (optionsChanged) {
          live = baseline;
          syncOptions();
        }
        if (live !== undefined || parentValue !== undefined) syncFromNode();
      }, 0);
      pending.set(timer, event);
    };

    node.addEventListener('change', change);
    node.ownerDocument.addEventListener('reset', reset, true);
    return () => {
      cancelPending();
      observer.disconnect();
      node.removeEventListener('change', change);
      node.ownerDocument.removeEventListener('reset', reset, true);
    };
  }
</script>

<select
  {...initialization}
  {...rest}
  {...sizeAttrs}
  {...(server ? { [marker]: '' } : {})}
  {...(server && initialSelection !== undefined ? { value: initialSelection } : {})}
  {multiple}
>
  {@render children?.()}
</select>

<style>
  :where(select) {
    box-sizing: border-box;
    max-inline-size: 100%;
    min-block-size: 3rem;
    padding-block: var(--svelix-spacing-xs);
    padding-inline: var(--svelix-spacing-sm);
    border: var(--svelix-border-width) solid var(--svelix-border);
    border-radius: var(--svelix-radius-sm);
    background-color: var(--svelix-background);
    color: var(--svelix-foreground);
    font: inherit;
    font-size: max(1rem, 1em);
    line-height: 1.5;
  }

  :where(select:focus-visible) {
    outline: var(--svelix-focus-ring-width) solid var(--svelix-focus-ring);
    outline-offset: var(--svelix-focus-ring-offset);
  }

  :where(select:user-invalid, select[aria-invalid='true']) {
    border-color: var(--svelix-danger);
  }

  :where(select:disabled) {
    background-color: var(--svelix-muted);
    color: var(--svelix-muted-foreground);
    cursor: not-allowed;
  }
</style>
