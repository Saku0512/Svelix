<script lang="ts">
  import { untrack } from 'svelte';
  import { createAttachmentKey } from 'svelte/attachments';
  import type { HTMLDialogAttributes } from 'svelte/elements';

  type DialogProps = Omit<HTMLDialogAttributes,
    'tabindex' | 'popover' | 'aria-modal' | `bind:${string}` | `on:${string}`>;

  let { children, open, ...rest }: DialogProps = $props();

  const initialOpen = untrack(() => open === true);
  const server = typeof document === 'undefined';
  const marker = untrack(() => {
    const keys = new Set(Object.keys(rest).map((key) => key.toLowerCase()));
    let name = 'data-svelix-ssr';
    while (keys.has(name)) name += '-x';
    return name;
  });
  // Keep initialization first in the same attachment spread as the caller's symbols.
  const initialization = { [createAttachmentKey()]: attachDialog };
  const reserved = new Set(['open', 'tabindex', 'popover', 'aria-modal']);
  const forwarded = $derived(Object.fromEntries(Reflect.ownKeys(rest)
    .filter((key) => typeof key === 'symbol' || !reserved.has(key.toLowerCase()))
    .map((key) => [key, Reflect.get(rest, key)])));

  function attachDialog(node: HTMLDialogElement): void {
    untrack(() => {
      // The live state of a server-rendered dialog may have changed before hydration.
      const hydrated = node.hasAttribute(marker);
      if (hydrated) node.removeAttribute(marker);
      else if (initialOpen) node.open = true;
    });
  }
</script>

<dialog
  {...initialization}
  {...forwarded}
  {...(server ? { [marker]: '' } : {})}
  {...(server && initialOpen ? { open: true } : {})}
>
  {@render children?.()}
</dialog>

<style>
  :where(dialog) {
    box-sizing: border-box;
    max-inline-size: calc(100vi - 2 * var(--svelix-spacing-md));
    max-block-size: calc(100vb - 2 * var(--svelix-spacing-md));
    overflow: auto;
    padding: var(--svelix-spacing-md);
    border: var(--svelix-border-width) solid var(--svelix-border);
    border-radius: var(--svelix-radius-md);
    background-color: var(--svelix-background);
    color: var(--svelix-foreground);
    font: inherit;
  }

  :where(dialog:focus-visible) {
    outline: var(--svelix-focus-ring-width) solid var(--svelix-focus-ring);
    outline-offset: var(--svelix-focus-ring-offset);
  }

  :where(dialog)::backdrop {
    background-color: color-mix(in srgb, var(--svelix-foreground) 32%, transparent);
  }
</style>
