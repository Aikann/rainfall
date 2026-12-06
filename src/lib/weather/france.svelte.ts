/**
 * Rain estimates for a fixed list of reference towns across France, for the
 * « France » anecdotes (« parmi 40 grandes villes de France… »). Open-Meteo
 * cannot rank all of France; a fixed, well-spread list is honest and cheap
 * (one multi-location request a day, cached).
 *
 * The request covers 1 December of the year before yesterday's to
 * yesterday: this year to date, this month and the last 7 days on any day
 * (on 1 January, yesterday's year is the whole past year). Past days do not
 * change, so a result ending yesterday is final until tomorrow. Only the
 * latest result is kept in localStorage (about 100 KB).
 */
import { untrack } from 'svelte'
import { clock } from '../clock.svelte'
import {
  addDays,
  dayKey,
  dayKeyOf,
  daysBetween,
  parseDayKey,
  type DailyRain,
  type DayKey,
  type Place,
} from '../domain'
import { createWeatherClient, HISTORY_START, type ManyPlacesWeatherClient } from './open-meteo'
import { REFERENCE_TOWNS } from './reference-towns'

/** Number of reference towns, as said in the sentences. */
export const REFERENCE_TOWN_COUNT = 40

export type ReferenceTownRain = { place: Place; rain: DailyRain }

export class FranceRain {
  /** `ready` only when every town covers the requested days. */
  status = $state<'loading' | 'ready' | 'error'>('loading')
  towns = $state<ReferenceTownRain[]>([])
}

const STORAGE_KEY = 'rainfall-france'

/** What one fetch brought back: every town's estimates from `from` to `to`. */
type Snapshot = { fetchedOn: DayKey; from: DayKey; to: DayKey; rain: DailyRain[] }

/** Stored compactly: per town, one value (null if unknown) per day from `from`. */
type Stored = {
  fetchedOn: DayKey
  from: DayKey
  to: DayKey
  towns: string[]
  mm: (number | null)[][]
}

let client: ManyPlacesWeatherClient = createWeatherClient()

type Entry = { request: FranceRain; failedAt?: number }

/** After a failure, wait this long before asking again (not every clock tick). */
export const FRANCE_RETRY_MS = 15 * 60 * 1000
/**
 * Before this hour, yesterday's last hours may not be archived yet: a fetch
 * then would be kept, slightly low, for the whole day. Wait instead.
 */
export const FRANCE_FIRST_HOUR = 6
// Plain caches, read only outside reactive code: no need for SvelteMap.
/** Today's requests, by period. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const requests = new Map<string, Entry>()
let requestsDay: DayKey | undefined
/** The latest result, once read from storage or fetched. */
let latest: Snapshot | undefined
/** The fetch under way: never two at once. */
let inflight: Promise<void> | undefined

/** Tests swap the network for a fake (and forget what was loaded). */
export function setFranceClient(next: ManyPlacesWeatherClient): void {
  client = next
  requests.clear()
  requestsDay = undefined
  latest = undefined
  inflight = undefined
}

/**
 * Estimates of every reference town from `from` to `to` (past days only:
 * `to` at most yesterday). Call it from a `$derived`: the same request
 * returns the same object.
 */
export function franceRain(from: DayKey, to: DayKey): FranceRain {
  // Reactive: the clock ticks every minute and when the app comes back.
  const today = dayKeyOf(clock.now)
  if (today !== requestsDay) {
    requests.clear()
    requestsDay = today
  }
  const now = clock.now
  const known = snapshot()
  const early = now.getHours() < FRANCE_FIRST_HOUR && !covers(known, from, to)
  // A separate request before the first hour: the one after it fetches.
  const id = `${from}|${to}${early ? '|early' : ''}`
  const entry = requests.get(id)
  if (entry && (entry.failedAt === undefined || now.getTime() - entry.failedAt < FRANCE_RETRY_MS))
    return entry.request

  // Not a dependency of the caller: the request changes on its own.
  const request = untrack(() => new FranceRain())
  const next: Entry = { request }
  requests.set(id, next)
  if (early || from > to || from < HISTORY_START || to >= today) {
    request.status = 'error'
    return request
  }
  if (covers(known, from, to)) {
    fill(request, known, from, to)
    return request
  }
  // Started after the current update: changing state in a $derived is not allowed.
  queueMicrotask(() => void load(next, from, to, today))
  return request
}

async function load(entry: Entry, from: DayKey, to: DayKey, today: DayKey): Promise<void> {
  try {
    const known = await ensure(from, to, today)
    if (covers(known, from, to)) fill(entry.request, known, from, to)
    else entry.request.status = 'error'
  } catch {
    entry.request.status = 'error'
    // Asked again later rather than kept until tomorrow (nor every minute).
    entry.failedAt = clock.now.getTime()
  }
}

/** The latest result, fetched first if it cannot answer `from`–`to`. */
async function ensure(from: DayKey, to: DayKey, today: DayKey): Promise<Snapshot | undefined> {
  // A failure fails every request waiting for it: no retry loop.
  while (inflight) await inflight
  const known = snapshot()
  if (covers(known, from, to) || fetchedToday(known, from, to, today)) return known
  const end = addDays(today, -1)
  const start = [from, dayKey(parseDayKey(end).year - 1, 12, 1)].sort()[0]!
  const range = { from: start < HISTORY_START ? HISTORY_START : start, to: end }
  inflight = fetchAll(range.from, range.to, today).finally(() => {
    inflight = undefined
  })
  await inflight
  return snapshot()
}

async function fetchAll(from: DayKey, to: DayKey, today: DayKey): Promise<void> {
  const rain = await client.historyOfPlaces(REFERENCE_TOWNS, from, to)
  latest = { fetchedOn: today, from, to, rain }
  writeStored(latest)
}

function snapshot(): Snapshot | undefined {
  latest ??= readStored()
  return latest
}

/** Every town knows every day from `from` to `to`. */
function covers(known: Snapshot | undefined, from: DayKey, to: DayKey): known is Snapshot {
  if (!known || known.from > from || known.to < to) return false
  if (known.rain.length !== REFERENCE_TOWNS.length) return false
  const days = daysBetween(from, to)
  return known.rain.every((rain) => days.every((day) => rain[day] !== undefined))
}

/** Fetched today for these days already, with some unknown: final until tomorrow. */
function fetchedToday(known: Snapshot | undefined, from: DayKey, to: DayKey, today: DayKey) {
  return !!known && known.fetchedOn === today && known.from <= from && to <= known.to
}

function fill(request: FranceRain, known: Snapshot, from: DayKey, to: DayKey): void {
  const days = daysBetween(from, to)
  request.towns = REFERENCE_TOWNS.map((place, i) => ({
    place,
    rain: Object.fromEntries(days.map((day) => [day, known.rain[i]![day]!])),
  }))
  request.status = 'ready'
}

function readStored(): Snapshot | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return undefined
    const stored = JSON.parse(raw) as Stored
    // Another list of towns (an older version of the app): useless.
    if (stored.towns.join('|') !== REFERENCE_TOWNS.map((t) => t.name).join('|')) return undefined
    const days = daysBetween(stored.from, stored.to)
    const rain = stored.mm.map((values) => {
      const town: Record<DayKey, number> = {}
      days.forEach((day, i) => {
        const mm = values[i]
        if (typeof mm === 'number') town[day] = mm
      })
      return town
    })
    return { fetchedOn: stored.fetchedOn, from: stored.from, to: stored.to, rain }
  } catch {
    return undefined
  }
}

function writeStored(known: Snapshot): void {
  const days = daysBetween(known.from, known.to)
  const stored: Stored = {
    fetchedOn: known.fetchedOn,
    from: known.from,
    to: known.to,
    towns: REFERENCE_TOWNS.map((t) => t.name),
    mm: known.rain.map((rain) => days.map((day) => rain[day] ?? null)),
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // Storage full or unavailable: kept in memory, fetched again next visit.
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Nothing to free.
    }
  }
}
