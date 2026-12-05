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
  <a class="big-button {variant}" {href} {onclick}>{@render content()}</a>
{:else}
  <button class="big-button {variant}" {type} {disabled} {onclick}>{@render content()}</button>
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
    background: var(--color-primary);
    color: var(--color-on-primary);
    border: none;
    font-size: var(--text-button);
  }

  .primary:active {
    background: var(--color-primary-dark);
  }

  .secondary {
    min-height: var(--size-button-secondary);
    background: var(--color-surface);
    color: var(--color-primary);
    border: 2px solid var(--color-primary);
    font-size: var(--text-title-sm);
  }

  .secondary:active {
    background: var(--color-primary-tint);
  }

  .big-button:disabled {
    cursor: default;
    opacity: 0.55;
  }
</style>
