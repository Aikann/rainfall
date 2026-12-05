<!-- « Ailleurs »: Open-Meteo estimates of the home town and the favourite towns. -->
<script lang="ts">
  import { app, notify, updateSettings } from '../../lib/app-store.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { dayKeyOf, placeKey, samePlace, uniquePlaces, type Place } from '../../lib/domain'
  import { cardRange, placeName } from '../../lib/elsewhere'
  import { describeWeatherError } from '../../lib/messages'
  import { hrefs } from '../../lib/router'
  import BigButton from '../../lib/ui/BigButton.svelte'
  import Card from '../../lib/ui/Card.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import { placeRain } from '../../lib/weather/rain.svelte'
  import EstimatesFootnote from './EstimatesFootnote.svelte'
  import PlaceCard from './PlaceCard.svelte'
  import StarButton from './StarButton.svelte'

  let today = $derived(dayKeyOf(clock.now))
  let range = $derived(cardRange(today))
  let home = $derived(app.settings.location)
  // Without repeats: a town saved twice (an old backup) would break the keyed list.
  let favorites = $derived(uniquePlaces(app.settings.favoritePlaces ?? []))

  let homeRain = $derived(home && placeRain(home, range.from, range.to))
  let favoriteRain = $derived(favorites.map((place) => placeRain(place, range.from, range.to)))
  // One message for the whole screen rather than one per card.
  let failure = $derived([homeRain, ...favoriteRain].find((r) => r?.error)?.error)

  /** Removes a town straight from the list, with « Annuler » in the confirmation. */
  async function remove(place: Place) {
    const before = app.settings.favoritePlaces ?? []
    await updateSettings({ favoritePlaces: before.filter((f) => !samePlace(f, place)) })
    notify(`Ville retirée des favoris : ${placeName(place)}`, () =>
      updateSettings({ favoritePlaces: before }),
    )
  }
</script>

<header class="top">
  <h1 tabindex="-1">Ailleurs</h1>
  <a class="add pressable" href={hrefs.addPlace}>
    <Icon name="plus" size={1} strokeWidth={3} />Ajouter
  </a>
</header>
<p class="subtitle">Pluie estimée par Open-Meteo</p>

<div role="status" class="status">
  {#if failure}
    <p class="notice"><Icon name="alert" size={1.1} />{describeWeatherError(failure)}</p>
  {/if}
</div>

{#if home && homeRain}
  <PlaceCard place={home} request={homeRain} {today} home />
{:else}
  <Card href={hrefs.homePlace} padding="compact">
    <div class="head">
      <span class="badge"><Icon name="home" size={1} strokeWidth={2.4} /></span>
      <h2 class="name">Chez vous</h2>
    </div>
    <p class="muted">Choisissez la commune de la maison pour voir la pluie qui y est estimée.</p>
    <span class="action">
      Choisir la commune <Icon name="chevronRight" size={1} strokeWidth={2.5} />
    </span>
  </Card>
{/if}

{#each favorites as place, i (placeKey(place))}
  <div class="favorite">
    <PlaceCard {place} request={favoriteRain[i]} {today} />
    <!-- Beside the card's link, not inside it: a button cannot sit in a link. -->
    <div class="remove">
      <StarButton
        pressed
        addLabel={`Ajouter ${placeName(place)} aux favoris`}
        removeLabel={`Retirer ${placeName(place)} des favoris`}
        onclick={() => remove(place)}
      />
    </div>
  </div>
{:else}
  <Card as="section" labelledby="no-favorites-title">
    <h2 id="no-favorites-title" class="name">Aucune ville favorite</h2>
    <p class="muted">
      Ajoutez les villes qui vous intéressent (la famille, les vacances…) pour voir d’un coup d’œil
      la pluie qui y tombe.
    </p>
    <div class="empty-action">
      <BigButton variant="secondary" href={hrefs.addPlace} icon="plus">Ajouter une ville</BigButton>
    </div>
  </Card>
{/each}

<EstimatesFootnote />

<style>
  .favorite {
    position: relative;
  }

  .remove {
    position: absolute;
    top: 10px;
    right: 12px;
  }

  p {
    margin: 0;
  }

  /* An empty live region must stay in place, without its gap in the page. */
  .status:empty {
    margin-top: -16px;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title-lg);
    line-height: 1.15;
  }

  .add {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: max(var(--touch-min), var(--size-segment));
    padding: 0 0.8rem;
    border-radius: 999px;
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
    font-size: var(--text-base);
    font-weight: 700;
    text-decoration: none;
    touch-action: manipulation;
  }

  .add:active {
    background: var(--color-primary-tint);
  }

  .subtitle {
    margin-top: -8px;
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
    color: var(--color-text);
    font-weight: 700;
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

  .name {
    margin: 0;
    font-size: var(--text-title-sm);
    line-height: 1.2;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 700;
    color: var(--color-primary);
  }

  .empty-action {
    margin-top: 8px;
  }
</style>
