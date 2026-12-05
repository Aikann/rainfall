<script lang="ts">
  import { app } from '../../lib/app-store.svelte'
  import BarChart, { type ChartValue } from '../../lib/charts/BarChart.svelte'
  import ChartLegend from '../../lib/charts/ChartLegend.svelte'
  import { clock } from '../../lib/clock.svelte'
  import {
    compareYearToDate,
    dayKey,
    dayKeyOf,
    lastDayWithData,
    monthOfDay,
    parseMonthKey,
    summarizeYear,
  } from '../../lib/domain'
  import { formatAmount } from '../../lib/format'
  import { comparisonText } from '../../lib/history-text'
  import ComparisonChip from './ComparisonChip.svelte'
  import CountUp from '../../lib/ui/CountUp.svelte'
  import StatTile from './StatTile.svelte'
  import Card from '../../lib/ui/Card.svelte'

  let { year }: { year: number } = $props()

  const INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

  let threshold = $derived(app.settings.rainyDayThresholdMm)
  // A string: recomputed only when the day changes, not at every clock tick.
  let today = $derived(dayKeyOf(clock.now))
  let currentMonth = $derived(monthOfDay(today))
  let isCurrent = $derived(today.startsWith(`${year}-`))
  let summary = $derived(summarizeYear(app.readings, year, threshold))
  let previousSummary = $derived(summarizeYear(app.readings, year - 1, threshold))

  // The current year is compared up to the last day with data; a past year as a whole.
  let comparison = $derived.by(() => {
    if (!isCurrent) return compareYearToDate(app.readings, dayKey(year, 12, 31), threshold)
    const last = lastDayWithData(app.readings, today, threshold)
    return last.startsWith(`${year}-`) ? compareYearToDate(app.readings, last, threshold) : null
  })
  let sentence = $derived(
    comparison &&
      comparisonText(comparison, isCurrent ? `${year - 1} à la même date` : String(year - 1)),
  )

  const monthName = (key: string) => {
    const { year: y, month } = parseMonthKey(key)
    return new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(y, month - 1, 1))
  }

  const valueOf = (total: number | null): ChartValue => total ?? 'unknown'

  let groups = $derived(
    summary.months.map((m, i) => ({
      label: INITIALS[i],
      longLabel: monthName(m.month),
      values: [
        m.month > currentMonth ? ('future' as const) : valueOf(m.totalMm),
        valueOf(previousSummary.months[i].totalMm),
      ],
    })),
  )
</script>

<section class="total" aria-label="Total de l’année">
  {#if summary.totalMm === null}
    <p class="none">
      {isCurrent ? 'Pas encore de relevé cette année' : 'Pas de relevé cette année'}
    </p>
  {:else}
    <p class="figure" data-testid="year-total">
      <CountUp value={summary.totalMm} /><span class="unit">mm</span>
    </p>
    {#if sentence}<ComparisonChip comparison={sentence} />{/if}
  {/if}
</section>

<Card padding="compact">
  <BarChart
    title={`Pluie par mois, ${year} comparé à ${year - 1}`}
    series={[
      { name: String(year), color: 'var(--gradient-bar)' },
      { name: String(year - 1), color: 'var(--color-comparison)' },
    ]}
    {groups}
  />
  <ChartLegend
    items={[
      { label: String(year), kind: 'bar', color: 'var(--gradient-bar)' },
      { label: String(year - 1), kind: 'bar', color: 'var(--color-comparison)' },
    ]}
  />
</Card>

<div class="tiles">
  <StatTile label="Jours de pluie" value={String(summary.rainyDays)} />
  <StatTile
    label="Mois le plus arrosé"
    value={summary.wettestMonth ? monthName(summary.wettestMonth.month) : '—'}
    detail={summary.wettestMonth ? `${formatAmount(summary.wettestMonth.totalMm)} mm` : undefined}
  />
</div>

<style>
  p {
    margin: 0;
  }

  .total {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .figure {
    font-size: var(--text-figure);
    font-weight: 700;
    line-height: 1;
    color: var(--color-primary);
  }

  .unit {
    font-size: 0.45em;
    margin-left: 0.15em;
  }

  .none {
    font-size: var(--text-title-sm);
    font-weight: 700;
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  :global(:root[data-text-size='x-large']) .tiles {
    grid-template-columns: 1fr;
  }
</style>
