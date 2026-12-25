<!-- One town: forecast, last 7 days, month and year totals, and how it compares with home. -->
<script lang="ts">
  import { app, notify, updateSettings } from '../../lib/app-store.svelte'
  import BarChart from '../../lib/charts/BarChart.svelte'
  import { clock } from '../../lib/clock.svelte'
  import {
    addDays,
    dayKeyOf,
    samePlace,
    withPlace,
    recentAverage,
    yearRecords,
    type Place,
  } from '../../lib/domain'
  import {
    compareHome,
    detailRange,
    forecastDays,
    gaugeDaysOfYear,
    homeComparison,
    lastWeek,
    longDay,
    monthName,
    monthToDate,
    placeName,
    shortWeekday,
    totalSince,
    yearToDate,
  } from '../../lib/elsewhere'
  import { formatAmount } from '../../lib/format'
  import { describeWeatherError } from '../../lib/messages'
  import { hrefs } from '../../lib/router'
  import BigButton from '../../lib/ui/BigButton.svelte'
  import Card from '../../lib/ui/Card.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import { placeRain } from '../../lib/weather/rain.svelte'
  import { placeRecords } from '../../lib/weather/records.svelte'
  import StatTile from '../history/StatTile.svelte'
  import EstimatesFootnote from './EstimatesFootnote.svelte'
  import StarButton from './StarButton.svelte'

  let { place }: { place: Place } = $props()

  let today = $derived(dayKeyOf(clock.now))
  // Today is not over: totals stop at yesterday, today belongs to the forecast.
  let yesterday = $derived(addDays(today, -1))
  let home = $derived(app.settings.location)
  let isHome = $derived(home !== undefined && samePlace(home, place))
  let favorites = $derived(app.settings.favoritePlaces ?? [])
  let isFavorite = $derived(favorites.some((f) => samePlace(f, place)))
  let name = $derived(placeName(place))

  let range = $derived(detailRange(today, yesterday))
  let request = $derived(placeRain(place, range.from, range.to))
  let rain = $derived(request.rain)

  let forecast = $derived(forecastDays(rain, today).filter((d) => d.mm !== null))
  let forecastTop = $derived(Math.max(1, ...forecast.map((d) => d.mm ?? 0)))
  let week = $derived(lastWeek(rain, today))
  let weekTotal = $derived(totalSince(rain, week[0].day, week[week.length - 1].day))
  let weekGroups = $derived(
    week.map((d) => ({
      label: shortWeekday(d.day).replace('.', ''),
      longLabel: longDay(d.day),
      // A missing estimate reads « non disponible », not « pas de relevé ».
      values: [d.mm],
    })),
  )
  let monthTotal = $derived(monthToDate(rain, yesterday))
  let yearTotal = $derived(yearToDate(rain, yesterday))

  // Read only on this page: the archive is fetched when a town opens, never from the list.
  let records = $derived(placeRecords(place))
  let extremes = $derived(yearRecords(records.years))
  let average = $derived(recentAverage(records.years))
  let recordRows = $derived([
    ...(extremes
      ? [
          {
            label: 'Année la plus pluvieuse',
            when: String(extremes.wettest.year),
            mm: extremes.wettest.totalMm,
          },
          {
            label: 'Année la moins pluvieuse',
            when: String(extremes.driest.year),
            mm: extremes.driest.totalMm,
          },
        ]
      : []),
    ...(average
      ? [
          {
            label: 'Moyenne par an',
            when: `${average.from}–${average.to}`,
            // VoiceOver may read the dash as « tiret »: said in words instead.
            spoken: `de ${average.from} à ${average.to}`,
            mm: average.averageMm,
          },
        ]
      : []),
  ])

  // The user's gauge against this town, day by day on the days read, from 1 January
  // to yesterday (the town's today is not over; on 1 January, that is last year).
  let comparison = $derived.by(() => {
    if (!home || isHome) return null
    const days = gaugeDaysOfYear(app.readings, yesterday, app.settings.rainyDayThresholdMm)
    const figures = compareHome(days, rain, yesterday, today)
    return figures && homeComparison(place, figures)
  })

  let saving = $state(false)

  async function toggleFavorite() {
    if (saving) return
    saving = true
    try {
      if (isFavorite) {
        await updateSettings({ favoritePlaces: favorites.filter((f) => !samePlace(f, place)) })
        notify(`Ville retirée des favoris : ${name}`)
      } else {
        await updateSettings({ favoritePlaces: withPlace(favorites, place) })
        notify(`Ville ajoutée aux favoris : ${name}`, undefined, true)
      }
    } finally {
      saving = false
    }
  }
</script>

<header class="header">
  <a class="back" href={hrefs.elsewhere}>
    <Icon name="chevronLeft" size={1.1} strokeWidth={2.8} />Retour
  </a>
  <div class="title-row">
    <div class="names">
      <h1 tabindex="-1">{name}</h1>
      {#if isHome || place.region}
        <p class="region">{[isHome && 'Chez vous', place.region].filter(Boolean).join(' · ')}</p>
      {/if}
    </div>
    <!-- The home town may also be a favourite: it must stay removable. -->
    {#if !isHome || isFavorite}
      <StarButton
        pressed={isFavorite}
        addLabel="Ajouter aux favoris"
        removeLabel="Retirer des favoris"
        onclick={toggleFavorite}
        disabled={saving}
      />
    {/if}
  </div>
</header>

<div role="status" class="status">
  {#if request.error}
    <p class="notice"><Icon name="alert" size={1.1} />{describeWeatherError(request.error)}</p>
  {/if}
</div>

{#if request.status === 'loading'}
  <p class="muted">Chargement des estimations…</p>
{:else if request.status === 'ready'}
  {#if forecast.length > 0}
    <Card as="section" labelledby="forecast-title" padding="compact">
      <h2 id="forecast-title">Prévisions</h2>
      <div class="forecast-days">
        <ul class="forecast">
          {#each forecast as day (day.day)}
            {@const mm = day.mm ?? 0}
            <li>
              <span class="visually-hidden">
                {day.day === today ? 'Aujourd’hui' : longDay(day.day)} : {mm < 0.2
                  ? 'temps sec prévu'
                  : `${formatAmount(mm)} mm prévus`}
              </span>
              <span class="day" aria-hidden="true">
                {day.day === today ? 'Auj.' : shortWeekday(day.day)}
              </span>
              <span class="slot" aria-hidden="true">
                <span
                  class="forecast-bar"
                  class:dry={mm < 0.2}
                  style:height="{mm < 0.2 ? 6 : Math.max(10, (mm / forecastTop) * 100)}%"
                ></span>
              </span>
              <span class="amount" aria-hidden="true">
                {#if mm < 0.2}sec{:else}<strong>{formatAmount(mm)}</strong><br />mm{/if}
              </span>
            </li>
          {/each}
        </ul>
      </div>
      <p class="note">Hachuré : prévision, peut encore changer.</p>
    </Card>
  {/if}

  <Card as="section" labelledby="week-title" padding="compact">
    <div class="section-head">
      <h2 id="week-title">7 derniers jours</h2>
      <p class="total" data-testid="week-total">
        {weekTotal === null ? '—' : `${formatAmount(weekTotal)} mm`}
      </p>
    </div>
    <BarChart
      title={`Pluie estimée par jour à ${name}, 7 derniers jours`}
      series={[{ name: 'Pluie estimée', color: 'var(--gradient-bar)' }]}
      groups={weekGroups}
      height="7rem"
    />
  </Card>

  <div class="tiles">
    <StatTile
      label={monthName(yesterday)}
      value={monthTotal === null ? '—' : `${formatAmount(monthTotal)} mm`}
      detail="jusqu’à hier"
    />
    <StatTile
      label={`Année ${yesterday.slice(0, 4)}`}
      value={yearTotal === null ? '—' : `${formatAmount(yearTotal)} mm`}
      detail="jusqu’à hier"
    />
  </div>

  <BigButton variant="secondary" icon="chart" href={hrefs.placeHistory(place)}>
    Historique
  </BigButton>

  <Card as="section" labelledby="records-title" padding="compact">
    <h2 id="records-title">Depuis 1940</h2>
    {#if records.status === 'loading'}
      <p class="muted records-pending">Chargement des archives…</p>
    {:else if records.status === 'error'}
      <p class="muted">
        {records.error === 'offline'
          ? 'Hors connexion : les archives s’afficheront au retour du réseau.'
          : 'Archives indisponibles pour le moment.'}
      </p>
    {:else if extremes}
      <dl class="records" data-testid="year-records">
        {#each recordRows as row (row.label)}
          <div>
            <dt>{row.label}</dt>
            <dd>
              {#if 'spoken' in row}
                <strong aria-hidden="true">{row.when}</strong>
                <span class="visually-hidden">{row.spoken}</span>
              {:else}
                <strong>{row.when}</strong>
              {/if}
              <span aria-hidden="true">·</span>
              <span class="visually-hidden">,</span>
              <strong>{formatAmount(row.mm)} mm</strong>
            </dd>
          </div>
        {/each}
      </dl>
    {:else}
      <p class="muted">Pas d’archives pour cette ville.</p>
    {/if}
    <p class="note">D’après les archives Open-Meteo (depuis 1940), hors année en cours.</p>
  </Card>

  {#if comparison}
    <Card as="section" labelledby="home-comparison-title" padding="compact">
      <h2 id="home-comparison-title" class="with-badge">
        <span class="badge"><Icon name="home" size={0.9} strokeWidth={2.4} /></span>
        Par rapport à chez vous
      </h2>
      <p class="comparison" data-testid="home-comparison">
        {comparison.before}<strong>{comparison.strong}</strong>{comparison.after}
      </p>
    </Card>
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

  .title-row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
  }

  .names {
    flex: 1;
    min-width: 0;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title);
    line-height: 1.15;
    overflow-wrap: anywhere;
  }

  .region,
  .muted,
  .note {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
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

  h2 {
    margin: 0;
    font-size: var(--text-lead);
  }

  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .total {
    font-size: var(--text-title-sm);
    font-weight: 700;
    color: var(--color-primary);
  }

  /* Six days on one line; three per line when the text is too large for that. */
  .forecast-days {
    container-type: inline-size;
  }

  .forecast {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 10px 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @container (max-width: 13rem) {
    .forecast {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  .forecast li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .day {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .slot {
    display: flex;
    align-items: flex-end;
    width: 1.1rem;
    height: 2.3rem;
  }

  .forecast-bar {
    width: 100%;
    border-radius: 4px 4px 1px 1px;
    /* Hatched: a forecast, not what fell. */
    background: repeating-linear-gradient(180deg, #4f79b5 0 4px, #a9c2e3 4px 7px);
  }

  .forecast-bar.dry {
    background: var(--color-track);
  }

  .amount {
    font-size: var(--text-secondary);
    text-align: center;
    line-height: 1.15;
  }

  .amount strong {
    font-size: var(--text-base);
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
    gap: 12px;
  }

  .with-badge {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .badge {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.6rem;
    height: 1.6rem;
    border-radius: 10px;
    background: var(--color-primary-tint);
    color: var(--color-primary);
  }

  .comparison {
    font-size: var(--text-base);
  }

  /* About the room the two years take: the card does not grow when they come. */
  .records-pending {
    /* About the three rows, so nothing jumps when they arrive. */
    min-height: 8.5rem;
  }

  .records {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
  }

  .records dt {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .records dd {
    margin: 0;
    font-size: var(--text-title-sm);
    line-height: 1.25;
  }

  /* « 2016–2025 » and « 1 460 mm » never break in the middle. */
  .records dd strong {
    white-space: nowrap;
  }
</style>
