/**
 * Daily rain of a town before 2022, from the Open-Meteo archive (ERA5
 * reanalysis, since 1940), for the town's history. The more precise
 * estimates of the rest of the app only start in 2022 (`placeRain`).
 *
 * A whole year is fetched at once (about 10 KB), so moving from month to
 * month stays instant. Kept in memory only: old years are looked at now and
 * then, and fetched again in a fraction of a second.
 */
import { untrack } from 'svelte'
import { clock } from '../clock.svelte'
import { dayKey, placeKey, type DailyRain, type Place } from '../domain'
import {
  createWeatherClient,
  WeatherError,
  type ArchiveDailyClient,
  type WeatherErrorKind,
} from './open-meteo'

export class ArchiveRain {
  status = $state<'loading' | 'ready' | 'error'>('loading')
  error = $state<WeatherErrorKind>()
  rain = $state<DailyRain>({})
}

/** Years kept in memory; the oldest looked at are forgotten beyond that. */
const MAX_YEARS = 30
/**
 * After a failure, ask again at the next look (the clock ticks every minute
 * and when the app comes back), but not sooner than this.
 */
export const ARCHIVE_RETRY_MS = 30_000

type Entry = { request: ArchiveRain; fetching: boolean; failedAt?: number }

let client: ArchiveDailyClient = createWeatherClient()
// Plain cache, read only outside reactive code: no need for SvelteMap.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const entries = new Map<string, Entry>()

/** Tests swap the network for a fake (and forget what was loaded). */
export function setArchiveClient(next: ArchiveDailyClient): void {
  client = next
  entries.clear()
}

/**
 * The daily rain of `place` in `year` (a year before 2022). Call it from a
 * `$derived`: the same place and year return the same object.
 */
export function archiveRain(place: Place, year: number): ArchiveRain {
  // Reactive: the clock ticks every minute, so a failure is retried.
  const now = clock.now.getTime()
  const id = `${placeKey(place)}|${year}`
  let entry = entries.get(id)
  if (entry) {
    // Most recently looked at last, so the oldest is forgotten first.
    entries.delete(id)
    entries.set(id, entry)
  } else {
    // Not a dependency of the caller: the request changes on its own.
    entry = { request: untrack(() => new ArchiveRain()), fetching: false }
    entries.set(id, entry)
    for (const old of entries.keys()) {
      if (entries.size <= MAX_YEARS) break
      entries.delete(old)
    }
  }
  const { request, fetching, failedAt } = entry
  const known = untrack(() => request.status === 'ready')
  const waiting = failedAt !== undefined && now - failedAt < ARCHIVE_RETRY_MS
  if (!known && !fetching && !waiting) {
    entry.fetching = true
    const target = entry
    // Started after the current update: changing state in a $derived is not allowed.
    queueMicrotask(() => void load(target, place, year))
  }
  return request
}

async function load(entry: Entry, place: Place, year: number) {
  const target = entry.request
  // A new try after a failure shows as loading, not as the old error.
  if (target.status === 'error') target.status = 'loading'
  try {
    const rain = await client.archiveDaily(place, dayKey(year, 1, 1), dayKey(year, 12, 31))
    target.rain = rain
    target.status = 'ready'
    target.error = undefined
    entry.failedAt = undefined
  } catch (error) {
    target.error = error instanceof WeatherError ? error.kind : 'server'
    target.status = 'error'
    entry.failedAt = clock.now.getTime()
  } finally {
    entry.fetching = false
  }
}
