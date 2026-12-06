<!--
  Town search with Open-Meteo. `add`: a star keeps a town in « Ailleurs »,
  the row opens it. `home`: the chosen town becomes the home's town.
-->
<script lang="ts">
  import { app, notify, updateSettings } from '../../lib/app-store.svelte'
  import { samePlace, withPlace, type Place } from '../../lib/domain'
  import { placeName } from '../../lib/elsewhere'
  import { describeSearchError } from '../../lib/messages'
  import { hrefs } from '../../lib/router'
  import Card from '../../lib/ui/Card.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import PageHeader from '../../lib/ui/PageHeader.svelte'
  import { WeatherError, type WeatherErrorKind } from '../../lib/weather/open-meteo'
  import { searchPlaces } from '../../lib/weather/rain.svelte'
  import StarButton from './StarButton.svelte'

  let { mode, back }: { mode: 'add' | 'home'; back?: string } = $props()

  /** Where the home search came from: back there once the town is chosen. */
  let returnHref = $derived(back ?? hrefs.settings)

  const DEBOUNCE_MS = 300

  let query = $state('')
  let results = $state<Place[]>([])
  let phase = $state<'idle' | 'searching' | 'done' | 'error'>('idle')
  let error = $state<WeatherErrorKind>('server')
  let searched = $state('')
  let saving = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Only the answer to the latest search is shown. */
  let latest = 0

  let favorites = $derived(app.settings.favoritePlaces ?? [])
  let home = $derived(app.settings.location)

  $effect(() => () => clearTimeout(timer))

  function oninput() {
    clearTimeout(timer)
    const text = query.trim()
    if (text.length < 2) {
      latest++
      phase = 'idle'
      results = []
      return
    }
    phase = 'searching'
    timer = setTimeout(() => void search(text), DEBOUNCE_MS)
  }

  async function search(text: string) {
    clearTimeout(timer)
    if (text.length < 2) return
    const id = ++latest
    phase = 'searching'
    try {
      const found = await searchPlaces(text)
      if (id !== latest) return
      results = found
      searched = text
      phase = 'done'
    } catch (e) {
      if (id !== latest) return
      error = e instanceof WeatherError ? e.kind : 'server'
      phase = 'error'
    }
  }

  function onsubmit(event: SubmitEvent) {
    event.preventDefault()
    // Hides the keyboard so the results show.
    ;(document.activeElement as HTMLElement | null)?.blur()
    void search(query.trim())
  }

  function isFavorite(place: Place) {
    return favorites.some((f) => samePlace(f, place))
  }

  async function toggleFavorite(place: Place) {
    if (saving) return
    saving = true
    try {
      if (isFavorite(place)) {
        await updateSettings({ favoritePlaces: favorites.filter((f) => !samePlace(f, place)) })
        notify(`Ville retirée des favoris : ${placeName(place)}`)
      } else {
        await updateSettings({ favoritePlaces: withPlace(favorites, place) })
        notify(`Ville ajoutée aux favoris : ${placeName(place)}`, undefined, true)
      }
    } finally {
      saving = false
    }
  }

  async function chooseHome(place: Place) {
    if (saving) return
    saving = true
    try {
      await updateSettings({ location: place })
      notify(`Commune de la maison : ${placeName(place)}`, undefined, true)
      location.hash = returnHref
    } finally {
      saving = false
    }
  }
</script>

<svelte:window ononline={() => phase === 'error' && void search(query.trim())} />

{#if mode === 'add'}
  <PageHeader title="Ajouter une ville" backHref={hrefs.elsewhere} />
{:else}
  <PageHeader title="Commune de la maison" backHref={returnHref} />
  <p class="muted">
    Elle sert à comparer vos relevés avec les estimations d’Open-Meteo.
    {#if home}Actuellement : <strong>{placeName(home)}</strong>.{/if}
  </p>
{/if}

<form role="search" {onsubmit}>
  <label for="place-query">Nom de la ville</label>
  <div class="field">
    <Icon name="search" size={1.1} />
    <input
      id="place-query"
      type="search"
      bind:value={query}
      {oninput}
      enterkeyhint="search"
      autocomplete="off"
      autocapitalize="words"
      spellcheck="false"
    />
  </div>
</form>

<div role="status" class="status">
  {#if phase === 'searching'}
    <p class="muted">Recherche…</p>
  {:else if phase === 'error'}
    <p class="notice"><Icon name="alert" size={1.1} />{describeSearchError(error)}</p>
  {:else if phase === 'done' && results.length === 0}
    <p class="notice">Aucune ville trouvée pour « {searched} ». Vérifiez l’orthographe.</p>
  {:else if phase === 'done'}
    <p class="visually-hidden">
      {results.length === 1 ? '1 ville trouvée' : `${results.length} villes trouvées`}
    </p>
  {/if}
</div>

{#if phase === 'done' && results.length > 0}
  <Card padding="none">
    <ul class="results">
      {#each results as place (`${place.latitude},${place.longitude},${place.name}`)}
        <li>
          {#if mode === 'add'}
            <a class="place" href={hrefs.place(place)}>
              <span class="name">{placeName(place)}</span>
              {#if place.region}<span class="region">{place.region}</span>{/if}
            </a>
            <StarButton
              pressed={isFavorite(place)}
              addLabel={`Ajouter ${placeName(place)} aux favoris`}
              removeLabel={`Retirer ${placeName(place)} des favoris`}
              onclick={() => toggleFavorite(place)}
              disabled={saving}
            />
          {:else}
            <button class="place" type="button" onclick={() => chooseHome(place)} disabled={saving}>
              <span class="name">{placeName(place)}</span>
              {#if place.region}<span class="region">{place.region}</span>{/if}
            </button>
            {#if home && samePlace(home, place)}
              <span class="current"><Icon name="check" size={1.2} strokeWidth={3} /></span>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  </Card>
{/if}

{#if mode === 'add'}
  <p class="muted">
    Touchez l’étoile pour garder une ville dans « Ailleurs », ou la ligne pour voir sa pluie sans
    l’ajouter.
  </p>
  {#if !home}
    <Card href={hrefs.homePlace(hrefs.addPlace)} padding="compact">
      <p class="card-title">Chez vous</p>
      <p class="muted">
        Choisissez aussi la commune de la maison, une seule fois : vous reviendrez ensuite ici.
      </p>
    </Card>
  {/if}
{/if}

<style>
  p {
    margin: 0;
  }

  .muted,
  .region {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label {
    font-size: var(--text-lead);
    font-weight: 700;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 3rem;
    padding: 0 14px;
    border: 2px solid var(--color-border-strong);
    border-radius: var(--radius-control);
    background: var(--color-surface);
    color: var(--color-text-muted);
  }

  .field:focus-within {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px rgba(11, 79, 168, 0.2);
  }

  input {
    flex: 1;
    min-width: 0;
    min-height: var(--touch-min);
    border: none;
    background: transparent;
    /* At least 16px, so Safari does not zoom on the field. */
    font-size: max(16px, var(--text-title-sm));
    color: var(--color-text);
    outline: none;
    -webkit-appearance: none;
    appearance: none;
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

  /* An empty live region must stay in place, without its gap in the page. */
  .status:empty {
    margin-top: -16px;
  }

  .results {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-right: 12px;
  }

  li:not(:last-child) {
    border-bottom: 1px solid var(--color-track);
  }

  .place {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 3.2rem;
    justify-content: center;
    padding: 10px 4px 10px 16px;
    border: none;
    background: transparent;
    color: var(--color-text);
    text-align: left;
    text-decoration: none;
    cursor: pointer;
    touch-action: manipulation;
  }

  .place:active {
    background: var(--color-surface-pressed);
  }

  .place:focus-visible {
    outline-offset: -3px;
  }

  .name {
    font-size: var(--text-lead);
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .current {
    flex: none;
    color: var(--color-success);
  }

  .card-title {
    font-size: var(--text-lead);
    font-weight: 700;
  }
</style>
