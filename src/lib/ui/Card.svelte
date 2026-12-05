<script lang="ts">
  import type { Snippet } from 'svelte'

  type Props = {
    /** `section` when the card has its own heading, `div` otherwise. */
    as?: 'div' | 'section'
    /** Accessible name of a `section` (e.g. via `aria-labelledby`). */
    labelledby?: string
    padding?: 'normal' | 'compact' | 'none'
    children: Snippet
  }

  let { as = 'div', labelledby, padding = 'normal', children }: Props = $props()
</script>

<svelte:element this={as} class="card {padding}" aria-labelledby={labelledby}>
  {@render children()}
</svelte:element>

<style>
  .card {
    background: var(--color-surface);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .normal {
    padding: 20px;
  }

  .compact {
    padding: 14px 16px;
  }

  .none {
    padding: 0;
    gap: 0;
    overflow: hidden;
  }
</style>
