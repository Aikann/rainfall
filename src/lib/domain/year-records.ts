/**
 * Wettest and driest years of a place, from daily archive values. Only
 * complete years count: a year with a missing or unknown day is left out.
 */
import { dayKey, parseDayKey } from './time'
import { daysBetween } from './weather'

export type YearTotal = { year: number; totalMm: number }

export type YearRecords = { wettest: YearTotal; driest: YearTotal }

/** The archive starts on 1 January 1940. */
export const ARCHIVE_START_YEAR = 1940

export function daysInYear(year: number): number {
  return daysBetween(dayKey(year, 1, 1), dayKey(year, 12, 31)).length
}

/**
 * Daily values (`null` or anything else than a non-negative number: unknown)
 * → the total of each complete year, oldest first, rounded to the millimetre.
 */
export function completeYearTotals(
  days: readonly unknown[],
  amounts: readonly unknown[],
): YearTotal[] {
  const years = new Map<number, { known: Set<string>; sum: number; broken: boolean }>()
  days.forEach((day, i) => {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return
    const { year } = parseDayKey(day)
    let entry = years.get(year)
    if (!entry) {
      entry = { known: new Set(), sum: 0, broken: false }
      years.set(year, entry)
    }
    const mm = amounts[i]
    if (typeof mm !== 'number' || !Number.isFinite(mm) || mm < 0) entry.broken = true
    else if (!entry.known.has(day)) {
      entry.known.add(day)
      entry.sum += mm
    }
  })
  return [...years]
    .filter(([year, entry]) => !entry.broken && entry.known.size === daysInYear(year))
    .map(([year, entry]) => ({ year, totalMm: Math.round(entry.sum) }))
    .sort((a, b) => a.year - b.year)
}

/** The wettest and the driest year; on a tie, the most recent one. */
export function yearRecords(totals: readonly YearTotal[]): YearRecords | null {
  if (totals.length === 0) return null
  const recentFirst = [...totals].sort((a, b) => b.year - a.year)
  let wettest = recentFirst[0]!
  let driest = recentFirst[0]!
  for (const total of recentFirst) {
    if (total.totalMm > wettest.totalMm) wettest = total
    if (total.totalMm < driest.totalMm) driest = total
  }
  return { wettest, driest }
}
