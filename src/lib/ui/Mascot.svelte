<!--
  The rain-drop mascot next to the greeting. It drops in, bounces with a
  small splash and settles, once per visit to the home screen, and again
  when tapped; with "reduce motion" it simply sits there. Decorative: hidden
  from screen readers and out of the keyboard order (the tap is a bonus).
  `onclick` is told of each tap (the home screen shows another anecdote).
-->
<script lang="ts">
  let { onclick }: { onclick?: () => void } = $props()
  const id = $props.id()
  /** Each tap re-creates the drawing, which restarts its animation. */
  let plays = $state(0)
</script>

<button
  type="button"
  class="replay"
  tabindex="-1"
  aria-hidden="true"
  data-testid="mascot"
  onclick={() => {
    plays++
    onclick?.()
  }}
>
  {#key plays}
    <svg
      class="mascot"
      class:replay-now={plays > 0}
      viewBox="0 0 150 160"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="{id}-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#5b97e6" />
          <stop offset="1" stop-color="#0b4fa8" />
        </linearGradient>
      </defs>
      <g class="splash">
        <path
          d="M28 146 L18 138 M122 146 L132 138 M75 150 L75 156"
          stroke="#6f95c9"
          stroke-width="5"
          stroke-linecap="round"
        />
      </g>
      <g class="body">
        <path
          d="M75 8 C75 8 119 62 119 98 A44 44 0 0 1 31 98 C31 62 75 8 75 8 Z"
          fill="url(#{id}-body)"
        />
        <path
          d="M56 56 Q48 70 47 84"
          fill="none"
          stroke="#ffffff"
          stroke-width="6"
          stroke-linecap="round"
          opacity="0.55"
        />
        <path
          d="M54 98 Q60 91 66 98 M84 98 Q90 91 96 98"
          fill="none"
          stroke="#ffffff"
          stroke-width="5"
          stroke-linecap="round"
        />
        <path
          d="M66 112 Q75 121 84 112"
          fill="none"
          stroke="#ffffff"
          stroke-width="5"
          stroke-linecap="round"
        />
      </g>
    </svg>
  {/key}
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
    height: auto;
    overflow: visible;
  }

  @media (max-width: 359px) {
    .mascot {
      width: 44px;
    }
  }

  .body {
    transform-box: fill-box;
    transform-origin: 50% 100%;
    animation: drop-in 1.1s var(--ease-out) 0.15s both;
  }

  .splash {
    transform-box: fill-box;
    transform-origin: center;
    opacity: 0;
    animation: splash 1.1s ease-out 0.15s both;
  }

  /* A tap replays at once: no pause with the drop missing. */
  /*
   * A tap replays a hop, not the drop-in: the drop-in starts hidden (it
   * falls from above), which made the drop vanish for a frame on each tap.
   */
  .replay-now .body {
    animation: hop 0.9s var(--ease-out) both;
  }

  .replay-now .splash {
    animation: splash 0.9s ease-out both;
  }

  @keyframes hop {
    0% {
      transform: translateY(0) scale(1, 1);
    }
    18% {
      transform: translateY(0) scale(1.08, 0.92);
    }
    42% {
      transform: translateY(-12px) scale(0.97, 1.03);
    }
    66% {
      transform: translateY(0) scale(1.04, 0.96);
    }
    100% {
      transform: translateY(0) scale(1, 1);
    }
  }

  @keyframes drop-in {
    0% {
      transform: translateY(-18px);
      opacity: 0;
    }
    25% {
      transform: translateY(0) scale(1, 1);
      opacity: 1;
    }
    40% {
      transform: translateY(0) scale(1.08, 0.92);
    }
    58% {
      transform: translateY(-8px) scale(0.97, 1.03);
    }
    76% {
      transform: translateY(0) scale(1.03, 0.97);
    }
    100% {
      transform: translateY(0) scale(1, 1);
    }
  }

  @keyframes splash {
    0%,
    30% {
      opacity: 0;
      transform: scale(0.6);
    }
    45% {
      opacity: 1;
      transform: scale(1);
    }
    80%,
    100% {
      opacity: 0;
      transform: scale(1.25);
    }
  }
</style>
