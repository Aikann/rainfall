import { describe, expect, it } from 'vitest'
import { roundMm, sumMm } from './amounts'
import {
  addDays,
  addMonths,
  dayKeyOf,
  daysInMonth,
  daysOfMonth,
  parseDayKey,
  parseMonthKey,
  startOfDayMs,
  toLocalIso,
  HOUR_MS,
  isEvening,
} from './time'

describe('test environment', () => {
  it('runs in the Europe/Paris time zone (UTC+1 in winter, UTC+2 in summer)', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Paris')
    expect(new Date('2026-01-15T12:00:00Z').getTimezoneOffset()).toBe(-60)
    expect(new Date('2026-07-15T12:00:00Z').getTimezoneOffset()).toBe(-120)
  })
})

describe('local calendar days', () => {
  it('a day key is the local date of an instant, not the UTC one', () => {
    expect(dayKeyOf('2026-06-30T23:30:00Z')).toBe('2026-07-01')
    expect(dayKeyOf('2026-07-01T00:00:00+02:00')).toBe('2026-07-01')
    expect(dayKeyOf('2026-06-30T23:59:59+02:00')).toBe('2026-06-30')
  })

  it('stored datetimes carry the local offset', () => {
    expect(toLocalIso(new Date(2026, 0, 15, 8, 5, 9))).toBe('2026-01-15T08:05:09+01:00')
    expect(toLocalIso(new Date(2026, 6, 15, 8, 0))).toBe('2026-07-15T08:00:00+02:00')
  })

  it('a stored datetime reads back as the same instant', () => {
    const instant = Date.UTC(2026, 9, 25, 0, 30)
    expect(Date.parse(toLocalIso(instant))).toBe(instant)
  })

  it('the spring-forward day (last Sunday of March) lasts 23 hours', () => {
    expect(startOfDayMs('2026-03-30') - startOfDayMs('2026-03-29')).toBe(23 * HOUR_MS)
  })

  it('the fall-back day (last Sunday of October) lasts 25 hours', () => {
    expect(startOfDayMs('2026-10-26') - startOfDayMs('2026-10-25')).toBe(25 * HOUR_MS)
  })

  it('adding days crosses month, year and DST boundaries by calendar day', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
  })

  it('months have the right number of days, February included', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2026-04')).toBe(30)
    expect(daysOfMonth('2026-12').at(-1)).toBe('2026-12-31')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
  })

  it('malformed day and month keys are rejected', () => {
    expect(() => parseDayKey('2026-1-5')).toThrow(RangeError)
    expect(() => parseMonthKey('2026')).toThrow(RangeError)
  })
})

describe('amounts', () => {
  it('sums at 0.1 mm precision, so 0.1 + 0.2 is 0.3 and 0.3 + 0.7 is 1', () => {
    expect(sumMm([0.1, 0.2])).toBe(0.3)
    expect(sumMm([0.3, 0.7])).toBe(1)
    expect(sumMm([])).toBe(0)
  })

  it('rounds to 0.1 mm', () => {
    expect(roundMm(1.04)).toBe(1)
    expect(roundMm(1.06)).toBe(1.1)
  })
})

describe('evening', () => {
  it('starts at 18:00 local time and lasts until midnight', () => {
    expect(isEvening(new Date('2026-12-17T17:59:59+01:00'))).toBe(false)
    expect(isEvening(new Date('2026-12-17T18:00:00+01:00'))).toBe(true)
    expect(isEvening(new Date('2026-12-17T23:59:59+01:00'))).toBe(true)
    expect(isEvening(new Date('2026-12-18T00:00:00+01:00'))).toBe(false)
    expect(isEvening(new Date('2026-12-18T08:00:00+01:00'))).toBe(false)
  })

  it('follows the local hour, not the UTC one', () => {
    // 16:30 UTC is 18:30 in Paris in summer.
    expect(isEvening(new Date('2026-07-15T16:30:00Z'))).toBe(true)
  })
})
