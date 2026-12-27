<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';

  type PopoverProps = Omit<HTMLAttributes<HTMLDivElement>,
    'popover' | `bind:${string}` | `on:${string}`> & {
    popover?: 'auto' | 'manual';
  };

  let { popover = 'auto', children, ...rest }: PopoverProps = $props();
</script>

<div {...rest} {popover}>
  {@render children?.()}
</div>

<style>
  :where(div[popover]) {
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

  :where(div[popover]:focus-visible) {
    outline: var(--svelix-focus-ring-width) solid var(--svelix-focus-ring);
    outline-offset: var(--svelix-focus-ring-offset);
  }
</style>
