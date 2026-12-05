<!-- One town in « Ailleurs »: last 7 days, a mini histogram, yesterday and tomorrow. -->
<script lang="ts">
  import type { DayKey, Place } from '../../lib/domain'
  import { cardFigures, formatEstimate, placeName, totalSince } from '../../lib/elsewhere'
  import { formatAmount } from '../../lib/format'
  import { hrefs } from '../../lib/router'
  import Card from '../../lib/ui/Card.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import type { PlaceRain } from '../../lib/weather/rain.svelte'

  type Props = {
    place: Place
    /** Estimates covering the last week and tomorrow. */
    request: PlaceRain
    today: DayKey
    /** The home town: titled « Chez vous ». */
    home?: boolean
  }

  let { place, request, today, home = false }: Props = $props()

  let figures = $derived(cardFigures(request.rain, today))
  // Only a complete week: a total of the days already loaded would mislead.
  let weekTotal = $derived(
    totalSince(request.rain, figures.week[0].day, figures.week[figures.week.length - 1].day),
  )
  let top = $derived(Math.max(1, ...figures.week.map((d) => d.mm ?? 0)))
  let subtitle = $derived(home ? placeName(place) : place.region)
</script>

<Card href={hrefs.place(place)} padding="compact">
  <div class="head" class:favorite={!home}>
    {#if home}
      <span class="badge"><Icon name="home" size={1} strokeWidth={2.4} /></span>
    {/if}
    <div class="names">
      <h2 class="name">{home ? 'Chez vous' : placeName(place)}</h2>
      {#if subtitle}<p class="region">{subtitle}</p>{/if}
    </div>
  </div>

  {#if request.status === 'loading'}
    <p class="muted">Chargement des estimations…</p>
  {:else if request.status === 'error'}
    <p class="muted">Estimations indisponibles pour le moment.</p>
  {:else}
    <div class="week">
      <div>
        <p class="muted">7 derniers jours</p>
        <p class="figure" data-testid="week-total">
          {weekTotal === null ? '—' : `${formatAmount(weekTotal)} mm`}
        </p>
      </div>
      <div class="mini" aria-hidden="true">
        {#each figures.week as day (day.day)}
          {#if day.mm === null}
            <!-- No estimate (yet): an empty slot, not the « no reading » pattern of the gauge. -->
            <span class="bar missing"></span>
          {:else if day.mm < 0.2}
            <span class="bar dry"></span>
          {:else}
            <span class="bar" style:height="{Math.max(8, (day.mm / top) * 100)}%"></span>
          {/if}
        {/each}
      </div>
    </div>
    <p class="days">
      Hier : <strong>{formatEstimate(figures.yesterdayMm)}</strong> · Demain :
      <strong>{formatEstimate(figures.tomorrowMm)}</strong>
    </p>
  {/if}
</Card>

<style>
  p {
    margin: 0;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .badge {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.8rem;
    height: 1.8rem;
    border-radius: 12px;
    background: var(--color-primary-tint);
    color: var(--color-primary);
  }

  .names {
    flex: 1;
    min-width: 0;
  }

  .name {
    margin: 0;
    font-size: var(--text-title-sm);
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .region,
  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  /* Room for the « Retirer des favoris » star the list puts in the corner. */
  .head.favorite {
    padding-right: calc(var(--size-icon-button) + 8px);
  }

  .week {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
  }

  .figure {
    font-size: var(--text-button);
    font-weight: 700;
    line-height: 1.1;
    color: var(--color-primary);
  }

  .mini {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    width: 4.6rem;
    height: 1.7rem;
  }

  .bar {
    flex: 1;
    border-radius: 2px;
    background: var(--gradient-bar);
  }

  .bar.dry {
    height: 8%;
    background: var(--color-track);
  }

  .bar.missing {
    visibility: hidden;
  }

  .days {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .days strong {
    color: var(--color-text);
  }
</style>
