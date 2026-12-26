<script lang="ts" generics="T extends string">
  import type { Snippet } from 'svelte'

  type Option = { value: T; label: string }

  type Props = {
    /** Accessible name of the group (e.g. "Taille du texte"). */
    label: string
    /** Hides the label visually; it stays available to screen readers. */
    hideLabel?: boolean
    options: readonly Option[]
    /** Selected value (bindable). `undefined` → nothing selected yet. */
    value?: T
    /** Radio group name; must be unique on the page. */
    name: string
    /**
     * `track`: segments on a grey track, selected one white (Mois / Année).
     * `solid`: separate buttons, selected one filled with the primary colour.
     */
    variant?: 'track' | 'solid'
    /** A decorative picture above each option's label. */
    picture?: Snippet<[T]>
    onchange?: (value: T) => void
  }

  let {
    label,
    hideLabel = false,
    options,
    value = $bindable(),
    name,
    variant = 'solid',
    picture,
    onchange,
  }: Props = $props()
</script>

<!-- Native radio buttons: arrow keys, VoiceOver and forms work for free. -->
<fieldset class="segmented {variant}">
  <legend class:visually-hidden={hideLabel}>{label}</legend>
  <div class="options">
    {#each options as option (option.value)}
      <label class="option pressable" class:selected={option.value === value}>
        <input
          class="visually-hidden"
          type="radio"
          {name}
          value={option.value}
          checked={option.value === value}
          onchange={() => {
            value = option.value
            onchange?.(option.value)
          }}
        />
        {@render picture?.(option.value)}
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .segmented {
    border: none;
    margin: 0;
    padding: 0;
    min-width: 0;
  }

  legend {
    padding: 0;
    margin-bottom: 0.5rem;
    font-size: var(--text-base);
    font-weight: 700;
    line-height: 1.3;
  }

  .options {
    display: flex;
    gap: 10px;
  }

  .option {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    line-height: 1.15;
    padding: 0.2rem 0.4rem;
    cursor: pointer;
    touch-action: manipulation;
  }

  .option:has(input:focus-visible) {
    outline: 3px solid var(--color-primary);
    outline-offset: 3px;
  }

  /* Solid: Oui / Non, text size. */
  .solid .option {
    min-height: var(--size-choice);
    border-radius: var(--radius-control);
    border: 2px solid var(--color-border);
    background: var(--color-surface);
    font-size: var(--text-lead);
    font-weight: 700;
  }

  .solid .option.selected {
    border-color: var(--color-primary);
    background: var(--gradient-primary);
    color: var(--color-on-primary);
    box-shadow: var(--shadow-primary-pressed);
  }

  /* Track: Mois / Année. */
  .track .options {
    gap: 0;
    padding: 4px;
    border-radius: 18px;
    background: var(--color-track);
  }

  .track .option {
    min-height: var(--size-segment);
    border-radius: 14px;
    font-size: var(--text-base);
    color: var(--color-text-muted);
  }

  .track .option.selected {
    background: var(--color-surface);
    color: var(--color-text);
    font-weight: 700;
    box-shadow:
      0 1px 2px rgba(15, 27, 45, 0.08),
      0 3px 8px rgba(15, 27, 45, 0.08);
  }

  @media (hover: hover) {
    .track .option:not(.selected):hover {
      background: rgba(255, 255, 255, 0.6);
    }

    .solid .option:not(.selected):hover {
      background: var(--color-surface-pressed);
    }
  }
</style>
