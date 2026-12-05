<!--
  Bar chart in plain HTML/CSS: crisp at every text size, no chart library.
  Each group holds one bar per `bar` series, side by side (the reading, the
  Open-Meteo estimate, last year…), and a horizontal line across the group
  per `mark` series (the estimate of the year view). Screen readers get a
  table of values.
-->
<script lang="ts" module>
  export type { ChartGroup, ChartSeries, ChartValue } from './types'
</script>

<script lang="ts">
  import { formatAmount } from '../format'
  import { barPercent, chartMax, niceScale } from './scale'
  import type { ChartGroup, ChartSeries, ChartValue } from './types'

  type Props = {
    /** Accessible summary of the chart (table caption). */
    title: string
    series: ChartSeries[]
    groups: ChartGroup[]
    /** Chart height, CSS length. */
    height?: string
  }

  let { title, series, groups, height = '11rem' }: Props = $props()

  let scale = $derived(niceScale(chartMax(groups)))
  let top = $derived(scale.top)

  const SPOKEN: Record<Exclude<ChartValue, number | null>, string> = {
    unknown: 'pas de relevé',
    'multi-day': 'dans un relevé sur plusieurs jours',
    future: 'à venir',
  }
  const spoken = (v: ChartValue) =>
    typeof v === 'number' ? `${formatAmount(v)} mm` : v === null ? 'non disponible' : SPOKEN[v]
</script>

<figure class="chart">
  <div class="plot" style:height aria-hidden="true">
    <span class="unit">mm</span>
    {#each scale.ticks as tick (tick)}
      <div class="guide" style:bottom="{barPercent(tick, top)}%">
        <span class="tick">{formatAmount(tick)}</span>
      </div>
    {/each}
    <!-- Re-keyed per chart so the bars grow again when the period changes. -->
    {#key title}
      <div class="bars">
        {#each groups as group, i (i)}
          <div class="group" style:--i={i}>
            {#each group.values as value, s (s)}
              {#if series[s]?.kind === 'mark'}
                {#if typeof value === 'number'}
                  <span
                    class="mark"
                    data-series={series[s].id}
                    style:bottom="{barPercent(value, top)}%"
                    style:background={series[s].color}
                  ></span>
                {/if}
              {:else if typeof value === 'number' && value > 0}
                <span
                  class="bar"
                  data-series={series[s]?.id}
                  style:height="{barPercent(value, top)}%"
                  style:background={series[s]?.color}
                ></span>
              {:else if typeof value === 'number' || value === null}
                <!-- An empty slot, so paired bars keep their place. -->
                <span class="bar none"></span>
              {:else}
                <span class="bar {value}"></span>
              {/if}
            {/each}
          </div>
        {/each}
      </div>
    {/key}
  </div>
  <div class="labels" aria-hidden="true">
    {#each groups as group, i (i)}<span>{group.label}</span>{/each}
  </div>

  <!-- Hidden in a div: on a <table>, the 1px size and overflow of .visually-hidden do not apply. -->
  <div class="visually-hidden">
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">Période</th>
          {#each series as s (s.name)}<th scope="col">{s.name}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each groups as group, i (i)}
          <tr>
            <th scope="row">{group.longLabel}</th>
            {#each group.values as value, s (s)}<td>{spoken(value)}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</figure>

<style>
  .chart {
    margin: 0;
    /* Room on the left for the guide values. */
    --gutter: 2.1rem;
  }

  .plot {
    position: relative;
    margin-top: 1.4rem;
    margin-left: var(--gutter);
    border-bottom: 2px solid var(--color-border-strong);
  }

  .unit {
    position: absolute;
    bottom: 100%;
    right: 100%;
    padding: 0 6px 4px 0;
    font-size: var(--text-small);
    color: var(--color-text-muted);
  }

  .guide {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px dashed var(--color-border);
  }

  .tick {
    position: absolute;
    right: 100%;
    top: 0;
    transform: translateY(-50%);
    padding-right: 6px;
    font-size: var(--text-small);
    line-height: 1;
    color: var(--color-text-muted);
    white-space: nowrap;
  }

  .bars {
    position: relative;
    height: 100%;
    display: flex;
    align-items: flex-end;
    gap: 2px;
  }

  .group {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: flex-end;
    gap: 1px;
  }

  /* A line across the group, centred on its value, outlined to stand out on the bars. */
  .mark {
    position: absolute;
    left: -1px;
    right: -1px;
    height: 5px;
    margin-bottom: -2.5px;
    border-radius: 3px;
    box-shadow: 0 0 0 1.5px var(--color-surface);
    transform-origin: center;
    animation: widen var(--duration-enter) var(--ease-out) both;
    animation-delay: calc(var(--duration-enter) + var(--i, 0) * 6ms);
  }

  @keyframes widen {
    from {
      transform: scaleX(0);
    }
  }

  .bar {
    flex: 1;
    min-height: 4px;
    border-radius: 4px 4px 1px 1px;
    transform-origin: bottom;
    animation: grow var(--duration-enter) var(--ease-out) both;
    animation-delay: calc(var(--i, 0) * 6ms);
  }

  @keyframes grow {
    from {
      transform: scaleY(0);
    }
  }

  .bar.none,
  .bar.future {
    visibility: hidden;
  }

  .bar.unknown {
    height: 8px;
    border-radius: 0;
    background: repeating-linear-gradient(
      90deg,
      var(--color-border-strong) 0 3px,
      transparent 3px 5px
    );
  }

  .bar.multi-day {
    height: 8px;
    border-radius: 2px;
    background: var(--color-multi-day);
  }

  @media (hover: hover) {
    .bar:hover {
      filter: brightness(1.15);
    }
  }

  .labels {
    display: flex;
    gap: 2px;
    padding-top: 4px;
    margin-left: var(--gutter);
  }

  .labels span {
    flex: 1;
    min-width: 0;
    text-align: center;
    font-size: var(--text-small);
    color: var(--color-text-muted);
    white-space: nowrap;
  }
</style>
