/**
 * A town's history: its rain month by month (year view) or day by day (month
 * view), any period from 1940 to now. Pure, for testing: the screen is
 * `screens/elsewhere/PlaceHistory.svelte`.
 *
 * From 2022 the figures are the precise estimates of the rest of the app;
 * before, the coarser Open-Meteo archive (ERA5) is all there is.
 */
import {
  addDays,
  addMonths,
  ARCHIVE_START_YEAR,
  daysBetween,
  daysInMonth,
  monthKey,
  monthlyTotals,
  monthOfDay,
  totalBetween,
  type DailyRain,
  type DayKey,
} from './domain'
import type { HistoryView } from './router'
import { HISTORY_START } from './weather/open-meteo'

export const FIRST_YEAR = ARCHIVE_START_YEAR
/** The first year of the precise estimates: older years come from the archive. */
export const PRECISE_FROM_YEAR = Number(HISTORY_START.slice(0, 4))

/** The first and the last period that can be shown (the current one). */
export function periodBounds(view: HistoryView, today: DayKey): { first: string; last: string } {
  return view === 'month'
    ? { first: monthKey(FIRST_YEAR, 1), last: monthOfDay(today) }
    : { first: String(FIRST_YEAR), last: today.slice(0, 4) }
}

/**
 * The period shown when none is asked for: the current one, or the previous
 * one on its first day (1 January, the 1st of the month), when nothing of the
 * current one is over yet.
 */
export function defaultPeriod(view: HistoryView, today: DayKey): string {
  const { last } = periodBounds(view, today)
  return finishedDays(view, last, today) ? last : shiftPeriod(view, last, -1)
}

/** The period asked for, kept between 1940 and now; absent → `defaultPeriod`. */
export function clampPeriod(view: HistoryView, period: string | undefined, today: DayKey): string {
  const { first, last } = periodBounds(view, today)
  if (!period) return defaultPeriod(view, today)
  if (period > last) return last
  return period < first ? first : period
}

/** The period as written in the address: none for the default one. */
export function addressPeriod(
  view: HistoryView,
  period: string,
  today: DayKey,
): string | undefined {
  const kept = clampPeriod(view, period, today)
  return kept === defaultPeriod(view, today) ? undefined : kept
}

/** The period `delta` months or years away. */
export function shiftPeriod(view: HistoryView, period: string, delta: number): string {
  return view === 'year' ? String(Number(period) + delta) : addMonths(period, delta)
}

/** Switching view keeps the year looked at: November 1985 → 1985 → December 1985. */
export function switchedPeriod(from: HistoryView, period: string, today: DayKey): string {
  if (from === 'month') return period.slice(0, 4)
  return clampPeriod('month', monthKey(Number(period), 12), today)
}

export type DayRange = { from: DayKey; to: DayKey }

/** Every day of the period. */
export function periodDays(view: HistoryView, period: string): DayRange {
  if (view === 'year') return { from: `${period}-01-01`, to: `${period}-12-31` }
  const last = String(daysInMonth(period)).padStart(2, '0')
  return { from: `${period}-01`, to: `${period}-${last}` }
}

/** The finished days of the period (up to yesterday: today is not over); `null` when none. */
export function finishedDays(view: HistoryView, period: string, today: DayKey): DayRange | null {
  const { from, to } = periodDays(view, period)
  const yesterday = addDays(today, -1)
  const end = to < yesterday ? to : yesterday
  return from <= end ? { from, to: end } : null
}

/** Whether the period comes from the archive (before 2022). */
export function fromArchive(period: string): boolean {
  return Number(period.slice(0, 4)) < PRECISE_FROM_YEAR
}

/** A bar's value: mm, `null` (unknown) or `future` (not over yet, nothing drawn). */
export type PeriodValue = number | null | 'future'

export type PeriodFigures = {
  /** One value per month (year view) or per day (month view). */
  values: PeriodValue[]
  /** Total of the known finished days; `null` when none is known. */
  totalMm: number | null
  /** Finished days with at least `threshold` mm. */
  rainyDays: number
  /** The wettest month (index 0 = January) or day (index 0 = the 1st); `null` when all dry. */
  wettest: { index: number; mm: number } | null
}

/**
 * The figures of `period` from the daily rain, up to `range.to` (the last
 * finished day); `range` null: nothing finished yet.
 */
export function periodFigures(
  view: HistoryView,
  period: string,
  rain: DailyRain,
  range: DayRange | null,
  threshold: number,
): PeriodFigures {
  const until = range?.to
  const values: PeriodValue[] =
    view === 'year'
      ? monthlyTotals(rain, Number(period), until ?? '').map((mm, i) =>
          until === undefined || `${monthKey(Number(period), i + 1)}-01` > until ? 'future' : mm,
        )
      : daysBetween(periodDays('month', period).from, periodDays('month', period).to).map((day) =>
          until === undefined || day > until ? 'future' : day in rain ? rain[day] : null,
        )
  const finished = range ? daysBetween(range.from, range.to) : []
  let wettest: PeriodFigures['wettest'] = null
  values.forEach((v, index) => {
    if (typeof v === 'number' && v > 0 && (!wettest || v > wettest.mm)) wettest = { index, mm: v }
  })
  return {
    values,
    totalMm: range ? totalBetween(rain, range.from, range.to).totalMm : null,
    rainyDays: finished.filter((day) => day in rain && rain[day] >= threshold).length,
    wettest,
  }
}

/** Whether every finished day of the period is known. */
export function isKnown(rain: DailyRain, range: DayRange | null): boolean {
  return range === null || daysBetween(range.from, range.to).every((day) => day in rain)
}

/** The years of the year list, most recent first. */
export function yearChoices(today: DayKey): number[] {
  const last = Number(today.slice(0, 4))
  return Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => last - i)
}

/** The months of `year` that can be chosen (1–12; up to now in the current year). */
export function monthChoices(year: number, today: DayKey): number[] {
  const last = Number(today.slice(0, 4)) === year ? Number(today.slice(5, 7)) : 12
  return Array.from({ length: last }, (_, i) => i + 1)
}

/** `janvier` (month 1–12). */
export function monthWord(month: number): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(2000, month - 1, 1))
}

/** `Février 2024` or `1985`: the period's title. */
export function periodTitle(view: HistoryView, period: string): string {
  if (view === 'year') return period
  const word = monthWord(Number(period.slice(5, 7)))
  return `${word.charAt(0).toLocaleUpperCase('fr-FR')}${word.slice(1)} ${period.slice(0, 4)}`
}
