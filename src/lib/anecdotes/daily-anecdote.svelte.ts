/**
 * The anecdote of the home screen: gathers the gauge, the estimates of the
 * home town and the favourites, the reference towns and the forecast, then
 * lets the engine choose. Create it while a component initialises (it uses
 * an effect). Nothing is fetched while the anecdotes are switched off.
 */
import { app } from '../app-store.svelte'
import { clock } from '../clock.svelte'
import { addDays, dayKeyOf, uniquePlaces } from '../domain'
import { detailRange, WEEK_DAYS } from '../elsewhere'
import { franceRain, REFERENCE_TOWN_COUNT } from '../weather/france.svelte'
import { placeRain, type PlaceRain } from '../weather/rain.svelte'
import {
  collectAnecdotes,
  currentAnecdote,
  gaugeFacts,
  nextAnecdote,
  pruneHistory,
  type Anecdote,
  type HistoryEntry,
  type PlaceEstimate,
} from '.'

const STORAGE_KEY = 'rainfall-anecdotes'

function storageKey(): string {
  // The demo has its own history, like its own database.
  return app.demo ? `${STORAGE_KEY}-demo` : STORAGE_KEY
}

function readHistory(): HistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey()) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter(
          (e): e is HistoryEntry =>
            typeof e?.day === 'string' && typeof e?.kind === 'string' && typeof e?.id === 'string',
        )
      : []
  } catch {
    return []
  }
}

function writeHistory(history: HistoryEntry[]): void {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(history))
  } catch {
    // Storage full or unavailable: the history lasts until the app closes.
  }
}

function estimate(request: PlaceRain | undefined, place: PlaceEstimate['place']) {
  return request?.status === 'ready' ? { place, rain: request.rain } : undefined
}

export class DailyAnecdote {
  /** The switch in the settings (absent = on). */
  enabled = $derived(app.settings.showAnecdotes !== false)

  #history = $state<HistoryEntry[]>(readHistory())
  #today = $derived(dayKeyOf(clock.now))
  #yesterday = $derived(addDays(this.#today, -1))
  #range = $derived(detailRange(this.#today, this.#yesterday))
  #home = $derived(app.settings.location)
  #favorites = $derived(uniquePlaces(app.settings.favoritePlaces ?? []))

  // Requests only: their progress is read elsewhere, so a failure never
  // re-runs these (which would fetch again in a loop).
  #homeRain = $derived(
    this.enabled && this.#home
      ? placeRain(this.#home, this.#range.from, this.#range.to)
      : undefined,
  )
  #favoriteRain = $derived(
    this.enabled
      ? this.#favorites.map((place) => placeRain(place, this.#range.from, this.#range.to))
      : [],
  )
  #france = $derived(
    this.enabled
      ? franceRain(
          [`${this.#yesterday.slice(0, 4)}-01-01`, addDays(this.#today, -WEEK_DAYS)].sort()[0],
          this.#yesterday,
        )
      : undefined,
  )

  /** Every source has answered (or failed): choosing earlier would change the choice. */
  #settled = $derived(
    [this.#homeRain, ...this.#favoriteRain].every((r) => !r || !r.fetching) &&
      this.#france?.status !== 'loading',
  )

  /** Still gathering: the home screen keeps the bubble's room so nothing moves. */
  get pending(): boolean {
    return this.enabled && !this.#settled && this.#previous?.today !== this.#today
  }

  #gauge = $derived(gaugeFacts(app.readings, this.#today, app.settings.rainyDayThresholdMm))

  /** The last candidates gathered, kept while the sources check again (every quarter hour). */
  #previous: { today: string; candidates: Anecdote[] } | undefined

  #candidates = $derived.by((): Anecdote[] | null => {
    if (!this.enabled) return null
    if (!this.#settled) {
      const previous = this.#previous
      return previous?.today === this.#today ? previous.candidates : null
    }
    const france = this.#france
    const candidates = collectAnecdotes({
      today: this.#today,
      gauge: this.#gauge,
      home: this.#home && estimate(this.#homeRain, this.#home),
      homeChosen: this.#home !== undefined,
      favorites: this.#favorites.flatMap((place, i) => {
        const known = estimate(this.#favoriteRain[i], place)
        return known ? [known] : []
      }),
      france:
        france?.status === 'ready'
          ? { count: REFERENCE_TOWN_COUNT, towns: france.towns }
          : undefined,
    })
    this.#previous = { today: this.#today, candidates }
    return candidates
  })

  #selection = $derived(
    this.#candidates && currentAnecdote(this.#candidates, this.#history, this.#today),
  )

  /** What the mascot says now; `null` while loading, when off or with nothing certain. */
  current = $derived(this.#selection?.anecdote ?? null)

  constructor() {
    // Keeps the anecdote of the day once chosen, so it stays the same all day.
    $effect(() => {
      const selection = this.#selection
      if (selection?.changed) this.#keep(selection.history)
    })
  }

  /** Another anecdote (a tap on the mascot). */
  next(): void {
    const current = this.current
    if (!current || !this.#candidates) return
    const selection = nextAnecdote(this.#candidates, this.#history, this.#today, current)
    if (selection.changed) this.#keep(selection.history)
  }

  #keep(history: HistoryEntry[]): void {
    this.#history = pruneHistory(history, this.#today)
    writeHistory(this.#history)
  }
}
