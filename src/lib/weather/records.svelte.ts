/**
 * Yearly totals since 1940 of a town, for its « Depuis 1940 » card. Fetched
 * only when the town's page opens (the answer is about 570 KB), then kept in
 * localStorage: just the totals, a few kilobytes. Past years never change,
 * so the totals are fetched again only once another year has ended.
 */
import { untrack } from 'svelte'
import { clock } from '../clock.svelte'
import { dayKeyOf, parseDayKey, placeKey, type DayKey, type Place, type YearTotal } from '../domain'
import {
  createWeatherClient,
  WeatherError,
  type ArchiveWeatherClient,
  type WeatherErrorKind,
} from './open-meteo'

export class PlaceRecords {
  /** `loading` only while nothing is known yet: kept totals show at once. */
  status: 'loading' | 'ready' | 'error'
  error = $state<WeatherErrorKind>()
  /** Complete years only, oldest first. */
  years: YearTotal[]

  constructor(known?: Stored) {
    this.status = $state(known ? 'ready' : 'loading')
    this.years = $state(known?.years ?? [])
  }
}

const STORAGE_PREFIX = 'rainfall-records:'
/** After a failure, wait this long before asking again (not every clock tick). */
export const RECORDS_RETRY_MS = 15 * 60 * 1000

/** What one fetch brought back. */
type Stored = {
  /** The last year asked for (31 December of that year). */
  through: number
  fetchedOn: DayKey
  years: YearTotal[]
}

type Entry = {
  request: PlaceRecords
  known?: Stored
  /** A fetch is under way: never two at once for the same place. */
  fetching: boolean
  failedAt?: number
}

let client: ArchiveWeatherClient = createWeatherClient()
// Plain cache, read only outside reactive code: no need for SvelteMap.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const entries = new Map<string, Entry>()

/** Tests swap the network for a fake (and forget what was loaded). */
export function setRecordsClient(next: ArchiveWeatherClient): void {
  client = next
  entries.clear()
}

/**
 * The yearly totals of `place`, up to last year (the current one is not
 * over). Call it from a `$derived`: the same place returns the same object.
 */
export function placeRecords(place: Place): PlaceRecords {
  // Reactive: the clock ticks every minute and when the app comes back.
  const now = clock.now.getTime()
  const today = dayKeyOf(clock.now)
  const lastYear = parseDayKey(today).year - 1
  const key = placeKey(place)
  let entry = entries.get(key)
  if (!entry) {
    const known = readStored(key)
    // Not a dependency of the caller: the request changes on its own.
    const request = untrack(() => new PlaceRecords(known))
    entry = { request, known, fetching: false }
    entries.set(key, entry)
  }
  const waiting = entry.failedAt !== undefined && now - entry.failedAt < RECORDS_RETRY_MS
  if (!entry.fetching && !waiting && !upToDate(entry.known, lastYear, today)) {
    entry.fetching = true
    const target = entry
    // Started after the current update: changing state in a $derived is not allowed.
    queueMicrotask(() => void load(target, key, place, lastYear, today))
  }
  return entry.request
}

/**
 * Covers last year. In early January, last year's final days may not be
 * archived yet (the year is then left out): asked again the next day.
 */
function upToDate(known: Stored | undefined, lastYear: number, today: DayKey): boolean {
  if (!known || known.through < lastYear) return false
  // Past mid-January, a year still incomplete in the archive stays out: not asked daily all year.
  if (today > `${lastYear + 1}-01-15`) return true
  return known.years.some((y) => y.year === lastYear) || known.fetchedOn === today
}

async function load(entry: Entry, key: string, place: Place, lastYear: number, today: DayKey) {
  const target = entry.request
  try {
    const years = await client.yearTotals(place, lastYear)
    entry.known = { through: lastYear, fetchedOn: today, years }
    entry.failedAt = undefined
    writeStored(key, entry.known)
    target.years = years
    target.status = 'ready'
    target.error = undefined
  } catch (error) {
    target.error = error instanceof WeatherError ? error.kind : 'server'
    // Totals kept from an earlier visit stay on screen.
    if (target.status !== 'ready') target.status = 'error'
    entry.failedAt = clock.now.getTime()
  } finally {
    entry.fetching = false
  }
}

function readStored(key: string): Stored | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key)
    if (!raw) return undefined
    const stored = JSON.parse(raw) as Stored
    const valid =
      typeof stored.through === 'number' &&
      typeof stored.fetchedOn === 'string' &&
      Array.isArray(stored.years) &&
      stored.years.every((y) => typeof y.year === 'number' && typeof y.totalMm === 'number')
    return valid ? stored : undefined
  } catch {
    return undefined
  }
}

function writeStored(key: string, stored: Stored): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(stored))
  } catch {
    // Storage full or unavailable: kept in memory, fetched again next visit.
  }
}
