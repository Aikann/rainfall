/**
 * Statistics (domain rules 7–8): month and year summaries, comparisons.
 *
 * Missing data is never treated as 0: totals are `null` when nothing is known
 * about a period, and unknown days have no daily amount.
 */
import { sumMm } from './amounts'
import { buildDayRecords, dailyAmountMm, dayOverlaps, dayStatus, majorityDay } from './attribution'
import type { DayRecord } from './attribution'
import { activeReadings, durationMs, isMultiDay } from './intervals'
import {
  addDays,
  dayKey,
  daysInMonth,
  daysOfMonth,
  monthKey,
  monthOfDay,
  parseDayKey,
  parseMonthKey,
  startOfDayMs,
  toMs,
} from './time'
import type { DayKey, DayStatus, Interval, MonthKey, Reading } from './types'

/**
 * Rule 7: the month a reading counts in. A non-multi-day reading counts in
 * the month of its attributed day; a multi-day reading in the month holding
 * most of its interval (ties → the earlier month). Year totals follow the
 * month, so that a year total is always the sum of its month totals.
 */
export function assignedMonth(interval: Interval): MonthKey {
  if (!isMultiDay(interval)) return monthOfDay(majorityDay(interval))
  const perMonth = new Map<MonthKey, number>()
  for (const o of dayOverlaps(interval)) {
    const month = monthOfDay(o.day)
    perMonth.set(month, (perMonth.get(month) ?? 0) + o.overlapMs)
  }
  let best: MonthKey | undefined
  for (const [month, ms] of perMonth) {
    if (best === undefined || ms > perMonth.get(best)!) best = month
  }
  return best ?? monthOfDay(majorityDay(interval))
}

/** One day in a month's daily series. */
export type DayEntry = {
  day: DayKey
  status: DayStatus
  /** Attributed total; 0 for days only known dry; `null` when unknown. */
  amountMm: number | null
  /** Covered by a multi-day reading with rain: the day had a reading, its own amount is unknown. */
  inMultiDay: boolean
}

/** A multi-day reading, shown apart from the daily series. */
export type MultiDayEntry = { readingId: string; start: string; end: string; amountMm: number }

export type MonthSummary = {
  month: MonthKey
  /** All readings counting in the month, multi-day ones included; `null` when nothing is known. */
  totalMm: number | null
  /** Every day of the month, in order. */
  days: DayEntry[]
  /** Multi-day readings counting in the month (their rain is not in `days`). */
  multiDayReadings: MultiDayEntry[]
  rainyDays: number
  dryDays: number
  unknownDays: number
  /** Day with the highest attributed amount (ties → earlier day); `null` if no day had rain. */
  wettestDay: { day: DayKey; amountMm: number } | null
}

export type MonthTotal = {
  month: MonthKey
  totalMm: number | null
  rainyDays: number
  unknownDays: number
}

export type YearSummary = {
  year: number
  /** Sum of the month totals; `null` when nothing is known about the year. */
  totalMm: number | null
  /** The twelve months, in order. */
  months: MonthTotal[]
  rainyDays: number
  /** Month with the highest total (ties → earlier month); `null` if no month had rain. */
  wettestMonth: { month: MonthKey; totalMm: number } | null
}

/** Figures of a period for comparisons; both `null` when nothing is known about it. */
export type PeriodFigures = {
  from: DayKey
  to: DayKey
  totalMm: number | null
  rainyDays: number | null
}

export type Comparison = {
  current: PeriodFigures
  previous: PeriodFigures
  /** `current − previous`, `null` unless both totals are known. */
  differenceMm: number | null
}

type Context = { active: Reading[]; records: Map<DayKey, DayRecord>; thresholdMm: number }

function context(readings: readonly Reading[], thresholdMm: number): Context {
  return { active: activeReadings(readings), records: buildDayRecords(readings), thresholdMm }
}

function daysBetween(from: DayKey, to: DayKey): DayKey[] {
  const days: DayKey[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

/** Totals a period: `null` figures when no reading counts in it and none of its days is known. */
function figures(ctx: Context, from: DayKey, to: DayKey, counted: Reading[]): PeriodFigures {
  const statuses = daysBetween(from, to).map((d) => dayStatus(ctx.records.get(d), ctx.thresholdMm))
  const known = counted.length > 0 || statuses.some((s) => s !== 'unknown')
  return {
    from,
    to,
    totalMm: known ? sumMm(counted.map((r) => r.amountMm)) : null,
    rainyDays: known ? statuses.filter((s) => s === 'rainy').length : null,
  }
}

function summarize(ctx: Context, month: MonthKey): MonthSummary {
  const days = daysOfMonth(month).map((day): DayEntry => {
    const record = ctx.records.get(day)
    return {
      day,
      status: dayStatus(record, ctx.thresholdMm),
      amountMm: dailyAmountMm(record, ctx.thresholdMm),
      inMultiDay: record?.coveredByRainyMultiDay ?? false,
    }
  })
  const counted = ctx.active.filter((r) => assignedMonth(r) === month)
  const { totalMm } = figures(ctx, days[0].day, days[days.length - 1].day, counted)
  let wettestDay: MonthSummary['wettestDay'] = null
  for (const { day, amountMm } of days) {
    if (amountMm !== null && amountMm > 0 && (!wettestDay || amountMm > wettestDay.amountMm)) {
      wettestDay = { day, amountMm }
    }
  }
  const count = (status: DayStatus) => days.filter((d) => d.status === status).length
  return {
    month,
    totalMm,
    days,
    multiDayReadings: counted
      .filter((r) => isMultiDay(r))
      .sort((a, b) => toMs(a.start) - toMs(b.start))
      .map((r) => ({ readingId: r.id, start: r.start, end: r.end, amountMm: r.amountMm })),
    rainyDays: count('rainy'),
    dryDays: count('dry'),
    unknownDays: count('unknown'),
    wettestDay,
  }
}

/** Month view: total, daily series, multi-day readings, rainy days and wettest day. */
export function summarizeMonth(
  readings: readonly Reading[],
  month: MonthKey,
  thresholdMm: number,
): MonthSummary {
  return summarize(context(readings, thresholdMm), month)
}

/** Year view: total, month totals, rainy days and wettest month. */
export function summarizeYear(
  readings: readonly Reading[],
  year: number,
  thresholdMm: number,
): YearSummary {
  const ctx = context(readings, thresholdMm)
  const months = Array.from({ length: 12 }, (_, i): MonthTotal => {
    const s = summarize(ctx, monthKey(year, i + 1))
    return {
      month: s.month,
      totalMm: s.totalMm,
      rainyDays: s.rainyDays,
      unknownDays: s.unknownDays,
    }
  })
  const knownTotals = months.flatMap((m) => (m.totalMm === null ? [] : [m.totalMm]))
  let wettestMonth: YearSummary['wettestMonth'] = null
  for (const { month, totalMm } of months) {
    if (totalMm !== null && totalMm > 0 && (!wettestMonth || totalMm > wettestMonth.totalMm)) {
      wettestMonth = { month, totalMm }
    }
  }
  return {
    year,
    totalMm: knownTotals.length > 0 ? sumMm(knownTotals) : null,
    months,
    rainyDays: months.reduce((n, m) => n + m.rainyDays, 0),
    wettestMonth,
  }
}

function difference(current: PeriodFigures, previous: PeriodFigures): number | null {
  if (current.totalMm === null || previous.totalMm === null) return null
  return sumMm([current.totalMm, -previous.totalMm])
}

function monthFigures(ctx: Context, month: MonthKey): PeriodFigures {
  const days = daysOfMonth(month)
  const counted = ctx.active.filter((r) => assignedMonth(r) === month)
  return figures(ctx, days[0], days[days.length - 1], counted)
}

/** Rule 8, month view: this month compared with the same month of the previous year. */
export function compareMonthWithPreviousYear(
  readings: readonly Reading[],
  month: MonthKey,
  thresholdMm: number,
): Comparison {
  const ctx = context(readings, thresholdMm)
  const { year, month: m } = parseMonthKey(month)
  const current = monthFigures(ctx, month)
  const previous = monthFigures(ctx, monthKey(year - 1, m))
  return { current, previous, differenceMm: difference(current, previous) }
}

/**
 * Figures from the first day of `firstMonth` to `date` included. Readings
 * counting in earlier months of the span count fully. In the month of `date`,
 * a non-multi-day reading counts if its day is on or before `date`; a
 * multi-day reading if `date` is the last day of the month, or else if at
 * least half of its interval lies before the end of `date` (ties → the
 * earlier period).
 */
function toDateFigures(ctx: Context, firstMonth: MonthKey, date: DayKey): PeriodFigures {
  const { day } = parseDayKey(date)
  const month = monthOfDay(date)
  const endOfMonth = day === daysInMonth(month)
  const cutoff = startOfDayMs(addDays(date, 1))
  const counted = ctx.active.filter((r) => {
    const assigned = assignedMonth(r)
    if (assigned < firstMonth || assigned > month) return false
    if (assigned < month || endOfMonth) return true
    if (!isMultiDay(r)) return majorityDay(r) <= date
    return 2 * (Math.min(toMs(r.end), cutoff) - toMs(r.start)) >= durationMs(r)
  })
  return figures(ctx, `${firstMonth}-01`, date, counted)
}

/** The same calendar date a year earlier; 29 February maps to 28 February. */
function sameDateLastYear(date: DayKey): DayKey {
  const { year, month, day } = parseDayKey(date)
  return dayKey(year - 1, month, Math.min(day, daysInMonth(monthKey(year - 1, month))))
}

/**
 * Rule 8, current month: from the 1st of the month of `date` to `date`,
 * compared with the same days of the previous year (so a month in progress
 * is not compared with a whole month).
 */
export function compareMonthToDate(
  readings: readonly Reading[],
  date: DayKey,
  thresholdMm: number,
): Comparison {
  const ctx = context(readings, thresholdMm)
  const previousDate = sameDateLastYear(date)
  const current = toDateFigures(ctx, monthOfDay(date), date)
  const previous = toDateFigures(ctx, monthOfDay(previousDate), previousDate)
  return { current, previous, differenceMm: difference(current, previous) }
}

/**
 * Rule 8, year view: 1 January → `date` compared with the same span of the
 * previous year. 29 February maps to 28 February in a non-leap year.
 */
export function compareYearToDate(
  readings: readonly Reading[],
  date: DayKey,
  thresholdMm: number,
): Comparison {
  const ctx = context(readings, thresholdMm)
  const previousDate = sameDateLastYear(date)
  const current = toDateFigures(ctx, `${parseDayKey(date).year}-01`, date)
  const previous = toDateFigures(ctx, `${parseDayKey(previousDate).year}-01`, previousDate)
  return { current, previous, differenceMm: difference(current, previous) }
}

/**
 * Rule 8: the last day a period "to date" runs to. Today's rain is usually
 * read tomorrow morning, so today counts only once its status is known;
 * otherwise the comparison stops at yesterday (never comparing an empty
 * today with a full day of the previous year).
 */
export function lastDayWithData(
  readings: readonly Reading[],
  today: DayKey,
  thresholdMm: number,
): DayKey {
  const status = dayStatus(buildDayRecords(readings).get(today), thresholdMm)
  return status === 'unknown' ? addDays(today, -1) : today
}
