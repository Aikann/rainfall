/**
 * What is already known about a place's rain, and what still has to be
 * fetched. Pure: the storage and the network are elsewhere.
 *
 * Past days, once fetched, do not change. The last few days and the forecast
 * are fetched again when older than an hour.
 */
import { addDays, type DailyRain, type DayKey } from '../domain'
import { HISTORY_START } from './open-meteo'

/** Days before today served by the forecast API together with the forecast. */
export const RECENT_DAYS = 3
export const RECENT_MAX_AGE_MS = 60 * 60_000

export type Span = { from: DayKey; to: DayKey }

export type CachedRain = {
  days: Record<DayKey, number>
  /** Spans of past days already fetched (both ends included), in order. */
  covered?: Span[]
  /** When the recent days and the forecast were fetched, and for which day. */
  recent?: { at: number; today: DayKey }
}

export type FetchPlan = {
  /** Past days to fetch from the historical API. */
  history?: { from: DayKey; to: DayKey }
  /** Fetch the last days, today and the forecast. */
  recent: boolean
}

/** What to fetch to know `from`–`to` (the forecast included when `to` is after today). */
export function planFetch(
  cached: CachedRain | undefined,
  from: DayKey,
  to: DayKey,
  today: DayKey,
  now: number,
): FetchPlan {
  const recentStart = addDays(today, -RECENT_DAYS)
  const recent =
    to >= recentStart &&
    !(cached?.recent && cached.recent.today === today && now - cached.recent.at < RECENT_MAX_AGE_MS)

  // Older days come from the archive; the recent fetch also fills the days
  // since the last archive fetch when it is fresh.
  let start = from < HISTORY_START ? HISTORY_START : from
  let end = to < addDays(recentStart, -1) ? to : addDays(recentStart, -1)
  for (const span of coveredSpans(cached, today)) {
    if (span.from <= start && span.to >= start) start = addDays(span.to, 1)
  }
  for (const span of coveredSpans(cached, today).reverse()) {
    if (span.from <= end && span.to >= end) end = addDays(span.from, -1)
  }
  return { history: start <= end ? { from: start, to: end } : undefined, recent }
}

/** The covered past days, the fresh recent ones included. */
function coveredSpans(cached: CachedRain | undefined, today: DayKey): Span[] {
  const spans = cached?.covered ?? []
  if (!cached?.recent || cached.recent.today !== today) return [...spans]
  return union(spans, { from: addDays(today, -RECENT_DAYS), to: addDays(today, -1) })
}

/** Adds what was fetched to the cache. */
export function mergeFetched(
  cached: CachedRain | undefined,
  fetched: { history?: { from: DayKey; to: DayKey; rain: DailyRain }; recent?: DailyRain },
  today: DayKey,
  now: number,
): CachedRain {
  const next: CachedRain = {
    days: { ...cached?.days },
    covered: cached?.covered,
    recent: cached?.recent,
  }
  if (fetched.history) {
    Object.assign(next.days, fetched.history.rain)
    next.covered = union(next.covered ?? [], fetched.history)
  }
  if (fetched.recent) {
    Object.assign(next.days, fetched.recent)
    next.recent = { at: now, today }
    // Recent past days are final once fetched: extend the coverage when it joins.
    const recentPast = { from: addDays(today, -RECENT_DAYS), to: addDays(today, -1) }
    next.covered = union(next.covered ?? [], recentPast)
  }
  return next
}

/** Adds a span to a sorted list, joining those that touch or overlap. */
function union(spans: readonly Span[], added: Span): Span[] {
  const all = [...spans, { from: added.from, to: added.to }].sort((a, b) =>
    a.from < b.from ? -1 : a.from > b.from ? 1 : 0,
  )
  const merged: Span[] = []
  for (const span of all) {
    const last = merged[merged.length - 1]
    if (last && span.from <= addDays(last.to, 1)) {
      if (span.to > last.to) last.to = span.to
    } else {
      merged.push({ ...span })
    }
  }
  return merged
}
