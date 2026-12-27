<script lang="ts">
  import { untrack } from 'svelte';
  import { createAttachmentKey } from 'svelte/attachments';
  import type { HTMLTextareaAttributes } from 'svelte/elements';

  type ValueKeys =
    | 'value' | 'defaultValue' | 'defaultvalue'
    | `bind:${string}` | `on:${string}`;

  type TextareaProps = Omit<HTMLTextareaAttributes, ValueKeys | 'children'> & {
    value?: string;
    defaultValue?: string;
  };

  // A local write to a one-way prop must not count as a changed parent input.
  let { value: parentValue, value = $bindable(), defaultValue, oninput, ...rest }: TextareaProps = $props();

  const initialInput = untrack(() => parentValue);
  const initialText = untrack(() => value ?? defaultValue ?? '');
  const baseline = untrack(() => defaultValue !== undefined ? defaultValue : value);
  // HTML parsing consumes one leading LF immediately after the start tag.
  const normalized = initialText.replace(/\r\n?/g, '\n');
  const serializedText = normalized.startsWith('\n') ? '\n' + normalized : normalized;
  // Run before forwarded attachments so consumers see the initialized native field.
  const initialization = { [createAttachmentKey()]: attachTextarea };

  // Svelte can clear pristine server text before attachments run. Capture focus
  // before creating the template and use the range only for that exact node.
  function focusedSelection() {
    const node = document.activeElement;
    if (!(node instanceof HTMLTextAreaElement)) return;
    const { selectionStart, selectionEnd, selectionDirection } = node;
    return { node, selectionStart, selectionEnd, selectionDirection };
  }
  let early = typeof document === 'undefined' ? undefined : focusedSelection();

  // A retained, detached textarea can still dispatch native events such as
  // invalid. Keep Svelte's forwarding and guard callbacks after teardown.
  let disposed = false;
  const forwarded = $derived.by(() => {
    const attrs = { ...rest };
    for (const [key, handler] of Object.entries(attrs)) {
      if (key.startsWith('on') && typeof handler === 'function') {
        Reflect.set(attrs, key, function (this: HTMLTextAreaElement, event: Event) {
          if (!disposed) return handler.call(this, event);
        });
      }
    }
    return attrs;
  });

  function attachTextarea(node: HTMLTextAreaElement): () => void {
    let previous = initialInput;
    let revision = 0;
    const pending = new Map<ReturnType<typeof setTimeout>, Event>();

    function cancelPending() {
      for (const timer of pending.keys()) clearTimeout(timer);
      pending.clear();
    }

    function syncFromNode() {
      if (parentValue === undefined) return;
      const live = node.value;
      value = live;
      // Compare the next input with what the node actually displays. A setter
      // can transform an edit and the callback can then restore the old input.
      if (parentValue !== previous) previous = live;
    }

    untrack(() => {
      const { selectionStart, selectionEnd, selectionDirection } = early?.node === node ? early : node;
      early = undefined;
      // Restore pristine SSR text. Native dirty values, including an early clear,
      // survive defaultValue changes on the same node.
      node.defaultValue = initialText;
      const live = node.value;
      node.defaultValue = baseline ?? '';
      if (node.value !== live) node.value = live;
      if (node.selectionStart !== selectionStart || node.selectionEnd !== selectionEnd ||
          node.selectionDirection !== selectionDirection) {
        node.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
      }
      if (parentValue === initialInput && live !== initialInput) syncFromNode();
    });

    $effect(() => {
      const next = parentValue;
      if (next === previous) return;
      previous = next;
      revision++;
      if (next !== undefined && node.value !== next) node.value = next;
    });

    function input(event: Event) {
      cancelPending();
      syncFromNode();
      oninput?.call(node, event as Event & { currentTarget: HTMLTextAreaElement });
    }

    function reset(event: Event) {
      const form = node.form;
      if (!event.isTrusted || !form || event.target !== form) return;
      const atReset = revision;
      // Native activation can overwrite a parent write flushed during dispatch.
      // Only the last successful reset for this owner needs reconciliation.
      const timer = setTimeout(() => {
        pending.delete(timer);
        if (event.defaultPrevented || !node.isConnected || node.form !== form) return;
        for (const later of pending.values()) {
          if (later.target === form && !later.defaultPrevented) return;
        }
        if (revision === atReset) syncFromNode();
        else if (previous !== undefined && node.value !== previous) node.value = previous;
      }, 0);
      pending.set(timer, event);
    }

    node.addEventListener('input', input);
    node.ownerDocument.addEventListener('reset', reset, true);
    return () => {
      disposed = true;
      cancelPending();
      node.removeEventListener('input', input);
      node.ownerDocument.removeEventListener('reset', reset, true);
    };
  }
</script>

<textarea
  {...initialization}
  {...forwarded}
  value={typeof document === 'undefined' ? serializedText : undefined}
></textarea>

<style>
  :where(textarea) {
    box-sizing: border-box;
    max-inline-size: 100%;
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

  :where(textarea)::placeholder {
    color: var(--svelix-muted-foreground);
    opacity: 1;
  }

  :where(textarea:focus-visible) {
    outline: var(--svelix-focus-ring-width) solid var(--svelix-focus-ring);
    outline-offset: var(--svelix-focus-ring-offset);
  }

  :where(textarea:user-invalid, textarea[aria-invalid='true']) {
    border-color: var(--svelix-danger);
  }

  :where(textarea:disabled, textarea[readonly]) {
    background-color: var(--svelix-muted);
    color: var(--svelix-muted-foreground);
  }

  :where(textarea:disabled) {
    cursor: not-allowed;
  }
</style>
