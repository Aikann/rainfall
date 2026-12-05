/** Helpers for the domain tests (not part of the public API). */
import { createReading } from './intervals'
import { toLocalIso } from './time'
import type { Reading, ReadingDraft } from './types'

/** A local wall-clock time (`2026-03-29 08:00`) as a `Date`. */
export function date(local: string): Date {
  return new Date(Date.parse(local.replace(' ', 'T')))
}

/** A local wall-clock time (`2026-03-29 08:00`) as a stored ISO datetime with offset. */
export function at(local: string): string {
  return toLocalIso(date(local))
}

/** A measured draft between two local wall-clock times. */
export function draft(
  start: string,
  end: string,
  amountMm = 0,
  extra: Partial<ReadingDraft> = {},
): ReadingDraft {
  return { start: at(start), end: at(end), amountMm, kind: 'measured', snow: false, ...extra }
}

let nextId = 1

/** A stored reading between two local wall-clock times. */
export function reading(
  start: string,
  end: string,
  amountMm = 0,
  extra: Partial<Reading> = {},
): Reading {
  const r = createReading(draft(start, end, amountMm), {
    id: `r${nextId++}`,
    now: date('2026-01-01 00:00'),
  })
  return { ...r, ...extra }
}

/**
 * Consecutive daily readings at a fixed local hour, one per amount, the first
 * one starting on `firstDay` (`YYYY-MM-DD`).
 */
export function dailyReadings(firstDay: string, amounts: number[], hour = 8): Reading[] {
  const [y, m, d] = firstDay.split('-').map(Number)
  return amounts.map((mm, i) => {
    const start = new Date(y, m - 1, d + i, hour)
    const end = new Date(y, m - 1, d + i + 1, hour)
    return {
      ...reading('2000-01-01 00:00', '2000-01-02 00:00', mm),
      start: toLocalIso(start),
      end: toLocalIso(end),
    }
  })
}
