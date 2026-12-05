<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  type Props = {
    /** Main text, e.g. "Seuil d'un jour de pluie" or "Mardi 3". */
    label: string
    /** Secondary line under the label. */
    detail?: string
    /** Right-hand value, e.g. "1 mm" or "4,5 mm". */
    value?: string
    /** Emphasises the value (reading amounts). */
    strongValue?: boolean
    /** Makes the row a link. */
    href?: string
    /** Makes the row a button. */
    onclick?: (event: MouseEvent) => void
    /** Extra content under the label (e.g. a Tag). */
    children?: Snippet
  }

  let { label, detail, value, strongValue = false, href, onclick, children }: Props = $props()
  let interactive = $derived(href !== undefined || onclick !== undefined)
</script>

{#snippet content()}
  <span class="text">
    <span class="label">{label}</span>
    {#if detail}<span class="detail">{detail}</span>{/if}
    {#if children}{@render children()}{/if}
  </span>
  {#if value || interactive}
    <span class="end">
      {#if value}<span class="value" class:strong={strongValue}>{value}</span>{/if}
      {#if interactive}<Icon name="chevronRight" size={1.1} strokeWidth={2.5} />{/if}
    </span>
  {/if}
{/snippet}

{#if href}
  <a class="list-row" {href} {onclick}>{@render content()}</a>
{:else if onclick}
  <button class="list-row" type="button" {onclick}>{@render content()}</button>
{:else}
  <div class="list-row">{@render content()}</div>
{/if}

<style>
  .list-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    width: 100%;
    min-height: 3rem;
    padding: 0.6rem 16px;
    border: none;
    background: transparent;
    color: var(--color-text);
    text-align: left;
    text-decoration: none;
    font-size: var(--text-base);
    line-height: 1.3;
  }

  /* Rows stacked in one card are separated by a thin line. */
  .list-row:not(:last-child) {
    border-bottom: 1px solid var(--color-track);
  }

  a.list-row,
  button.list-row {
    cursor: pointer;
    touch-action: manipulation;
    transition: background-color var(--duration-press) var(--ease-out);
  }

  a.list-row:active,
  button.list-row:active {
    background: var(--color-surface-pressed);
  }

  @media (hover: hover) {
    a.list-row:hover,
    button.list-row:hover {
      background: var(--color-surface-pressed);
    }
  }

  .list-row:focus-visible {
    outline-offset: -3px;
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
  }

  .detail {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .end {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    flex: none;
    color: var(--color-text-muted);
  }

  .value.strong {
    font-size: var(--text-button);
    font-weight: 700;
    color: var(--color-primary);
    white-space: nowrap;
  }
</style>
