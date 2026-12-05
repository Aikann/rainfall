<!--
  Bar chart in plain HTML/CSS: crisp at every text size, no chart library.
  Each group holds one bar per series (one for the month view, two for the
  year view: this year and last year). Screen readers get a table of values.
-->
<script lang="ts" module>
  /**
   * A value: an amount in mm (0 draws no bar), or a day/month without its
   * own amount: `unknown` (no reading, dotted), `multi-day` (inside a
   * multi-day reading, light band), `future` (nothing drawn).
   */
  export type ChartValue = number | 'unknown' | 'multi-day' | 'future'
  export type ChartSeries = { name: string; color: string }
  export type ChartGroup = {
    /** Axis label (`J`, `15`…); empty to leave a tick unlabelled. */
    label: string
    /** Full name for screen readers (`janvier`, `15 novembre`). */
    longLabel: string
    /** One value per series. */
    values: ChartValue[]
  }
</script>

<script lang="ts">
  import { formatAmount } from '../format'
  import { barPercent, niceMax } from './scale'

  type Props = {
    /** Accessible summary of the chart (table caption). */
    title: string
    series: ChartSeries[]
    groups: ChartGroup[]
    /** Chart height, CSS length. */
    height?: string
  }

  let { title, series, groups, height = '11rem' }: Props = $props()

  let top = $derived(
    niceMax(
      Math.max(0, ...groups.flatMap((g) => g.values.map((v) => (typeof v === 'number' ? v : 0)))),
    ),
  )

  const SPOKEN: Record<Exclude<ChartValue, number>, string> = {
    unknown: 'pas de relevé',
    'multi-day': 'dans un relevé sur plusieurs jours',
    future: 'à venir',
  }
  const spoken = (v: ChartValue) => (typeof v === 'number' ? `${formatAmount(v)} mm` : SPOKEN[v])
</script>

<figure class="chart">
  <div class="plot" style:height aria-hidden="true">
    <span class="axis-top">{formatAmount(top)} mm</span>
    <div class="bars">
      {#each groups as group, i (i)}
        <div class="group">
          {#each group.values as value, s (s)}
            {#if typeof value === 'number'}
              {#if value > 0}
                <span
                  class="bar"
                  style:height="{barPercent(value, top)}%"
                  style:background={series[s].color}
                ></span>
              {:else}
                <span class="bar none"></span>
              {/if}
            {:else}
              <span class="bar {value}"></span>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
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
  }

  .plot {
    position: relative;
    padding-top: 1.4rem;
    border-bottom: 2px solid var(--color-border-strong);
  }

  /* Dashed line at the top of the scale. */
  .plot::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 1.4rem;
    border-top: 1px dashed var(--color-border-strong);
  }

  .axis-top {
    position: absolute;
    top: 0;
    left: 0;
    font-size: var(--text-small);
    color: var(--color-text-muted);
  }

  .bars {
    height: 100%;
    display: flex;
    align-items: flex-end;
    gap: 2px;
  }

  .group {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: flex-end;
    gap: 1px;
  }

  .bar {
    flex: 1;
    min-height: 4px;
    border-radius: 3px 3px 0 0;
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
    border-radius: 0;
    background: var(--color-multi-day);
  }

  .labels {
    display: flex;
    gap: 2px;
    padding-top: 4px;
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
