<script lang="ts">
  import { formatMonthYear } from '../lib/format'
  import { routeHref, type HistoryView } from '../lib/router'
  import Card from '../lib/ui/Card.svelte'
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte'

  type Props = { view: HistoryView }

  let { view }: Props = $props()

  const now = new Date()
  const viewOptions = [
    { value: 'month', label: 'Mois' },
    { value: 'year', label: 'Année' },
  ] as const

  let title = $derived(view === 'month' ? formatMonthYear(now) : String(now.getFullYear()))

  function show(next: HistoryView) {
    location.hash = routeHref({ name: 'history', view: next })
  }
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

<h1 tabindex="-1">{title}</h1>

<Card>
  <p class="empty">Aucun relevé pour l’instant</p>
  <p class="hint">
    {view === 'month'
      ? 'Les totaux et le graphique du mois apparaîtront ici.'
      : 'Les totaux et le graphique de l’année apparaîtront ici.'}
  </p>
</Card>

<style>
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
</style>
