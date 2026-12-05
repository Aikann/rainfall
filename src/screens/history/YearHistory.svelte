<script lang="ts">
  import { app } from '../../lib/app-store.svelte'
  import BarChart from '../../lib/charts/BarChart.svelte'
  import { clock } from '../../lib/clock.svelte'
  import {
    compareYearToDate,
    dayKey,
    dayKeyOf,
    monthKey,
    parseMonthKey,
    summarizeYear,
  } from '../../lib/domain'
  import { formatAmount } from '../../lib/format'
  import { comparisonSentence } from '../../lib/history-text'
  import Card from '../../lib/ui/Card.svelte'
  import StatTile from './StatTile.svelte'

  let { year }: { year: number } = $props()

  const INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

  let threshold = $derived(app.settings.rainyDayThresholdMm)
  let summary = $derived(summarizeYear(app.readings, year, threshold))
  let previousSummary = $derived(summarizeYear(app.readings, year - 1, threshold))
  let isCurrent = $derived(clock.now.getFullYear() === year)
  let currentMonth = $derived(monthKey(clock.now.getFullYear(), clock.now.getMonth() + 1))
  // The current year is compared up to today; a past year as a whole.
  let comparison = $derived(
    compareYearToDate(
      app.readings,
      isCurrent ? dayKeyOf(clock.now) : dayKey(year, 12, 31),
      threshold,
    ),
  )
  let sentence = $derived(
    comparisonSentence(comparison, isCurrent ? `${year - 1} à la même date` : String(year - 1)),
  )

  const monthName = (key: string) => {
    const { year: y, month } = parseMonthKey(key)
    return new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(y, month - 1, 1))
  }

  let groups = $derived(
    summary.months.map((m, i) => ({
      label: INITIALS[i],
      longLabel: monthName(m.month),
      values: [m.month > currentMonth ? undefined : m.totalMm, previousSummary.months[i].totalMm],
    })),
  )
</script>

<section class="total" aria-label="Total de l’année">
  {#if summary.totalMm === null}
    <p class="none">Pas de relevé cette année</p>
  {:else}
    <p class="figure" data-testid="year-total">
      {formatAmount(summary.totalMm)}<span class="unit">mm</span>
    </p>
    {#if sentence}<p class="comparison">{sentence}</p>{/if}
  {/if}
</section>

<Card padding="compact">
  <BarChart
    title={`Pluie par mois, ${year} comparé à ${year - 1}`}
    series={[
      { name: String(year), color: 'var(--color-primary)' },
      { name: String(year - 1), color: 'var(--color-previous)' },
    ]}
    {groups}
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

  .comparison {
    font-size: var(--text-base);
    color: var(--color-text-muted);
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
</style>
