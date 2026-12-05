/**
 * Loads Open-Meteo estimates for the screens, with a cache in localStorage
 * so they show at once (and offline) on the next visit. Screens call
 * `placeRain()` from a `$derived`: the same request returns the same object.
 */
import { dayKeyOf, placeKey, type DailyRain, type DayKey, type Place } from '../domain'
import { untrack } from 'svelte'
import { clock } from '../clock.svelte'
import { mergeFetched, planFetch, RECENT_DAYS, RECENT_MAX_AGE_MS, type CachedRain } from './cache'
import {
  createWeatherClient,
  WeatherError,
  type WeatherClient,
  type WeatherErrorKind,
} from './open-meteo'

const STORAGE_PREFIX = 'rainfall-weather:'
/** Requests kept for the screens; the oldest are forgotten beyond that. */
const MAX_REQUESTS = 50
/**
 * How often a screen left open checks again: the recent days and the
 * forecast are fetched again once older than `RECENT_MAX_AGE_MS`.
 */
const REVALIDATE_MS = RECENT_MAX_AGE_MS / 4

export class PlaceRain {
  /** `loading` only while nothing is known yet; cached days show at once. */
  status: 'loading' | 'ready' | 'error'
  error = $state<WeatherErrorKind>()
  rain: DailyRain
  /**
   * The days are being checked or fetched: until then, `rain` may miss some
   * days of the requested period (only what an earlier visit kept).
   */
  fetching = $state(true)

  /** `previous`: the request this one replaces, so nothing jumps on screen. */
  constructor(cached?: DailyRain, previous?: PlaceRain) {
    const known = cached ?? (previous?.status === 'ready' ? previous.rain : undefined)
    this.status = $state(known ? 'ready' : (previous?.status ?? 'loading'))
    this.error = previous?.error
    this.rain = $state(known ?? {})
  }
}

let client: WeatherClient = createWeatherClient()

type Entry = {
  /** Changes with the day, every hour and when the network comes back. */
  key: string
  request: PlaceRain
  failed: boolean
}
// Plain caches, read only outside reactive code: no need for SvelteMap.
/** The latest request for each place and period, oldest first. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const requests = new Map<string, Entry>()
/** One fetch at a time per place, so two screens never fetch the same days. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const queues = new Map<string, Promise<unknown>>()

/** Bumped when the network comes back: screens ask again for what failed. */
const network = $state({ generation: 0 })
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => network.generation++)
}

/** Tests swap the network for a fake. */
export function setWeatherClient(next: WeatherClient): void {
  client = next
  requests.clear()
  queues.clear()
}

/**
 * Estimates for `place` from `from` to `to`; `to` after today includes the
 * forecast. Called from a `$derived`: it returns the same object until the
 * day changes, a quarter of an hour passes, the network comes back or the
 * fetch fails; the next object starts from what the previous one showed.
 */
export function placeRain(place: Place, from: DayKey, to: DayKey): PlaceRain {
  // Reactive: the clock ticks every minute and when the app comes back.
  const now = clock.now.getTime()
  const today = dayKeyOf(clock.now)
  const id = `${placeKey(place)}|${from}|${to}`
  const key = `${today}|${Math.floor(now / REVALIDATE_MS)}|${network.generation}`
  const entry = requests.get(id)
  if (entry && entry.key === key && !entry.failed) return entry.request

  // Not a dependency of the caller: the previous request changes on its own.
  const request = untrack(() => new PlaceRain(readCache(placeKey(place))?.days, entry?.request))
  const next: Entry = { key, request, failed: false }
  requests.delete(id)
  requests.set(id, next)
  for (const old of requests.keys()) {
    if (requests.size <= MAX_REQUESTS) break
    requests.delete(old)
  }
  // Started after the current update: creating state in a $derived is
  // fine, changing it there is not.
  queueMicrotask(() => void load(next, place, from, to, today))
  return request
}

async function load(entry: Entry, place: Place, from: DayKey, to: DayKey, today: DayKey) {
  const key = placeKey(place)
  const previous = queues.get(key) ?? Promise.resolve()
  const run = previous.then(() => refresh(entry, place, from, to, today))
  queues.set(
    key,
    run.catch(() => {}),
  )
  await run.catch(() => {})
}

async function refresh(entry: Entry, place: Place, from: DayKey, to: DayKey, today: DayKey) {
  const target = entry.request
  const key = placeKey(place)
  const cached = readCache(key)
  if (cached) {
    target.rain = cached.days
    target.status = 'ready'
  }
  const plan = planFetch(cached, from, to, today, Date.now())
  if (!plan.history && !plan.recent) {
    target.rain = cached?.days ?? {}
    target.status = 'ready'
    target.fetching = false
    return
  }
  try {
    const [history, recent] = await Promise.all([
      plan.history ? client.history(place, plan.history.from, plan.history.to) : undefined,
      plan.recent ? client.recentAndForecast(place, RECENT_DAYS) : undefined,
    ])
    const next = mergeFetched(
      cached,
      { history: plan.history && history && { ...plan.history, rain: history }, recent },
      today,
      Date.now(),
    )
    writeCache(key, next)
    target.rain = next.days
    target.status = 'ready'
    target.error = undefined
  } catch (error) {
    target.error = error instanceof WeatherError ? error.kind : 'server'
    target.status = cached || target.status === 'ready' ? 'ready' : 'error'
    // The next call asks again rather than keeping the failure until tomorrow.
    entry.failed = true
  } finally {
    target.fetching = false
  }
}

function readCache(key: string): CachedRain | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key)
    return raw ? (JSON.parse(raw) as CachedRain) : undefined
  } catch {
    return undefined
  }
}

function writeCache(key: string, value: CachedRain): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value))
  } catch {
    // Storage full or unavailable: the estimates are fetched again next time.
  }
}

/** Town search, for the screens. */
export function searchPlaces(query: string): Promise<Place[]> {
  return client.searchPlaces(query)
}
