<script lang="ts">
  import Icon from './Icon.svelte'
  import type { IconName } from './icons'

  type Props = {
    /** Accessible name: the button has no visible text. */
    label: string
    icon: IconName
    /** Renders a link instead of a button. */
    href?: string
    onclick?: (event: MouseEvent) => void
    disabled?: boolean
  }

  let { label, icon, href, onclick, disabled = false }: Props = $props()
</script>

{#if href && !disabled}
  <a class="pressable icon-button" {href} aria-label={label} {onclick}>
    <Icon name={icon} size={1.3} strokeWidth={2} />
  </a>
{:else}
  <button class="pressable icon-button" type="button" aria-label={label} {disabled} {onclick}>
    <Icon name={icon} size={1.3} strokeWidth={2} />
  </button>
{/if}

<style>
  .icon-button {
    flex: none;
    width: var(--size-icon-button);
    height: var(--size-icon-button);
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    border-radius: 50%;
    border: none;
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
    color: var(--color-text);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    cursor: pointer;
    touch-action: manipulation;
  }

  .icon-button:active {
    background: var(--color-primary-tint);
  }

  .icon-button:disabled {
    cursor: default;
    opacity: 0.4;
    box-shadow: none;
  }

  @media (hover: hover) {
    .icon-button:hover:not(:disabled) {
      box-shadow: var(--shadow-raised-hover);
    }
  }
</style>
