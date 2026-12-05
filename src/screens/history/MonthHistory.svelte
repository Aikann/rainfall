<script lang="ts">
  import { app } from '../../lib/app-store.svelte'
  import BarChart from '../../lib/charts/BarChart.svelte'
  import { clock } from '../../lib/clock.svelte'
  import {
    compareMonthWithPreviousYear,
    dayKeyOf,
    parseDayKey,
    parseMonthKey,
    summarizeMonth,
    type MonthKey,
  } from '../../lib/domain'
  import { formatAmount } from '../../lib/format'
  import { comparisonSentence } from '../../lib/history-text'
  import Card from '../../lib/ui/Card.svelte'
  import StatTile from './StatTile.svelte'

  let { month }: { month: MonthKey } = $props()

  let threshold = $derived(app.settings.rainyDayThresholdMm)
  let summary = $derived(summarizeMonth(app.readings, month, threshold))
  let comparison = $derived(compareMonthWithPreviousYear(app.readings, month, threshold))
  let today = $derived(dayKeyOf(clock.now))
  let isCurrent = $derived(today.startsWith(month))

  const monthName = (key: MonthKey) => {
    const { year, month: m } = parseMonthKey(key)
    return new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(year, m - 1, 1))
  }
  const dayLabel = (day: string) => {
    const { year, month: m, day: d } = parseDayKey(day)
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(
      new Date(year, m - 1, d),
    )
  }

  let previousName = $derived(`${monthName(month)} ${parseMonthKey(month).year - 1}`)
  let sentence = $derived(comparisonSentence(comparison, previousName))

  let groups = $derived(
    summary.days.map((d) => {
      const n = parseDayKey(d.day).day
      return {
        label: n === 1 || n % 10 === 0 ? String(n) : '',
        longLabel: dayLabel(d.day),
        values: [d.day > today ? undefined : d.amountMm],
      }
    }),
  )

  /** Days already past (or today) without any known amount. */
  let missingDays = $derived(
    summary.days.filter((d) => d.day <= today && d.status === 'unknown').length,
  )

  const shortDate = (iso: string) =>
    new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date(iso))
</script>

<section class="total" aria-label="Total du mois">
  {#if summary.totalMm === null}
    <p class="none">Pas de relevé ce mois-ci</p>
  {:else}
    <p class="figure" data-testid="month-total">
      {formatAmount(summary.totalMm)}<span class="unit">mm</span>
    </p>
    {#if sentence}<p class="comparison">{sentence}{isCurrent ? ' (mois en cours)' : ''}</p>{/if}
  {/if}
</section>

<Card padding="compact">
  <BarChart
    title="Pluie par jour"
    series={[{ name: 'Pluie', color: 'var(--color-primary)' }]}
    {groups}
  />
  {#if missingDays > 0}
    <p class="note">
      {missingDays === 1 ? '1 jour sans relevé' : `${missingDays} jours sans relevé`} (pointillés)
    </p>
  {/if}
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

  .comparison,
  .none {
    font-size: var(--text-base);
    color: var(--color-text-muted);
  }

  .none {
    font-size: var(--text-title-sm);
    font-weight: 700;
    color: var(--color-text);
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
</style>
