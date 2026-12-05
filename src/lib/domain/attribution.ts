/**
 * Day attribution and day status (domain rules 5–6), in local time.
 */
import { sumMm } from './amounts'
import { activeReadings, isMultiDay } from './intervals'
import { addDays, dayKeyOf, startOfDayMs, toMs } from './time'
import type { DayKey, DayStatus, Interval, Reading } from './types'

/** How much of a calendar day an interval covers. */
export type DayOverlap = {
  day: DayKey
  /** Covered time within the day, in ms. */
  overlapMs: number
  /** Length of the day in ms: 24 h, or 23 h / 25 h on DST change days. */
  dayLengthMs: number
}

/** The calendar days an interval covers for a positive time, in order. */
export function dayOverlaps(interval: Interval): DayOverlap[] {
  const start = toMs(interval.start)
  const end = toMs(interval.end)
  const result: DayOverlap[] = []
  if (!(end > start)) return result
  for (let day = dayKeyOf(start); startOfDayMs(day) < end; day = addDays(day, 1)) {
    const dayStart = startOfDayMs(day)
    const dayEnd = startOfDayMs(addDays(day, 1))
    const overlapMs = Math.min(end, dayEnd) - Math.max(start, dayStart)
    if (overlapMs > 0) result.push({ day, overlapMs, dayLengthMs: dayEnd - dayStart })
  }
  return result
}

/**
 * The calendar day holding most of an interval (ties → the earlier day),
 * whatever its length. An empty interval belongs to the day of its start.
 */
export function majorityDay(interval: Interval): DayKey {
  let best: DayOverlap | undefined
  for (const o of dayOverlaps(interval)) {
    if (!best || o.overlapMs > best.overlapMs) best = o
  }
  return best?.day ?? dayKeyOf(interval.start)
}

/**
 * Rule 5 (Météo-France convention): a non-multi-day reading belongs to the
 * calendar day holding most of its interval, ties → the earlier day; e.g. a
 * reading from 8 am to 8 am counts for the first day. Multi-day readings have
 * no day: returns `undefined`.
 */
export function attributedDay(interval: Interval): DayKey | undefined {
  return isMultiDay(interval) ? undefined : majorityDay(interval)
}

/**
 * The days a multi-day interval stands for: the days that daily readings at
 * the same hour would have been attributed to. Every fully covered day
 * counts; the first day counts when the interval holds at least half of it
 * and the last day when it holds more than half of it (ties → earlier day).
 * E.g. Saturday 8 am → Tuesday 8 am covers Saturday, Sunday and Monday;
 * Tuesday belongs to the reading that starts at 8 am on Tuesday.
 */
export function coveredDays(interval: Interval): DayKey[] {
  const overlaps = dayOverlaps(interval)
  if (overlaps.length <= 1) return overlaps.map((o) => o.day)
  const last = overlaps.length - 1
  return overlaps
    .filter((o, i) => {
      if (i === 0) return o.overlapMs * 2 >= o.dayLengthMs
      if (i === last) return o.overlapMs * 2 > o.dayLengthMs
      return true
    })
    .map((o) => o.day)
}

/** What is known about one calendar day. */
export type DayRecord = {
  day: DayKey
  /** Non-multi-day readings attributed to the day (rule 5). */
  readings: Reading[]
  /** Sum of those readings, in mm. */
  attributedMm: number
  /** The day is covered by a multi-day reading of 0 mm: it is known dry. */
  coveredByDryMultiDay: boolean
  /** The day is covered by a multi-day reading with rain: its own amount is unknown. */
  coveredByRainyMultiDay: boolean
}

/**
 * Indexes non-deleted readings by calendar day. Only days with at least one
 * attributed reading or covered by a multi-day reading appear.
 */
export function buildDayRecords(readings: readonly Reading[]): Map<DayKey, DayRecord> {
  const records = new Map<DayKey, DayRecord>()
  const recordOf = (day: DayKey): DayRecord => {
    let record = records.get(day)
    if (!record) {
      record = {
        day,
        readings: [],
        attributedMm: 0,
        coveredByDryMultiDay: false,
        coveredByRainyMultiDay: false,
      }
      records.set(day, record)
    }
    return record
  }
  for (const reading of activeReadings(readings)) {
    const day = attributedDay(reading)
    if (day !== undefined) {
      recordOf(day).readings.push(reading)
    } else {
      for (const covered of coveredDays(reading)) {
        if (reading.amountMm > 0) recordOf(covered).coveredByRainyMultiDay = true
        else recordOf(covered).coveredByDryMultiDay = true
      }
    }
  }
  for (const record of records.values()) {
    record.attributedMm = sumMm(record.readings.map((r) => r.amountMm))
  }
  return records
}

/**
 * Rule 6: the status of a day.
 * - `rainy` when the attributed readings total at least the threshold (a
 *   lower bound is enough, even if a multi-day reading also covers the day);
 * - otherwise `unknown` when a multi-day reading with rain covers the day
 *   (some of its rain may belong to the day) or when nothing is known;
 * - otherwise `dry`: attributed readings below the threshold (including
 *   `declared-dry` ones) or covered by a 0 mm multi-day reading.
 */
export function dayStatus(record: DayRecord | undefined, thresholdMm: number): DayStatus {
  if (!record) return 'unknown'
  if (record.readings.length > 0 && record.attributedMm >= thresholdMm) return 'rainy'
  if (record.coveredByRainyMultiDay) return 'unknown'
  if (record.readings.length > 0 || record.coveredByDryMultiDay) return 'dry'
  return 'unknown'
}

/**
 * The daily value shown in charts: the attributed total, 0 for a day known dry
 * only through a 0 mm multi-day reading, `null` when the day is unknown.
 * Multi-day readings with rain are never spread over days.
 */
export function dailyAmountMm(record: DayRecord | undefined, thresholdMm: number): number | null {
  if (dayStatus(record, thresholdMm) === 'unknown' || !record) return null
  return record.attributedMm
}
