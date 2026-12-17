/**
 * Calendar helpers in the device's local time zone.
 *
 * Days are built with `new Date(year, monthIndex, day)` (local midnight), so
 * day lengths follow daylight saving time: 23 h in spring, 25 h in autumn.
 */
import type { DayKey, MonthKey } from './types'

export const HOUR_MS = 60 * 60 * 1000

/** Local hour from which the home screen says good evening instead of good morning. */
export const EVENING_HOUR = 18

/** Whether an instant falls in the evening (from 18:00 to midnight, local time). */
export function isEvening(instant: Date | number): boolean {
  return new Date(instant).getHours() >= EVENING_HOUR
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/
const MONTH_KEY = /^(\d{4})-(\d{2})$/

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** Milliseconds since the epoch of an ISO datetime; `NaN` when invalid. */
export function toMs(iso: string): number {
  return Date.parse(iso)
}

/** Formats an instant as a local ISO datetime with its UTC offset, e.g. `2026-03-29T03:00:00+02:00`. */
export function toLocalIso(instant: Date | number): string {
  const d = new Date(instant)
  const offset = -d.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  return (
    `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

/** The local calendar day of an instant. */
export function dayKeyOf(instant: Date | number | string): DayKey {
  const d = new Date(typeof instant === 'string' ? toMs(instant) : instant)
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Splits a day key into its numeric parts (month 1–12). Throws on a malformed key. */
export function parseDayKey(day: DayKey): { year: number; month: number; day: number } {
  const m = DAY_KEY.exec(day)
  if (!m) throw new RangeError(`Invalid day key: ${day}`)
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

/** Splits a month key into its numeric parts (month 1–12). Throws on a malformed key. */
export function parseMonthKey(month: MonthKey): { year: number; month: number } {
  const m = MONTH_KEY.exec(month)
  if (!m) throw new RangeError(`Invalid month key: ${month}`)
  return { year: Number(m[1]), month: Number(m[2]) }
}

/** Builds a day key from numeric parts; out-of-range parts roll over (`2026-01-32` → `2026-02-01`). */
export function dayKey(year: number, month: number, day: number): DayKey {
  return dayKeyOf(new Date(year, month - 1, day))
}

/** Builds a month key from numeric parts; out-of-range months roll over. */
export function monthKey(year: number, month: number): MonthKey {
  const d = new Date(year, month - 1, 1)
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}`
}

/** The month a day belongs to. */
export function monthOfDay(day: DayKey): MonthKey {
  return day.slice(0, 7)
}

/** Local midnight at the start of a day, in epoch milliseconds. */
export function startOfDayMs(day: DayKey): number {
  const { year, month, day: d } = parseDayKey(day)
  return new Date(year, month - 1, d).getTime()
}

/** Adds (or subtracts) calendar days. */
export function addDays(day: DayKey, days: number): DayKey {
  const { year, month, day: d } = parseDayKey(day)
  return dayKey(year, month, d + days)
}

/** Adds (or subtracts) calendar months. */
export function addMonths(month: MonthKey, months: number): MonthKey {
  const { year, month: m } = parseMonthKey(month)
  return monthKey(year, m + months)
}

/** Local midnight at the start of a month, in epoch milliseconds. */
export function startOfMonthMs(month: MonthKey): number {
  const { year, month: m } = parseMonthKey(month)
  return new Date(year, m - 1, 1).getTime()
}

/** Number of days in a month (28–31). */
export function daysInMonth(month: MonthKey): number {
  const { year, month: m } = parseMonthKey(month)
  return new Date(year, m, 0).getDate()
}

/** Every day of a month, in order. */
export function daysOfMonth(month: MonthKey): DayKey[] {
  const { year, month: m } = parseMonthKey(month)
  return Array.from({ length: daysInMonth(month) }, (_, i) => dayKey(year, m, i + 1))
}
