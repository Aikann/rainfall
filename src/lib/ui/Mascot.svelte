<!--
  The mascot next to the greeting: Perle, the rain drop, or Rainette, the
  frog (chosen in the settings). It moves once per visit to the home screen
  (the drop falls and bounces, the frog jumps) and again when tapped; with
  "reduce motion" it simply sits there. Decorative: hidden from screen
  readers and out of the keyboard order (the tap is a bonus).
  `onclick` is told of each tap (the home screen shows another anecdote).
-->
<script lang="ts">
  import type { MascotKind } from '../domain'
  import MascotDrawing from './MascotDrawing.svelte'

  let { kind = 'drop', onclick }: { kind?: MascotKind; onclick?: () => void } = $props()
  /** Each tap re-creates the drawing, which restarts its animation. */
  let plays = $state(0)
</script>

<button
  type="button"
  class="replay"
  tabindex="-1"
  aria-hidden="true"
  data-testid="mascot"
  data-kind={kind}
  onclick={() => {
    plays++
    onclick?.()
  }}
>
  <span class="mascot">
    {#key plays}
      <MascotDrawing {kind} motion={plays > 0 ? 'replay' : 'enter'} />
    {/key}
  </span>
</button>

<style>
  .replay {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }

  .mascot {
    flex: none;
    /* Capped so a long first name keeps its line on a small screen. */
    width: clamp(44px, 3.4rem, 60px);
  }

  @media (max-width: 359px) {
    .mascot {
      width: 44px;
    }
  }
</style>
