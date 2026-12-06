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
    monthlyTotals,
    summarizeYear,
    totalBetween,
  } from '../../lib/domain'
  import { formatAmount } from '../../lib/format'
  import {
    ESTIMATE_LABEL,
    estimateRange,
    estimateStatus,
    isComplete,
    unavailableText,
    yearEstimateText,
  } from '../../lib/history-estimate'
  import EstimateToggle from './EstimateToggle.svelte'
  import { comparisonText } from '../../lib/history-text'
  import type { ChartSeries } from '../../lib/charts/BarChart.svelte'
  import type { LegendItem } from '../../lib/charts/ChartLegend.svelte'
  import { placeRain } from '../../lib/weather/rain.svelte'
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

  // Open-Meteo at home: a mark per month (no third bar), none before 2022.
  let home = $derived(app.settings.location)
  let range = $derived(estimateRange(dayKey(year, 1, 1), dayKey(year, 12, 31), today))
  let request = $derived(home && range ? placeRain(home, range.from, range.to) : null)
  let estimateTotal = $derived(
    request && range ? totalBetween(request.rain, range.from, range.to) : null,
  )
  let estimate = $derived(
    request && range && estimateTotal
      ? estimateStatus(request, isComplete(estimateTotal, range))
      : null,
  )
  let hasEstimate = $derived(estimate === 'loading' || estimate === 'ready')
  // The user can hide the grey marks; the yearly line stays.
  let marks = $derived(
    request && range && estimate === 'ready' && app.settings.showEstimates !== false
      ? monthlyTotals(request.rain, year, range.to)
      : null,
  )

  let groups = $derived(
    summary.months.map((m, i) => ({
      label: INITIALS[i],
      longLabel: monthName(m.month),
      values: [
        m.month > currentMonth ? ('future' as const) : valueOf(m.totalMm),
        valueOf(previousSummary.months[i].totalMm),
        ...(marks ? [marks[i]] : []),
      ],
    })),
  )
  let series = $derived<ChartSeries[]>([
    { name: String(year), color: 'var(--gradient-bar)' },
    { name: String(year - 1), color: 'var(--color-comparison)' },
    ...(marks
      ? [
          {
            // Same words as the legend (the hidden table read by VoiceOver).
            name: `${year}, ${ESTIMATE_LABEL}`,
            color: 'var(--color-estimate)',
            kind: 'mark' as const,
            id: 'estimate',
          },
        ]
      : []),
  ])
  // Each item says its year: the grey marks are the estimate of the blue bars' year.
  let legend = $derived<LegendItem[]>([
    { label: `${year}, vos relevés`, kind: 'bar', color: 'var(--gradient-bar)' },
    { label: `${year - 1}, vos relevés`, kind: 'bar', color: 'var(--color-comparison)' },
    ...(marks
      ? [
          {
            label: `${year}, Open-Meteo (estimation)`,
            kind: 'mark' as const,
            color: 'var(--color-estimate)',
          },
        ]
      : []),
  ])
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

{#if home && !range && isCurrent}
  <!-- 1 January: no finished day yet. -->
  <p class="estimate" data-testid="year-estimate">{ESTIMATE_LABEL} : pas encore d’estimation</p>
{:else if estimate}
  <p class="estimate" data-testid="year-estimate">
    {#if estimate === 'loading'}
      {ESTIMATE_LABEL} : chargement…
    {:else if estimate === 'unavailable'}
      {unavailableText(request?.error)}
    {:else if estimateTotal?.totalMm != null}
      {yearEstimateText(estimateTotal.totalMm, isCurrent)}
    {:else}
      {ESTIMATE_LABEL} : pas d’estimation
    {/if}
  </p>
{/if}

<Card padding="compact">
  <BarChart title={`Pluie par mois, ${year} comparé à ${year - 1}`} {series} {groups} />
  <ChartLegend items={legend} />
  {#if marks}
    <p class="note">
      Le trait gris sur chaque mois : la pluie qu’Open-Meteo estime chez vous en {year}, à comparer
      à la barre bleue.
    </p>
  {/if}
  {#if hasEstimate}<EstimateToggle />{/if}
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
  .note {
    margin-top: 8px;
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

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

  .estimate {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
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
