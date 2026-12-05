/**
 * Open-Meteo estimates (pure): daily rain of a place by calendar day, and how
 * it compares with the gauge. Open-Meteo estimates rain from weather models;
 * it does not measure it.
 */
import { roundMm, sumMm } from './amounts'
import type { DayEntry } from './stats'
import { addDays, daysInMonth, monthKey } from './time'
import type { DayKey, Place } from './types'

/** Estimated rain per calendar day (`YYYY-MM-DD` → mm). A missing day is unknown. */
export type DailyRain = Readonly<Record<DayKey, number>>

/** Same town, same key: coordinates rounded to about 100 m. */
export function placeKey(place: Pick<Place, 'latitude' | 'longitude'>): string {
  return `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)}`
}

export function samePlace(a: Place, b: Place): boolean {
  return placeKey(a) === placeKey(b)
}

/** The places without repeats (same town, see `samePlace`): the first one is kept. */
export function uniquePlaces(places: readonly Place[]): Place[] {
  const seen = new Set<string>()
  return places.filter((p) => {
    const key = placeKey(p)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** `places` with `place` added at the end, unless the same town is already there. */
export function withPlace(places: readonly Place[], place: Place): Place[] {
  return uniquePlaces([...places, place])
}

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: DayKey, to: DayKey): DayKey[] {
  const days: DayKey[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

export type RainTotal = {
  /** Sum of the known days; `null` when no day is known. */
  totalMm: number | null
  /** Days with an estimate. */
  knownDays: number
}

/** Total estimate from `from` to `to` (both included). */
export function totalBetween(rain: DailyRain, from: DayKey, to: DayKey): RainTotal {
  const known = daysBetween(from, to).flatMap((day) => (day in rain ? [rain[day]] : []))
  return { totalMm: known.length > 0 ? roundMm(sumMm(known)) : null, knownDays: known.length }
}

/** Estimate of each month of `year` (index 0 = January), up to `until`; `null` when unknown. */
export function monthlyTotals(rain: DailyRain, year: number, until: DayKey): (number | null)[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = monthKey(year, i + 1)
    const first = `${month}-01`
    if (first > until) return null
    const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`
    return totalBetween(rain, first, last < until ? last : until).totalMm
  })
}

/**
 * The gauge against Open-Meteo, on the days where both are known day by day
 * (days in a multi-day reading or without reading are left out, so the
 * comparison stays fair).
 */
export type GaugeComparison = {
  days: number
  gaugeMm: number
  estimateMm: number
  /** Gauge minus estimate. */
  differenceMm: number
}

export function compareWithEstimate(
  days: readonly DayEntry[],
  rain: DailyRain,
): GaugeComparison | null {
  const both = days.filter((d) => d.amountMm !== null && d.day in rain)
  if (both.length === 0) return null
  const gaugeMm = roundMm(sumMm(both.map((d) => d.amountMm ?? 0)))
  const estimateMm = roundMm(sumMm(both.map((d) => rain[d.day])))
  return { days: both.length, gaugeMm, estimateMm, differenceMm: roundMm(gaugeMm - estimateMm) }
}

/** How many times more it rained in `a` than in `b` (e.g. 1.6); `null` when not meaningful. */
export function rainRatio(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b < 1 || a < 0) return null
  return Math.round((a / b) * 10) / 10
}
