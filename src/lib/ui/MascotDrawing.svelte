<!--
  The drawing of a mascot: Perle, the rain drop, or Rainette, the frog.
  `motion`: none (a still picture, in the settings), `enter` when the home
  screen opens, `replay` after a tap. Decorative: hidden from screen readers.
-->
<script lang="ts">
  import type { MascotKind } from '../domain'

  type Props = {
    kind: MascotKind
    motion?: 'enter' | 'replay'
  }

  let { kind, motion }: Props = $props()
  const id = $props.id()
</script>

<svg class={motion} viewBox="0 0 150 160" aria-hidden="true" focusable="false">
  {#if kind === 'frog'}
    <defs>
      <!-- In drawing units, so that the parts of a same colour blend together. -->
      <linearGradient id="{id}-body" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="142">
        <stop offset="0" stop-color="#6cc98a" />
        <stop offset="1" stop-color="#1b7443" />
      </linearGradient>
      <linearGradient id="{id}-legs" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="0" y2="142">
        <stop offset="0" stop-color="#4fae72" />
        <stop offset="1" stop-color="#135c34" />
      </linearGradient>
    </defs>
    <g class="splash frog">
      <path
        d="M20 146 L10 138 M130 146 L140 138 M75 151 L75 157"
        stroke="#7fbf97"
        stroke-width="5"
        stroke-linecap="round"
      />
    </g>
    <g class="body frog">
      <g class="legs-folded">
        <path
          d="M36 137 L22 137 M114 137 L128 137"
          stroke="#135c34"
          stroke-width="10"
          stroke-linecap="round"
        />
        <ellipse cx="40" cy="116" rx="20" ry="24" fill="url(#{id}-legs)" />
        <ellipse cx="110" cy="116" rx="20" ry="24" fill="url(#{id}-legs)" />
      </g>
      <path
        class="legs-stretched"
        d="M52 118 L34 134 L40 156 M98 118 L116 134 L110 156"
        fill="none"
        stroke="url(#{id}-legs)"
        stroke-width="13"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <g fill="url(#{id}-body)">
        <circle cx="50" cy="38" r="17" />
        <circle cx="100" cy="38" r="17" />
        <path
          d="M75 32 C102 32 118 46 118 64 C118 78 110 86 105 94 C110 124 98 141 75 141 C52 141 40 124 45 94 C40 86 32 78 32 64 C32 46 48 32 75 32 Z"
        />
      </g>
      <ellipse cx="75" cy="116" rx="19" ry="20" fill="#ffffff" opacity="0.28" />
      <path
        d="M41 60 Q39 66 42 73"
        fill="none"
        stroke="#ffffff"
        stroke-width="5"
        stroke-linecap="round"
        opacity="0.55"
      />
      <path
        d="M42 41 Q50 32 58 41 M92 41 Q100 32 108 41 M58 68 Q75 82 92 68"
        fill="none"
        stroke="#ffffff"
        stroke-width="5"
        stroke-linecap="round"
      />
    </g>
  {:else}
    <defs>
      <linearGradient id="{id}-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5b97e6" />
        <stop offset="1" stop-color="#0b4fa8" />
      </linearGradient>
    </defs>
    <g class="splash drop">
      <path
        d="M28 146 L18 138 M122 146 L132 138 M75 150 L75 156"
        stroke="#6f95c9"
        stroke-width="5"
        stroke-linecap="round"
      />
    </g>
    <g class="body drop">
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
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .splash {
    transform-box: fill-box;
    transform-origin: center;
    opacity: 0;
  }

  .body.drop {
    transform-box: fill-box;
    transform-origin: 50% 100%;
  }

  .enter .body.drop {
    animation: drop-in 1.1s var(--ease-out) 0.15s both;
  }

  .enter .splash.drop {
    animation: splash 1.1s ease-out 0.15s both;
  }

  /*
   * A tap replays a hop, not the drop-in: the drop-in starts hidden (it
   * falls from above), which made the drop vanish for a frame on each tap.
   */
  .replay .body.drop {
    animation: hop 0.9s var(--ease-out) both;
  }

  .replay .splash.drop {
    animation: splash 0.9s ease-out both;
  }

  /* The frog crouches, jumps with its legs stretched, and lands in a splash. */
  .body.frog {
    /* The ground: the stretched legs, below it, must not move the origin. */
    transform-box: view-box;
    transform-origin: 75px 142px;
  }

  .legs-stretched {
    opacity: 0;
  }

  .enter .body.frog,
  .replay .body.frog {
    animation: frog-jump 1s var(--ease-out) both;
  }

  .enter .legs-folded,
  .replay .legs-folded {
    animation: fold-legs 1s step-end both;
  }

  .enter .legs-stretched,
  .replay .legs-stretched {
    animation: stretch-legs 1s step-end both;
  }

  .enter .splash.frog,
  .replay .splash.frog {
    animation: frog-splash 1s ease-out both;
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

  @keyframes frog-jump {
    0% {
      transform: none;
    }
    18% {
      transform: scale(1.1, 0.86);
    }
    44% {
      transform: translateY(-30px) scale(0.95, 1.06);
      /* Falls faster and faster; the legs fold at 56%, when the feet touch the ground. */
      animation-timing-function: ease-in;
    }
    68% {
      transform: scale(1.07, 0.92);
    }
    84% {
      transform: scale(0.99, 1.02);
    }
    100% {
      transform: none;
    }
  }

  @keyframes stretch-legs {
    0% {
      opacity: 0;
    }
    24% {
      opacity: 1;
    }
    56%,
    100% {
      opacity: 0;
    }
  }

  @keyframes fold-legs {
    0% {
      opacity: 1;
    }
    24% {
      opacity: 0;
    }
    56%,
    100% {
      opacity: 1;
    }
  }

  @keyframes frog-splash {
    0%,
    58% {
      opacity: 0;
      transform: scale(0.6);
    }
    70% {
      opacity: 1;
      transform: scale(1);
    }
    92%,
    100% {
      opacity: 0;
      transform: scale(1.25);
    }
  }
</style>
