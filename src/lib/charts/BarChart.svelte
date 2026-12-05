<!--
  Bar chart in plain HTML/CSS: crisp at every text size, no chart library.
  Each group holds one bar per series (one for the month view, two for the
  year view: this year and last year). Screen readers get a table of values.
-->
<script lang="ts">
  import { formatAmount } from '../format'
  import { barPercent, niceMax } from './scale'

  export type ChartSeries = { name: string; color: string }
  export type ChartGroup = {
    /** Axis label (`J`, `15`…); empty to leave a tick unlabelled. */
    label: string
    /** Full name for screen readers (`janvier`, `15 novembre`). */
    longLabel: string
    /** One value per series; `null` = unknown (no reading); `undefined` = not yet (future). */
    values: (number | null | undefined)[]
  }

  type Props = {
    /** Accessible summary of the chart. */
    title: string
    series: ChartSeries[]
    groups: ChartGroup[]
    /** Chart height, CSS length. */
    height?: string
  }

  let { title, series, groups, height = '11rem' }: Props = $props()

  let top = $derived(niceMax(Math.max(0, ...groups.flatMap((g) => g.values.map((v) => v ?? 0)))))
  let format = (v: number | null | undefined) =>
    v === undefined ? '—' : v === null ? 'pas de relevé' : `${formatAmount(v)} mm`
</script>

<figure class="chart">
  <div class="plot" style:height aria-hidden="true">
    <span class="axis-top">{formatAmount(top)} mm</span>
    <div class="bars">
      {#each groups as group, i (i)}
        <div class="group">
          {#each group.values as value, s (s)}
            {#if value === undefined}
              <span class="bar future"></span>
            {:else if value === null}
              <span class="bar unknown"></span>
            {:else}
              <span
                class="bar"
                style:height="{barPercent(value, top)}%"
                style:background={series[s].color}
              ></span>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
  </div>
  <div class="labels" aria-hidden="true">
    {#each groups as group, i (i)}<span>{group.label}</span>{/each}
  </div>
  {#if series.length > 1}
    <ul class="legend" aria-hidden="true">
      {#each series as s (s.name)}
        <li><span class="swatch" style:background={s.color}></span>{s.name}</li>
      {/each}
    </ul>
  {/if}

  <table class="visually-hidden">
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
          {#each group.values as value, s (s)}<td>{format(value)}</td>{/each}
        </tr>
      {/each}
    </tbody>
  </table>
</figure>

<style>
  .chart {
    margin: 0;
  }

  .plot {
    position: relative;
    border-bottom: 2px solid var(--color-border-strong);
    padding-top: 1.4rem;
  }

  .axis-top {
    position: absolute;
    top: 0;
    left: 0;
    font-size: var(--text-small);
    color: var(--color-text-muted);
  }

  .axis-top::after {
    content: '';
    position: absolute;
    left: 0;
    right: -100vw;
    top: 1.3rem;
    border-top: 1px dashed var(--color-border);
  }

  .bars {
    position: relative;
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
    min-height: 3px;
    border-radius: 3px 3px 0 0;
  }

  .bar.future {
    visibility: hidden;
  }

  .bar.unknown {
    height: 3px;
    min-height: 0;
    background: repeating-linear-gradient(90deg, var(--color-border) 0 2px, transparent 2px 4px);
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
    overflow: visible;
    white-space: nowrap;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-small);
    color: var(--color-text-muted);
  }

  .legend li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .swatch {
    width: 0.8rem;
    height: 0.8rem;
    border-radius: 3px;
  }
</style>
