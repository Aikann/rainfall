<!-- Toggles a town in the favourites: a gold star when chosen, an outline otherwise. -->
<script lang="ts">
  import Icon from '../../lib/ui/Icon.svelte'

  type Props = {
    /** The town is a favourite. */
    pressed: boolean
    /** Accessible names, e.g. « Ajouter aux favoris » / « Retirer des favoris ». */
    addLabel: string
    removeLabel: string
    onclick: () => void
    disabled?: boolean
  }

  let { pressed, addLabel, removeLabel, onclick, disabled = false }: Props = $props()
</script>

<button
  class="pressable star"
  class:pressed
  type="button"
  aria-label={pressed ? removeLabel : addLabel}
  aria-pressed={pressed}
  {disabled}
  {onclick}
>
  <Icon name="star" size={1.4} strokeWidth={1.8} fill={pressed ? '#e8a317' : 'none'} />
</button>

<style>
  .star {
    flex: none;
    width: var(--size-icon-button);
    height: var(--size-icon-button);
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 2px solid var(--color-border-strong);
    border-radius: 50%;
    background: var(--color-surface);
    /* Outline star: 8.9:1 on white. */
    color: var(--color-text-muted);
    cursor: pointer;
    touch-action: manipulation;
  }

  .star.pressed {
    border-color: transparent;
    background: #fff6dd;
    /* Gold outline around the filled star: 3.4:1 on its background. */
    color: #9a6a08;
  }

  .star:disabled {
    cursor: default;
    opacity: 0.55;
  }

  @media (hover: hover) {
    .star:hover:not(:disabled) {
      background: var(--color-surface-pressed);
    }

    .star.pressed:hover:not(:disabled) {
      background: #ffefc4;
    }
  }
</style>
