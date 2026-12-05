import { describe, expect, it } from 'vitest'
import {
  attributedDay,
  buildDayRecords,
  coveredDays,
  dailyAmountMm,
  dayOverlaps,
  dayStatus,
} from './attribution'
import { createReading, splitRainSinceYesterday } from './intervals'
import { HOUR_MS } from './time'
import { dailyReadings, date, draft, reading } from './test-fixtures'
import type { Reading } from './types'

const THRESHOLD = 1

function statusOf(readings: Reading[], day: string, threshold = THRESHOLD) {
  return dayStatus(buildDayRecords(readings).get(day), threshold)
}

function amountOf(readings: Reading[], day: string, threshold = THRESHOLD) {
  return dailyAmountMm(buildDayRecords(readings).get(day), threshold)
}

describe('rule 5 — a reading belongs to the day holding most of its interval', () => {
  it('a reading from 8 am to 8 am counts for the day before (Météo-France convention)', () => {
    expect(attributedDay(draft('2026-04-06 08:00', '2026-04-07 08:00'))).toBe('2026-04-06')
  })

  it('a reading from 8 pm to 8 pm counts for the day it ends', () => {
    expect(attributedDay(draft('2026-04-06 20:00', '2026-04-07 20:00'))).toBe('2026-04-07')
  })

  it('a tie goes to the earlier day (noon to noon)', () => {
    expect(attributedDay(draft('2026-04-06 12:00', '2026-04-07 12:00'))).toBe('2026-04-06')
  })

  it('a tie goes to the earlier day (one minute each side of midnight)', () => {
    expect(attributedDay(draft('2026-04-06 23:59', '2026-04-07 00:01'))).toBe('2026-04-06')
  })

  it('a reading within one day belongs to that day', () => {
    expect(attributedDay(draft('2026-04-06 09:00', '2026-04-06 18:00'))).toBe('2026-04-06')
  })

  it('a reading ending exactly at midnight belongs to the day before midnight', () => {
    expect(attributedDay(draft('2026-04-06 00:00', '2026-04-07 00:00'))).toBe('2026-04-06')
    expect(attributedDay(draft('2026-04-06 22:00', '2026-04-07 00:00'))).toBe('2026-04-06')
  })

  it('a reading starting exactly at midnight counts that day from its first minute', () => {
    expect(attributedDay(draft('2026-04-07 00:00', '2026-04-07 23:00'))).toBe('2026-04-07')
    expect(attributedDay(draft('2026-04-07 00:00', '2026-04-08 08:00'))).toBe('2026-04-07')
  })

  it('a reading crossing New Year counts for the year holding most of it', () => {
    expect(attributedDay(draft('2026-12-31 08:00', '2027-01-01 08:00'))).toBe('2026-12-31')
    expect(attributedDay(draft('2026-12-31 20:00', '2027-01-01 20:00'))).toBe('2027-01-01')
  })

  it('a reading of exactly 36 h is still attributed to a day', () => {
    expect(attributedDay(draft('2026-04-06 08:00', '2026-04-07 20:00'))).toBe('2026-04-07')
  })

  it('a multi-day reading belongs to no single day', () => {
    expect(attributedDay(draft('2026-04-06 08:00', '2026-04-07 20:01'))).toBeUndefined()
  })

  it('spring-forward: the missing hour does not count (6.5 h before midnight beats 6 h after)', () => {
    // 28 March 17:30 → 29 March 07:00: 7 h on the clock after midnight, but 02:00–03:00 does not exist.
    const overlaps = dayOverlaps(draft('2026-03-28 17:30', '2026-03-29 07:00'))
    expect(overlaps.map((o) => o.overlapMs / HOUR_MS)).toEqual([6.5, 6])
    expect(attributedDay(draft('2026-03-28 17:30', '2026-03-29 07:00'))).toBe('2026-03-28')
  })

  it('fall-back: the repeated hour counts twice (6 h after midnight beats 5.5 h before)', () => {
    // 24 October 18:30 → 25 October 05:00: 5 h on the clock after midnight, but 02:00–03:00 happens twice.
    const overlaps = dayOverlaps(draft('2026-10-24 18:30', '2026-10-25 05:00'))
    expect(overlaps.map((o) => o.overlapMs / HOUR_MS)).toEqual([5.5, 6])
    expect(attributedDay(draft('2026-10-24 18:30', '2026-10-25 05:00'))).toBe('2026-10-25')
  })

  it('daily 8 am readings across both DST changes each land on their own day', () => {
    const spring = dailyReadings('2026-03-27', [1, 2, 3, 4])
    expect(spring.map(attributedDay)).toEqual([
      '2026-03-27',
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
    ])
    const autumn = dailyReadings('2026-10-23', [1, 2, 3, 4])
    expect(autumn.map(attributedDay)).toEqual([
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
      '2026-10-26',
    ])
  })

  it('days have their real length: 23 h in spring, 25 h in autumn', () => {
    const spring = dayOverlaps(draft('2026-03-28 12:00', '2026-03-30 12:00'))
    expect(spring.map((o) => o.dayLengthMs / HOUR_MS)).toEqual([24, 23, 24])
    const autumn = dayOverlaps(draft('2026-10-24 12:00', '2026-10-26 12:00'))
    expect(autumn.map((o) => o.dayLengthMs / HOUR_MS)).toEqual([24, 25, 24])
  })
})

describe('rule 6 — the days a multi-day reading stands for', () => {
  it('Saturday 8 am → Tuesday 8 am stands for Saturday, Sunday and Monday', () => {
    expect(coveredDays(draft('2026-04-04 08:00', '2026-04-07 08:00'))).toEqual([
      '2026-04-04',
      '2026-04-05',
      '2026-04-06',
    ])
  })

  it('Saturday 8 pm → Tuesday 8 pm stands for Sunday, Monday and Tuesday', () => {
    expect(coveredDays(draft('2026-04-04 20:00', '2026-04-07 20:00'))).toEqual([
      '2026-04-05',
      '2026-04-06',
      '2026-04-07',
    ])
  })

  it('noon to noon: the first half day counts, the last one does not (ties → earlier day)', () => {
    expect(coveredDays(draft('2026-04-04 12:00', '2026-04-07 12:00'))).toEqual([
      '2026-04-04',
      '2026-04-05',
      '2026-04-06',
    ])
  })

  it('midnight to midnight covers exactly the whole days', () => {
    expect(coveredDays(draft('2026-04-04 00:00', '2026-04-07 00:00'))).toEqual([
      '2026-04-04',
      '2026-04-05',
      '2026-04-06',
    ])
  })

  it('spring-forward: 11.5 h is half of the 23 h day, so the first day counts', () => {
    expect(coveredDays(draft('2026-03-29 12:30', '2026-04-01 08:00'))[0]).toBe('2026-03-29')
  })

  it('fall-back: 12 h is less than half of the 25 h day, so the first day does not count', () => {
    expect(coveredDays(draft('2026-10-25 12:00', '2026-10-28 08:00'))[0]).toBe('2026-10-26')
  })
})

describe('rule 6 — day status', () => {
  it('a day with no reading is unknown, never dry', () => {
    expect(statusOf([], '2026-04-06')).toBe('unknown')
    expect(amountOf([], '2026-04-06')).toBeNull()
  })

  it('a day with exactly the threshold (1 mm) is rainy', () => {
    expect(statusOf(dailyReadings('2026-04-06', [1]), '2026-04-06')).toBe('rainy')
  })

  it('a day just below the threshold (0.9 mm) is dry', () => {
    expect(statusOf(dailyReadings('2026-04-06', [0.9]), '2026-04-06')).toBe('dry')
  })

  it('a day with 0 mm is dry', () => {
    const readings = dailyReadings('2026-04-06', [0])
    expect(statusOf(readings, '2026-04-06')).toBe('dry')
    expect(amountOf(readings, '2026-04-06')).toBe(0)
  })

  it('the threshold is configurable', () => {
    const readings = dailyReadings('2026-04-06', [1.5])
    expect(statusOf(readings, '2026-04-06', 2)).toBe('dry')
    expect(statusOf(readings, '2026-04-06', 0.5)).toBe('rainy')
  })

  it('several readings on one day add up (0.3 mm + 0.7 mm make a rainy day)', () => {
    const readings = [
      reading('2026-04-06 08:00', '2026-04-06 14:00', 0.3),
      reading('2026-04-06 14:00', '2026-04-07 08:00', 0.7),
    ]
    expect(amountOf(readings, '2026-04-06')).toBe(1)
    expect(statusOf(readings, '2026-04-06')).toBe('rainy')
  })

  it('deleted readings are ignored', () => {
    const readings = [reading('2026-04-06 08:00', '2026-04-07 08:00', 5, { deleted: true })]
    expect(statusOf(readings, '2026-04-06')).toBe('unknown')
  })

  it('a declared-dry reading makes its day dry', () => {
    const readings = [reading('2026-04-06 08:00', '2026-04-07 08:00', 0, { kind: 'declared-dry' })]
    expect(statusOf(readings, '2026-04-06')).toBe('dry')
  })

  it('a 0 mm multi-day reading makes all its days dry', () => {
    const readings = [reading('2026-04-04 08:00', '2026-04-07 08:00', 0)]
    expect(['2026-04-04', '2026-04-05', '2026-04-06'].map((d) => statusOf(readings, d))).toEqual([
      'dry',
      'dry',
      'dry',
    ])
    expect(amountOf(readings, '2026-04-05')).toBe(0)
  })

  it('the day a 0 mm multi-day reading ends on (8 am) is left to the next reading', () => {
    const readings = [reading('2026-04-04 08:00', '2026-04-07 08:00', 0)]
    expect(statusOf(readings, '2026-04-07')).toBe('unknown')
    const next = [...readings, reading('2026-04-07 08:00', '2026-04-08 08:00', 3)]
    expect(statusOf(next, '2026-04-07')).toBe('rainy')
  })

  it('days only covered by a multi-day reading with rain are unknown and have no amount', () => {
    const readings = [reading('2026-04-04 08:00', '2026-04-07 08:00', 12)]
    for (const day of ['2026-04-04', '2026-04-05', '2026-04-06']) {
      expect(statusOf(readings, day)).toBe('unknown')
      expect(amountOf(readings, day)).toBeNull()
    }
  })

  it('a day covered by a multi-day reading with rain stays unknown despite a small reading of its own', () => {
    const readings = [
      reading('2026-04-04 20:00', '2026-04-07 20:00', 12),
      reading('2026-04-07 20:00', '2026-04-07 22:00', 0.2),
    ]
    expect(statusOf(readings, '2026-04-07')).toBe('unknown')
  })

  it('such a day is rainy when its own readings already reach the threshold', () => {
    const readings = [
      reading('2026-04-04 20:00', '2026-04-07 20:00', 12),
      reading('2026-04-07 20:00', '2026-04-07 22:00', 4),
    ]
    expect(statusOf(readings, '2026-04-07')).toBe('rainy')
    expect(amountOf(readings, '2026-04-07')).toBe(4)
  })

  it('after a "rain only since yesterday" split, earlier days are dry and yesterday gets the rain', () => {
    const now = date('2026-04-08 08:00')
    const readings = splitRainSinceYesterday(draft('2026-04-05 08:00', '2026-04-08 08:00', 6)).map(
      (d, i) => createReading(d, { id: `split${i}`, now }),
    )
    expect(statusOf(readings, '2026-04-05')).toBe('dry')
    expect(statusOf(readings, '2026-04-06')).toBe('dry')
    expect(statusOf(readings, '2026-04-07')).toBe('rainy')
    expect(amountOf(readings, '2026-04-07')).toBe(6)
  })
})
