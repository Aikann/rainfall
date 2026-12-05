<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'
  import type { IconName } from './icons'

  type Props = {
    /** `primary`: filled, 80px. `secondary`: outlined, 68px. */
    variant?: 'primary' | 'secondary'
    /** Renders a link instead of a button. */
    href?: string
    onclick?: (event: MouseEvent) => void
    type?: 'button' | 'submit'
    disabled?: boolean
    icon?: IconName
    children: Snippet
  }

  let {
    variant = 'primary',
    href,
    onclick,
    type = 'button',
    disabled = false,
    icon,
    children,
  }: Props = $props()
</script>

{#snippet content()}
  {#if icon}<Icon name={icon} size={1.1} strokeWidth={2.5} />{/if}
  <span>{@render children()}</span>
{/snippet}

{#if href && !disabled}
  <a class="pressable big-button {variant}" {href} {onclick}>{@render content()}</a>
{:else}
  <button class="pressable big-button {variant}" {type} {disabled} {onclick}>
    {@render content()}
  </button>
{/if}

<style>
  .big-button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    width: 100%;
    padding: 0.4rem 1rem;
    border-radius: var(--radius-button);
    font-weight: 700;
    line-height: 1.15;
    text-align: center;
    text-decoration: none;
    cursor: pointer;
    touch-action: manipulation;
  }

  .primary {
    min-height: var(--size-button);
    background: var(--gradient-primary);
    color: var(--color-on-primary);
    border: none;
    font-size: var(--text-button);
    box-shadow: var(--shadow-primary);
  }

  .primary:active:not(:disabled) {
    background: var(--gradient-primary-pressed);
    box-shadow: var(--shadow-primary-pressed);
  }

  .secondary {
    min-height: var(--size-button-secondary);
    background: var(--color-surface);
    color: var(--color-primary);
    border: 2px solid var(--color-primary);
    font-size: var(--text-title-sm);
  }

  .secondary {
    box-shadow: 0 2px 8px rgba(15, 27, 45, 0.06);
  }

  .secondary:active:not(:disabled) {
    background: var(--color-primary-tint);
  }

  @media (hover: hover) {
    .primary:hover:not(:disabled) {
      filter: brightness(1.06);
    }

    .secondary:hover:not(:disabled) {
      background: var(--color-surface-pressed);
    }
  }

  .big-button:disabled {
    cursor: default;
    opacity: 0.55;
    box-shadow: none;
  }
</style>
