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

  function attachTextarea(node: HTMLTextAreaElement): () => void {
    let previous = initialInput;
    const pending = new Set<ReturnType<typeof setTimeout>>();

    function cancelPending() {
      for (const timer of pending) clearTimeout(timer);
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
      const { selectionStart, selectionEnd, selectionDirection } = node;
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
      cancelPending();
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
      // A trusted reset may finish its default action after the microtask queue.
      const timer = setTimeout(() => {
        pending.delete(timer);
        if (!event.defaultPrevented && node.isConnected && node.form === form) syncFromNode();
      }, 0);
      pending.add(timer);
    }

    node.addEventListener('input', input);
    node.ownerDocument.addEventListener('reset', reset, true);
    return () => {
      cancelPending();
      node.removeEventListener('input', input);
      node.ownerDocument.removeEventListener('reset', reset, true);
    };
  }
</script>

<textarea
  {...initialization}
  {...rest}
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
