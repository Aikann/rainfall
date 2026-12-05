<script lang="ts">
  import { app } from '../lib/app-store.svelte'
  import { clock } from '../lib/clock.svelte'
  import { activeReadings, dayKeyOf, monthKey, monthOfDay, toMs } from '../lib/domain'
  import { routeHref, type HistoryView } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import IconButton from '../lib/ui/IconButton.svelte'
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte'
  import MonthHistory from './history/MonthHistory.svelte'
  import YearHistory from './history/YearHistory.svelte'

  type Props = { view: HistoryView; period?: string }

  let { view, period }: Props = $props()

  const viewOptions = [
    { value: 'month', label: 'Mois' },
    { value: 'year', label: 'Année' },
  ] as const

  let currentMonth = $derived(monthKey(clock.now.getFullYear(), clock.now.getMonth() + 1))
  let currentYear = $derived(String(clock.now.getFullYear()))
  let active = $derived(activeReadings(app.readings))

  /** The month of the oldest reading: the history does not go further back. */
  let firstMonth = $derived.by(() => {
    if (active.length === 0) return currentMonth
    const oldest = Math.min(...active.map((r) => toMs(r.start)))
    return monthOfDay(dayKeyOf(oldest))
  })

  let firstYear = $derived(firstMonth.slice(0, 4))

  /** The period in the address, kept between the first one with data and the current one. */
  let selected = $derived.by(() => {
    const [first, last] = view === 'month' ? [firstMonth, currentMonth] : [firstYear, currentYear]
    if (!period || period > last) return last
    return period < first ? first : period
  })

  function shift(key: string, delta: number): string {
    if (view === 'year') return String(Number(key) + delta)
    const [y, m] = key.split('-').map(Number)
    return monthKey(y, m + delta)
  }

  let previous = $derived(shift(selected, -1))
  let next = $derived(shift(selected, 1))
  let hasPrevious = $derived(view === 'month' ? previous >= firstMonth : previous >= firstYear)
  let hasNext = $derived(view === 'month' ? next <= currentMonth : next <= currentYear)

  function href(key: string): string {
    return routeHref({ name: 'history', view, period: key })
  }

  /** Switching view keeps the year looked at: November 2024 → 2024 → November 2024. */
  function show(nextView: HistoryView) {
    let nextPeriod: string | undefined
    if (nextView === 'year' && selected.slice(0, 4) !== currentYear) {
      nextPeriod = selected.slice(0, 4)
    }
    else if (view === 'year' && selected !== currentYear) nextPeriod = `${selected}-12`
    location.hash = routeHref({ name: 'history', view: nextView, period: nextPeriod })
  }

  let title = $derived.by(() => {
    if (view === 'year') return selected
    const [y, m] = selected.split('-').map(Number)
    const name = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
      new Date(y, m - 1, 1),
    )
    return name.charAt(0).toUpperCase() + name.slice(1)
  })
</script>

<SegmentedControl
  name="history-view"
  label="Période affichée"
  hideLabel
  variant="track"
  options={viewOptions}
  value={view}
  onchange={show}
/>

<div class="period">
  <IconButton
    label={view === 'month' ? 'Mois précédent' : 'Année précédente'}
    icon="chevronLeft"
    href={href(previous)}
    disabled={!hasPrevious}
  />
  <h1 tabindex="-1">{title}</h1>
  <IconButton
    label={view === 'month' ? 'Mois suivant' : 'Année suivante'}
    icon="chevronRight"
    href={href(next)}
    disabled={!hasNext}
  />
</div>

{#if active.length === 0}
  <Card>
    <p class="empty">Aucun relevé pour l’instant</p>
    <p class="hint">Les totaux et les graphiques apparaîtront après vos premiers relevés.</p>
  </Card>
  <div class="actions">
    <BigButton href={routeHref({ name: 'new' })} icon="drop">Nouveau relevé</BigButton>
  </div>
{:else if view === 'month'}
  <MonthHistory month={selected} />
{:else}
  <YearHistory year={Number(selected)} />
{/if}

<style>
  .period {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  h1 {
    margin: 0;
    font-size: var(--text-button);
    line-height: 1.15;
    text-align: center;
  }

  p {
    margin: 0;
  }

  .empty {
    font-size: var(--text-title-sm);
    font-weight: 700;
  }

  .hint {
    color: var(--color-text-muted);
  }

  .actions {
    margin-top: auto;
    padding-top: 8px;
  }
</style>
