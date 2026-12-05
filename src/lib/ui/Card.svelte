<script lang="ts">
  import type { Snippet } from 'svelte'

  type Props = {
    /** `section` when the card has its own heading, `div` otherwise. */
    as?: 'div' | 'section'
    /** Accessible name of a `section` (e.g. via `aria-labelledby`). */
    labelledby?: string
    padding?: 'normal' | 'compact' | 'none'
    /** Makes the whole card a link (it sinks slightly when pressed). */
    href?: string
    children: Snippet
  }

  let { as = 'div', labelledby, padding = 'normal', href, children }: Props = $props()
</script>

{#if href}
  <!-- Named by its whole content (figure and date), not just its heading. -->
  <a class="card link pressable {padding}" {href}>
    {@render children()}
  </a>
{:else}
  <svelte:element this={as} class="card {padding}" aria-labelledby={labelledby}>
    {@render children()}
  </svelte:element>
{/if}

<style>
  .card {
    background: var(--color-surface);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .link {
    color: inherit;
    text-decoration: none;
    touch-action: manipulation;
  }

  .link:active {
    box-shadow: var(--shadow-card-pressed);
    background: var(--color-surface-pressed);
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
