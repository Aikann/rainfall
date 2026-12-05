<script lang="ts">
  import { clampAmount, formatAmount, parseAmount, stepAmount } from '../format'
  import Icon from './Icon.svelte'

  type Props = {
    /** Amount in mm (bindable). */
    value?: number
    /** Visible label, e.g. "Quantité relevée". */
    label: string
    /** Id of the text field (the label points to it). */
    id: string
    step?: number
    min?: number
    max?: number
    unit?: string
  }

  let {
    value = $bindable(0),
    label,
    id,
    step = 0.5,
    min = 0,
    max = Infinity,
    unit = 'mm',
  }: Props = $props()

  // While the field has focus, show what the user types; otherwise the value.
  let editing = $state(false)
  let draft = $state('')
  let shown = $derived(editing ? draft : formatAmount(value))
  let stepLabel = $derived(formatAmount(step))

  function change(delta: number) {
    value = stepAmount(value, delta, min, max)
  }

  function onfocus(event: FocusEvent) {
    draft = formatAmount(value)
    editing = true
    const input = event.currentTarget as HTMLInputElement
    // Select everything so typing replaces the value.
    requestAnimationFrame(() => input.select())
  }

  function commit() {
    const parsed = parseAmount(draft)
    if (parsed !== null) value = clampAmount(parsed, min, max)
    editing = false
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') (event.currentTarget as HTMLInputElement).blur()
    if (event.key === 'Escape') {
      draft = formatAmount(value)
      ;(event.currentTarget as HTMLInputElement).blur()
    }
  }
</script>

<div class="stepper">
  <label class="label" for={id}>{label}</label>
  <div class="row">
    <button
      type="button"
      class="round minus"
      aria-label="Moins {stepLabel} {unit}"
      disabled={value <= min}
      onclick={() => change(-step)}
    >
      <Icon name="minus" size={1.6} strokeWidth={3} />
    </button>
    <div class="value">
      <input
        {id}
        type="text"
        inputmode="decimal"
        enterkeyhint="done"
        autocomplete="off"
        spellcheck="false"
        aria-describedby="{id}-unit"
        data-testid="stepper-value"
        value={shown}
        oninput={(event) => (draft = event.currentTarget.value)}
        {onfocus}
        onblur={commit}
        {onkeydown}
      />
      <span class="unit" id="{id}-unit">{unit}</span>
    </div>
    <button
      type="button"
      class="round plus"
      aria-label="Plus {stepLabel} {unit}"
      disabled={value >= max}
      onclick={() => change(step)}
    >
      <Icon name="plus" size={1.6} strokeWidth={3} />
    </button>
  </div>
</div>

<style>
  .stepper {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.7rem;
  }

  .label {
    font-size: var(--text-base);
    color: var(--color-text-muted);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;
  }

  .round {
    flex: none;
    width: var(--size-stepper);
    height: var(--size-stepper);
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--text-base);
    cursor: pointer;
    touch-action: manipulation;
  }

  .minus {
    background: var(--color-surface);
    color: var(--color-primary);
    border: 2px solid var(--color-primary);
  }

  .plus {
    background: var(--color-primary);
    color: var(--color-on-primary);
    border: 2px solid var(--color-primary);
  }

  .round:disabled {
    cursor: default;
    opacity: 0.4;
  }

  .value {
    flex: 1 1 0;
    min-width: 0;
    max-width: 8em;
    display: flex;
    flex-direction: column;
    align-items: center;
    /* The figure shrinks with its box at very large text sizes. */
    container-type: inline-size;
  }

  input {
    width: 100%;
    min-height: var(--touch-min);
    border: none;
    border-bottom: 3px solid var(--color-primary);
    border-radius: 0;
    background: transparent;
    padding: 0;
    text-align: center;
    font-size: min(var(--text-figure), 40cqi);
    font-weight: 700;
    line-height: 1.1;
    color: var(--color-text);
  }

  input:focus-visible {
    outline: none;
    background: var(--color-primary-tint);
    border-radius: 8px 8px 0 0;
  }

  .unit {
    font-size: var(--text-title-sm);
    font-weight: 700;
    line-height: 1.2;
    padding-top: 0.2rem;
  }
</style>
