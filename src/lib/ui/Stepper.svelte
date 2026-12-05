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

  // Holding − or + repeats the step, faster after a while; a plain tap
  // still goes through `onclick` (keyboard and VoiceOver included).
  let holdTimer: ReturnType<typeof setTimeout> | undefined
  let repeated = false

  function startHold(delta: number) {
    stopHold()
    repeated = false
    let delay = 400
    const tick = () => {
      repeated = true
      const next = stepAmount(value, delta, min, max)
      // At 0 or the maximum the button is disabled and may never get its
      // pointerup: stop here rather than keep fighting what is typed next.
      if (next === value) return stopHold()
      value = next
      delay = Math.max(60, delay * 0.8)
      holdTimer = setTimeout(tick, delay)
    }
    holdTimer = setTimeout(tick, delay)
  }

  function stopHold() {
    clearTimeout(holdTimer)
    holdTimer = undefined
  }

  /** A hold cut short (scrolling): no click follows, so forget it. */
  function cancelHold() {
    stopHold()
    repeated = false
  }

  function tap(event: MouseEvent, delta: number) {
    // The click that ends a hold must not add one more step. Keyboard and
    // VoiceOver clicks (detail 0) always count.
    if (repeated && event.detail !== 0) {
      repeated = false
      return
    }
    change(delta)
  }

  $effect(() => stopHold)

  function onfocus(event: FocusEvent) {
    stopHold()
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
      class="pressable round minus"
      aria-label="Moins {stepLabel} {unit}"
      disabled={value <= min}
      onclick={(event) => tap(event, -step)}
      onpointerdown={() => startHold(-step)}
      onpointerup={stopHold}
      onpointerleave={stopHold}
      onpointercancel={cancelHold}
      oncontextmenu={(event) => event.preventDefault()}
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
      class="pressable round plus"
      aria-label="Plus {stepLabel} {unit}"
      disabled={value >= max}
      onclick={(event) => tap(event, step)}
      onpointerdown={() => startHold(step)}
      onpointerup={stopHold}
      onpointerleave={stopHold}
      onpointercancel={cancelHold}
      oncontextmenu={(event) => event.preventDefault()}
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
    background: var(--gradient-primary);
    color: var(--color-on-primary);
    border: none;
    box-shadow: var(--shadow-primary);
  }

  .round {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  .round:active:not(:disabled) {
    transform: scale(0.92);
  }

  .minus:active:not(:disabled) {
    background: var(--color-primary-tint);
  }

  .round:disabled {
    cursor: default;
    opacity: 0.4;
    box-shadow: none;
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
