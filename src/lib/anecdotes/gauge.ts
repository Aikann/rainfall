/**
 * What the anecdotes need from the user's gauge, computed once: the daily
 * series of the last thirteen months and the month summaries.
 */
import {
  addMonths,
  lastDayWithData,
  monthOfDay,
  summarizeMonth,
  type DayEntry,
  type DayKey,
  type MonthSummary,
  type Reading,
} from '../domain'

export type GaugeFacts = {
  today: DayKey
  thresholdMm: number
  /** Last day with data (rule 8): today once its status is known, otherwise yesterday. */
  lastDay: DayKey
  /** Every day from the 1st of the same month last year to the end of this month. */
  days: ReadonlyMap<DayKey, DayEntry>
  thisMonth: MonthSummary
  /** The same month, last year. */
  lastYearMonth: MonthSummary
}

export function gaugeFacts(
  readings: readonly Reading[],
  today: DayKey,
  thresholdMm: number,
): GaugeFacts {
  const month = monthOfDay(today)
  const summaries: MonthSummary[] = []
  for (let m = addMonths(month, -12); m <= month; m = addMonths(m, 1)) {
    summaries.push(summarizeMonth(readings, m, thresholdMm))
  }
  const days = new Map<DayKey, DayEntry>()
  for (const summary of summaries) for (const entry of summary.days) days.set(entry.day, entry)
  return {
    today,
    thresholdMm,
    lastDay: lastDayWithData(readings, today, thresholdMm),
    days,
    thisMonth: summaries[summaries.length - 1],
    lastYearMonth: summaries[0],
  }
}

/** The gauge's days from `from` to `to` (both included), in order. */
export function gaugeDays(gauge: GaugeFacts, from: DayKey, to: DayKey): DayEntry[] {
  return [...gauge.days.values()].filter((d) => d.day >= from && d.day <= to)
}
