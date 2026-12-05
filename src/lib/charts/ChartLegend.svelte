<!-- Legend under a chart; decorative for screen readers (the table says it all). -->
<script lang="ts">
  /** `bar`: a square of `color`; `mark`: a horizontal line of `color` (a `mark` series). */
  export type LegendItem = {
    label: string
    kind: 'bar' | 'mark' | 'unknown' | 'multi-day'
    color?: string
  }

  let { items }: { items: LegendItem[] } = $props()
</script>

<ul class="legend" aria-hidden="true">
  {#each items as item (item.label)}
    <li>
      <span class="swatch {item.kind}" style:background={item.color}></span>{item.label}
    </li>
  {/each}
</ul>

<style>
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  li {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .swatch {
    flex: none;
    width: 1.1rem;
    height: 1.1rem;
    border-radius: 4px;
  }

  .swatch.unknown {
    height: 8px;
    border-radius: 0;
    background: repeating-linear-gradient(
      90deg,
      var(--color-border-strong) 0 3px,
      transparent 3px 5px
    );
  }

  .swatch.mark {
    height: 5px;
    border-radius: 3px;
  }

  .swatch.multi-day {
    height: 8px;
    border-radius: 0;
    background: var(--color-multi-day);
  }
</style>
