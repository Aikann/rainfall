<script lang="ts">
  import { app } from '../../lib/app-store.svelte'
  import BarChart, { type ChartValue } from '../../lib/charts/BarChart.svelte'
  import ChartLegend, { type LegendItem } from '../../lib/charts/ChartLegend.svelte'
  import { clock } from '../../lib/clock.svelte'
  import {
    compareMonthToDate,
    compareMonthWithPreviousYear,
    dayKeyOf,
    lastDayWithData,
    monthOfDay,
    parseDayKey,
    parseMonthKey,
    summarizeMonth,
    compareWithEstimate,
    daysInMonth,
    totalBetween,
    type DayEntry,
    type MonthKey,
  } from '../../lib/domain'
  import { formatAmount } from '../../lib/format'
  import {
    dailyEstimates,
    ESTIMATE_LABEL,
    estimateRange,
    estimateStatus,
    gaugeVsEstimateText,
    isComplete,
    unavailableText,
  } from '../../lib/history-estimate'
  import { comparisonText } from '../../lib/history-text'
  import { placeRain } from '../../lib/weather/rain.svelte'
  import ComparisonChip from './ComparisonChip.svelte'
  import EstimateCard from './EstimateCard.svelte'
  import EstimateToggle from './EstimateToggle.svelte'
  import CountUp from '../../lib/ui/CountUp.svelte'
  import Card from '../../lib/ui/Card.svelte'
  import StatTile from './StatTile.svelte'

  let { month }: { month: MonthKey } = $props()

  let threshold = $derived(app.settings.rainyDayThresholdMm)
  let today = $derived(dayKeyOf(clock.now))
  let isCurrent = $derived(monthOfDay(today) === month)
  let summary = $derived(summarizeMonth(app.readings, month, threshold))

  // The month in progress is compared with the same days of last year.
  let comparison = $derived.by(() => {
    if (!isCurrent) return compareMonthWithPreviousYear(app.readings, month, threshold)
    const last = lastDayWithData(app.readings, today, threshold)
    return monthOfDay(last) === month ? compareMonthToDate(app.readings, last, threshold) : null
  })

  const { year, month: m } = $derived(parseMonthKey(month))
  let monthName = $derived(
    new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(year, m - 1, 1)),
  )
  let sentence = $derived(
    comparison &&
      comparisonText(comparison, `${monthName} ${year - 1}${isCurrent ? ' à la même date' : ''}`),
  )

  const dayLabel = (day: string) => {
    const { year: y, month: mo, day: d } = parseDayKey(day)
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(
      new Date(y, mo - 1, d),
    )
  }

  function valueOf(d: DayEntry): ChartValue {
    if (d.amountMm !== null) return d.amountMm
    if (d.inMultiDay) return 'multi-day'
    // Today is usually read tomorrow morning: not "missing" yet.
    return d.day >= today ? 'future' : 'unknown'
  }

  let values = $derived(summary.days.map(valueOf))

  // Open-Meteo at home: what probably fell each day, read or not (e.g. during an absence).
  let home = $derived(app.settings.location)
  let range = $derived(
    estimateRange(`${month}-01`, `${month}-${String(daysInMonth(month)).padStart(2, '0')}`, today),
  )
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
  // The user can hide the grey bars; the card below the total stays.
  let showEstimate = $derived(hasEstimate && app.settings.showEstimates !== false)
  let estimates = $derived(
    request && range && estimate === 'ready'
      ? dailyEstimates(
          summary.days.map((d) => d.day),
          request.rain,
          range,
        )
      : null,
  )
  let gaugeVsEstimate = $derived.by(() => {
    if (!request || !range || estimate !== 'ready') return null
    const to = range.to
    const comparison = compareWithEstimate(
      summary.days.filter((d) => d.day <= to),
      request.rain,
    )
    return comparison && gaugeVsEstimateText(comparison)
  })

  let groups = $derived(
    summary.days.map((d, i) => {
      const n = parseDayKey(d.day).day
      return {
        label: n === 1 || n % 10 === 0 ? String(n) : '',
        longLabel: dayLabel(d.day),
        values: showEstimate ? [values[i], estimates?.[i] ?? null] : [values[i]],
      }
    }),
  )
  let series = $derived([
    { name: showEstimate ? 'Votre relevé' : 'Pluie', color: 'var(--gradient-bar)' },
    ...(showEstimate
      ? [{ name: ESTIMATE_LABEL, color: 'var(--color-estimate)', id: 'estimate' }]
      : []),
  ])
  let missingDays = $derived(values.filter((v) => v === 'unknown').length)
  let multiDays = $derived(values.filter((v) => v === 'multi-day').length)

  let legend = $derived<LegendItem[]>([
    {
      label: showEstimate ? 'Votre relevé' : 'Pluie du jour',
      kind: 'bar',
      color: 'var(--gradient-bar)',
    },
    ...(showEstimate
      ? [{ label: ESTIMATE_LABEL, kind: 'bar' as const, color: 'var(--color-estimate)' }]
      : []),
    ...(multiDays > 0 ? [{ label: 'Relevé sur plusieurs jours', kind: 'multi-day' as const }] : []),
    ...(missingDays > 0 ? [{ label: 'Pas de relevé', kind: 'unknown' as const }] : []),
  ])

  const shortDate = (iso: string) =>
    new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date(iso))
</script>

<section class="total" aria-label="Total du mois">
  {#if summary.totalMm === null}
    <p class="none">
      {isCurrent ? 'Pas encore de relevé ce mois-ci' : 'Pas de relevé ce mois-ci'}
    </p>
  {:else}
    <p class="figure" data-testid="month-total">
      <CountUp value={summary.totalMm} /><span class="unit">mm</span>
    </p>
    {#if sentence}<ComparisonChip comparison={sentence} />{/if}
  {/if}
</section>

{#if !home}
  <EstimateCard status="none" />
{:else if !range && isCurrent}
  <!-- The 1st of the month: no finished day yet. -->
  <EstimateCard status="ready" empty="Pas encore d’estimation ce mois-ci" />
{:else if estimate}
  <EstimateCard
    status={estimate}
    totalMm={estimateTotal?.totalMm ?? null}
    toDate={isCurrent}
    comparison={gaugeVsEstimate}
    unavailable={unavailableText(request?.error)}
  />
{/if}

<Card padding="compact">
  <BarChart
    title={`Pluie par jour, ${monthName} ${year}${showEstimate ? ', avec l’estimation Open-Meteo' : ''}`}
    {series}
    {groups}
  />
  <ChartLegend items={legend} />
  {#if missingDays > 0}
    <p class="note">
      {missingDays === 1 ? '1 jour sans relevé' : `${missingDays} jours sans relevé`}{estimates &&
      showEstimate
        ? ' : la barre grise montre l’estimation Open-Meteo.'
        : ''}
    </p>
  {/if}
  {#if hasEstimate}<EstimateToggle />{/if}
</Card>

{#if summary.multiDayReadings.length > 0}
  <Card padding="compact">
    <h2>Relevés sur plusieurs jours</h2>
    <p class="note">Comptés dans le total, mais pas jour par jour.</p>
    <ul class="multi">
      {#each summary.multiDayReadings as r (r.readingId)}
        <li>
          <span>Du {shortDate(r.start)} au {shortDate(r.end)}</span>
          <strong>{formatAmount(r.amountMm)} mm</strong>
        </li>
      {/each}
    </ul>
  </Card>
{/if}

<div class="tiles">
  <StatTile label="Jours de pluie" value={String(summary.rainyDays)} />
  <StatTile
    label="Plus forte journée"
    value={summary.wettestDay ? `${formatAmount(summary.wettestDay.amountMm)} mm` : '—'}
    detail={summary.wettestDay ? `le ${dayLabel(summary.wettestDay.day)}` : undefined}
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

  .note {
    margin-top: 8px;
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  .multi {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .multi li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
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
