<!--
  The mascot's speech bubble: a short sentence with its key figure in bold,
  under the greeting, its tail pointing up to the mascot. Plain text (not a
  live region): VoiceOver reads it in order after the greeting, without
  interrupting. It fades in gently when it appears (not with "reduce motion").
-->
<script lang="ts">
  import type { Anecdote } from '../anecdotes'

  let { anecdote }: { anecdote: Anecdote } = $props()
</script>

<div class="bubble" data-testid="anecdote">
  <span class="tail" aria-hidden="true"></span>
  {#key anecdote.id}
    <!-- One line: any space around a segment would show before the punctuation. -->
    <!-- prettier-ignore -->
    <p class="text">{#each anecdote.segments as segment, i (i)}{#if segment.strong}<strong>{segment.text}</strong>{:else}{segment.text}{/if}{/each}</p>
  {/key}
</div>

<style>
  .bubble {
    position: relative;
    padding: 14px 18px;
    border-radius: 20px;
    background: var(--color-surface);
    box-shadow: var(--shadow-card);
    animation: bubble-in 400ms var(--ease-out) both;
  }

  /* Points up to the middle of the mascot (44–60 px wide). */
  .tail {
    position: absolute;
    top: -9px;
    left: clamp(13px, calc(1.7rem - 9px), 21px);
    width: 18px;
    height: 18px;
    border-radius: 3px;
    background: var(--color-surface);
    transform: rotate(45deg);
    box-shadow: -2px -2px 3px rgba(15, 27, 45, 0.04);
  }

  .text {
    position: relative;
    margin: 0;
    font-size: var(--text-base);
    line-height: 1.35;
    color: var(--color-text);
    overflow-wrap: anywhere;
    animation: text-in 300ms var(--ease-out) both;
  }

  strong {
    font-weight: 700;
  }

  @keyframes bubble-in {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes text-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
</style>
