<!-- A town's rain, month by month (year view) or day by day (month view), any period since 1940. -->
<script lang="ts">
  import { app } from '../../lib/app-store.svelte'
  import BarChart, { type ChartValue } from '../../lib/charts/BarChart.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { dayKeyOf, monthKey, type Place } from '../../lib/domain'
  import { placeName } from '../../lib/elsewhere'
  import { formatAmount } from '../../lib/format'
  import { estimateStatus, type EstimateStatus } from '../../lib/history-estimate'
  import { describeWeatherError } from '../../lib/messages'
  import {
    addressPeriod,
    clampPeriod,
    finishedDays,
    fromArchive,
    isKnown,
    monthChoices,
    monthWord,
    periodBounds,
    periodFigures,
    periodTitle,
    shiftPeriod,
    switchedPeriod,
    yearChoices,
  } from '../../lib/place-history'
  import { hrefs, type HistoryView } from '../../lib/router'
  import Card from '../../lib/ui/Card.svelte'
  import CountUp from '../../lib/ui/CountUp.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import IconButton from '../../lib/ui/IconButton.svelte'
  import SegmentedControl from '../../lib/ui/SegmentedControl.svelte'
  import { archiveRain } from '../../lib/weather/archive.svelte'
  import { placeRain } from '../../lib/weather/rain.svelte'
  import StatTile from '../history/StatTile.svelte'
  import EstimatesFootnote from './EstimatesFootnote.svelte'

  type Props = { place: Place; view: HistoryView; period?: string }

  let { place, view, period }: Props = $props()

  const viewOptions = [
    { value: 'month', label: 'Mois' },
    { value: 'year', label: 'Année' },
  ] as const
  const INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

  let name = $derived(placeName(place))
  // A string: recomputed only when the day changes, not at every clock tick.
  let today = $derived(dayKeyOf(clock.now))
  let selected = $derived(clampPeriod(view, period, today))
  let year = $derived(Number(selected.slice(0, 4)))
  let bounds = $derived(periodBounds(view, today))
  let previous = $derived(shiftPeriod(view, selected, -1))
  let next = $derived(shiftPeriod(view, selected, 1))
  let isCurrent = $derived(selected === bounds.last)

  let range = $derived(finishedDays(view, selected, today))
  let archive = $derived(fromArchive(selected))
  // A whole year at once, so moving from month to month is instant: before 2022
  // the archive, then the estimates of the rest of the app (up to yesterday).
  let yearRange = $derived(finishedDays('year', String(year), today))
  let request = $derived(
    range && yearRange
      ? archive
        ? archiveRain(place, year)
        : placeRain(place, yearRange.from, yearRange.to)
      : null,
  )
  let status = $derived.by((): EstimateStatus | null => {
    if (!request) return null
    if (archive) {
      return request.status === 'ready'
        ? 'ready'
        : request.status === 'error'
          ? 'unavailable'
          : 'loading'
    }
    return estimateStatus(request, isKnown(request.rain, range))
  })
  let figures = $derived(
    periodFigures(view, selected, request?.rain ?? {}, range, app.settings.rainyDayThresholdMm),
  )

  let groups = $derived(
    figures.values.map((value, i) => {
      const values: ChartValue[] = [value]
      if (view === 'year') {
        return { label: INITIALS[i], longLabel: monthWord(i + 1), values }
      }
      const day = i + 1
      return {
        label: day === 1 || day % 10 === 0 ? String(day) : '',
        longLabel: dayLabel(day),
        values,
      }
    }),
  )

  function dayLabel(day: number): string {
    const [y, m] = selected.split('-').map(Number)
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(
      new Date(y, m - 1, day),
    )
  }

  let wettestText = $derived.by(() => {
    const w = figures.wettest
    if (!w) return null
    return view === 'year'
      ? { value: capitalize(monthWord(w.index + 1)), detail: `${formatAmount(w.mm)} mm` }
      : { value: `${formatAmount(w.mm)} mm`, detail: `le ${dayLabel(w.index + 1)}` }
  })

  const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1)

  // The default period needs no date in the address.
  const href = (nextView: HistoryView, key: string) =>
    hrefs.placeHistory(place, nextView, addressPeriod(nextView, key, today))
  const go = (nextView: HistoryView, key: string) => (location.hash = href(nextView, key))
  const chooseYear = (event: Event) => {
    const chosen = (event.currentTarget as HTMLSelectElement).value
    go(view, view === 'year' ? chosen : `${chosen}-${selected.slice(5, 7)}`)
  }
  const chooseMonth = (event: Event) => {
    const chosen = Number((event.currentTarget as HTMLSelectElement).value)
    go(view, monthKey(year, chosen))
  }
</script>

<header class="header">
  <a class="back" href={hrefs.place(place)}>
    <Icon name="chevronLeft" size={1.1} strokeWidth={2.8} />Retour
  </a>
  <!-- Focused at each move: VoiceOver says the period shown, not only the town. -->
  <h1 tabindex="-1">
    {name}<span class="visually-hidden">, {periodTitle(view, selected)}</span>
  </h1>
  <p class="subtitle">Historique</p>
</header>

<SegmentedControl
  name="place-history-view"
  label="Période affichée"
  hideLabel
  variant="track"
  options={viewOptions}
  value={view}
  onchange={(nextView) => go(nextView, switchedPeriod(view, selected, today))}
/>

<div class="period">
  <IconButton
    label={view === 'month' ? 'Mois précédent' : 'Année précédente'}
    icon="chevronLeft"
    href={href(view, previous)}
    disabled={previous < bounds.first}
  />
  <!-- Native lists: the iPhone shows its own picker, VoiceOver reads them as they are. -->
  <div class="choices">
    {#if view === 'month'}
      <label class="choice">
        <span class="visually-hidden">Mois</span>
        <select value={Number(selected.slice(5, 7))} onchange={chooseMonth}>
          {#each monthChoices(year, today) as m (m)}
            <option value={m}>{capitalize(monthWord(m))}</option>
          {/each}
        </select>
      </label>
    {/if}
    <label class="choice">
      <span class="visually-hidden">Année</span>
      <select value={year} onchange={chooseYear}>
        {#each yearChoices(today) as y (y)}
          <option value={y}>{y}</option>
        {/each}
      </select>
    </label>
  </div>
  <IconButton
    label={view === 'month' ? 'Mois suivant' : 'Année suivante'}
    icon="chevronRight"
    href={href(view, next)}
    disabled={next > bounds.last}
  />
</div>

<div role="status" class="status">
  {#if status === 'unavailable' && request?.error}
    <p class="notice"><Icon name="alert" size={1.1} />{describeWeatherError(request.error)}</p>
  {/if}
</div>

{#if !range}
  <Card>
    <p class="empty">Pas encore de données</p>
    <p class="muted">
      {view === 'year' ? 'L’année' : 'Le mois'} vient de commencer : les chiffres arrivent demain.
    </p>
  </Card>
{:else if status === 'loading'}
  <p class="muted pending">Chargement des estimations…</p>
{:else if status === 'ready'}
  <section class="total" aria-label={view === 'year' ? 'Total de l’année' : 'Total du mois'}>
    {#if figures.totalMm === null}
      <p class="empty">Pas d’estimation pour cette période</p>
    {:else}
      <p class="figure" data-testid="place-history-total">
        <CountUp value={figures.totalMm} /><span class="unit">mm</span>
      </p>
      {#if isCurrent}<p class="muted">jusqu’à hier</p>{/if}
    {/if}
  </section>

  <Card padding="compact">
    <BarChart
      title={view === 'year'
        ? `Pluie estimée par mois à ${name}, ${selected}`
        : `Pluie estimée par jour à ${name}, ${periodTitle(view, selected).toLowerCase()}`}
      series={[{ name: 'Pluie estimée', color: 'var(--gradient-bar)' }]}
      {groups}
    />
  </Card>

  <div class="tiles">
    <StatTile label="Jours de pluie" value={String(figures.rainyDays)} />
    <StatTile
      label={view === 'year' ? 'Mois le plus arrosé' : 'Plus forte journée'}
      value={wettestText?.value ?? '—'}
      detail={wettestText?.detail}
    />
  </div>

  {#if archive}
    <p class="note" data-testid="archive-note">
      Avant 2022 : archives Open-Meteo, moins précises à l’échelle d’une ville.
    </p>
  {/if}
{/if}

<EstimatesFootnote />

<style>
  p {
    margin: 0;
  }

  /* An empty live region must stay in place, without its gap in the page. */
  .status:empty {
    margin-top: -16px;
  }

  .header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.3rem;
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    min-height: var(--touch-min);
    padding: 0.3rem 0.2rem 0.3rem 0;
    font-size: var(--text-base);
    font-weight: 700;
    text-decoration: none;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title);
    line-height: 1.15;
    overflow-wrap: anywhere;
  }

  .subtitle,
  .muted,
  .note {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .period {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .choices {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }

  .choice {
    position: relative;
    display: flex;
  }

  select {
    appearance: none;
    min-height: max(var(--touch-min), var(--size-segment));
    padding: 0 2rem 0 0.8rem;
    border: 2px solid var(--color-border-strong);
    border-radius: var(--radius-control);
    background: var(--color-surface)
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%230f1b2d' stroke-width='2.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")
      no-repeat right 0.6rem center / 1rem;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-lead);
    font-weight: 700;
    cursor: pointer;
  }

  select:focus-visible {
    outline: 3px solid var(--color-primary);
    outline-offset: 2px;
  }

  .notice {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 14px;
    border-radius: var(--radius-control);
    background: var(--color-warning-tint);
    font-weight: 700;
  }

  .empty {
    font-size: var(--text-title-sm);
    font-weight: 700;
  }

  /* About the room the figures take, so nothing jumps when they come. */
  .pending {
    min-height: 18rem;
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

  .tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  :global(:root[data-text-size='x-large']) .tiles {
    grid-template-columns: 1fr;
  }
</style>
