<!-- The comparison with last year, as a pill: orange when drier, blue when wetter. -->
<script lang="ts">
  import type { ComparisonText } from '../../lib/history-text'

  let { comparison }: { comparison: ComparisonText } = $props()
</script>

<p class="chip {comparison.tone}" data-testid="comparison">
  {#if comparison.tone === 'more' || comparison.tone === 'less'}
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      {#if comparison.tone === 'less'}
        <path d="M12 5v14M5 12l7 7 7-7" />
      {:else}
        <path d="M12 19V5M5 12l7-7 7 7" />
      {/if}
    </svg>
  {/if}
  <span>{comparison.text}</span>
</p>

<style>
  .chip {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0 0;
    padding: 6px 12px;
    border-radius: 999px;
    font-size: var(--text-secondary);
    font-weight: 700;
    line-height: 1.25;
  }

  svg {
    flex: none;
  }

  /* Text on tint: >= 7:1 in both tones. */
  .less {
    background: #fdebdd;
    color: #7a3506;
  }

  .more {
    background: var(--color-primary-tint);
    color: var(--color-primary-dark);
  }

  .same,
  .unknown {
    background: var(--color-track);
    color: var(--color-text);
  }
</style>
