/**
 * Loads Open-Meteo estimates for the screens, with a cache in localStorage
 * so they show at once (and offline) on the next visit. Screens call
 * `placeRain()` from a `$derived`: the same request returns the same object.
 */
import { dayKeyOf, placeKey, type DailyRain, type DayKey, type Place } from '../domain'
import { mergeFetched, planFetch, type CachedRain } from './cache'
import {
  createWeatherClient,
  WeatherError,
  type WeatherClient,
  type WeatherErrorKind,
} from './open-meteo'

const STORAGE_PREFIX = 'rainfall-weather:'

export class PlaceRain {
  /** `loading` only while nothing is known yet; cached days show at once. */
  status: 'loading' | 'ready' | 'error'
  error = $state<WeatherErrorKind>()
  rain: DailyRain

  constructor(cached?: DailyRain) {
    this.status = $state(cached ? 'ready' : 'loading')
    this.rain = $state(cached ?? {})
  }
}

let client: WeatherClient = createWeatherClient()
// Plain caches, read only outside reactive code: no need for SvelteMap.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const requests = new Map<string, PlaceRain>()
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
}

/** Estimates for `place` from `from` to `to`; `to` after today includes the forecast. */
export function placeRain(place: Place, from: DayKey, to: DayKey): PlaceRain {
  // A one-off reading of the date, not a reactive one.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const today = dayKeyOf(new Date())
  const id = `${placeKey(place)}|${from}|${to}|${today}|${network.generation}`
  let request = requests.get(id)
  if (!request) {
    request = new PlaceRain(readCache(placeKey(place))?.days)
    requests.set(id, request)
    const target = request
    // Started after the current update: creating state in a $derived is
    // fine, changing it there is not.
    queueMicrotask(() => void load(target, place, from, to, today))
  }
  return request
}

async function load(target: PlaceRain, place: Place, from: DayKey, to: DayKey, today: DayKey) {
  const key = placeKey(place)
  const cached = readCache(key)
  if (cached) {
    target.rain = cached.days
    target.status = 'ready'
  }
  const previous = queues.get(key) ?? Promise.resolve()
  const run = previous.then(() => refresh(target, place, from, to, today))
  queues.set(
    key,
    run.catch(() => {}),
  )
  await run.catch(() => {})
}

async function refresh(target: PlaceRain, place: Place, from: DayKey, to: DayKey, today: DayKey) {
  const key = placeKey(place)
  const cached = readCache(key)
  const plan = planFetch(cached, from, to, today, Date.now())
  if (!plan.history && !plan.recent) {
    target.rain = cached?.days ?? {}
    target.status = 'ready'
    return
  }
  try {
    const [history, recent] = await Promise.all([
      plan.history ? client.history(place, plan.history.from, plan.history.to) : undefined,
      plan.recent ? client.recentAndForecast(place, 3) : undefined,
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
    target.status = cached ? 'ready' : 'error'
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
