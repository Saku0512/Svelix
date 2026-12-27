<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { createAttachmentKey } from 'svelte/attachments';
  import type { HTMLDetailsAttributes } from 'svelte/elements';

  type DisclosureProps = Omit<HTMLDetailsAttributes,
    'open' | `bind:${string}` | `on:${string}`> & {
    summary: string | Snippet;
    open?: boolean;
  };

  let { summary, open = $bindable(), name, children, ontoggle, ...rest }: DisclosureProps = $props();

  const initialOpen = untrack(() => open === true);
  const server = typeof document === 'undefined';
  const marker = untrack(() => {
    const keys = new Set(Object.keys(rest).map((key) => key.toLowerCase()));
    let name = 'data-svelix-ssr';
    while (keys.has(name)) name += '-x';
    return name;
  });
  // Run local initialization before caller attachments observe the native node.
  const initialization = { [createAttachmentKey()]: attachDisclosure };

  function attachDisclosure(node: HTMLDetailsElement): () => void {
    let previousOpen: boolean | undefined;
    untrack(() => {
      previousOpen = open;
      if (node.hasAttribute(marker)) {
        node.removeAttribute(marker);
        if (open !== undefined && open !== node.open) {
          open = node.open;
          previousOpen = open;
        }
      } else if (initialOpen) {
        node.open = true;
      }
    });

    $effect(() => {
      const nextOpen = open;
      if (nextOpen === previousOpen) return;
      previousOpen = nextOpen;
      if (nextOpen !== undefined && nextOpen !== node.open) node.open = nextOpen;
    });

    const syncOpen = (event: ToggleEvent) => {
      if (open !== undefined && open !== node.open) {
        open = node.open;
        previousOpen = open;
      }
      ontoggle?.call(node, event as ToggleEvent & { currentTarget: HTMLDetailsElement });
    };
    node.addEventListener('toggle', syncOpen);
    return () => { node.removeEventListener('toggle', syncOpen); };
  }
</script>

<details
  {...initialization}
  {...rest}
  {...(server ? { [marker]: '' } : {})}
  {...(server && initialOpen ? { open: true } : {})}
  name={name === '' ? undefined : name}
>
  <summary>
    {#if typeof summary === 'string'}{summary}{:else}{@render summary()}{/if}
  </summary>
  {@render children?.()}
</details>

<style>
  :where(details) {
    padding: var(--svelix-spacing-sm);
    border: var(--svelix-border-width) solid var(--svelix-border);
    border-radius: var(--svelix-radius-sm);
    background-color: var(--svelix-background);
    color: var(--svelix-foreground);
  }

  :where(summary) {
    cursor: pointer;
  }

  :where(details[open] > summary) {
    margin-block-end: var(--svelix-spacing-sm);
  }

  :where(summary:focus-visible) {
    outline: var(--svelix-focus-ring-width) solid var(--svelix-focus-ring);
    outline-offset: var(--svelix-focus-ring-offset);
  }
</style>
