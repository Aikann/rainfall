<!-- A figure that counts up to its value (instant with "reduce motion"). -->
<script lang="ts">
  import { Tween } from 'svelte/motion'
  import { cubicOut } from 'svelte/easing'
  import { formatAmount } from '../format'

  let { value }: { value: number } = $props()

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const shown = new Tween(0, { duration: reduced ? 0 : 450, easing: cubicOut })

  $effect(() => {
    void shown.set(value)
  })

  // Rounded to the gauge's 0.1 mm so the digits do not flicker.
  let text = $derived(formatAmount(Math.round(shown.current * 10) / 10))
</script>

<!-- Screen readers get the final value, not the intermediate ones. -->
<span aria-hidden="true">{text}</span><span class="visually-hidden">{formatAmount(value)}</span>
