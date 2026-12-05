import { describe, expect, it } from 'vitest'
import type { DayEntry } from './stats'
import {
  compareWithEstimate,
  daysBetween,
  monthlyTotals,
  placeKey,
  rainRatio,
  samePlace,
  totalBetween,
  uniquePlaces,
  withPlace,
} from './weather'

const entry = (day: string, amountMm: number | null): DayEntry => ({
  day,
  amountMm,
  status: amountMm === null ? 'unknown' : amountMm >= 1 ? 'rainy' : 'dry',
  inMultiDay: false,
})

describe('Open-Meteo estimates', () => {
  it('recognises the same town despite tiny coordinate differences', () => {
    expect(placeKey({ latitude: 48.39029, longitude: -4.48628 })).toBe('48.390,-4.486')
    expect(
      samePlace(
        { latitude: 48.39029, longitude: -4.48628 },
        { latitude: 48.3901, longitude: -4.4861 },
      ),
    ).toBe(true)
  })

  it('keeps each town once', () => {
    const brest = { name: 'Brest', latitude: 48.39, longitude: -4.49 }
    const lyon = { name: 'Lyon', latitude: 45.75, longitude: 4.85 }
    expect(uniquePlaces([brest, lyon, { ...brest, latitude: 48.3901 }])).toEqual([brest, lyon])
    expect(withPlace([brest], lyon)).toEqual([brest, lyon])
    expect(withPlace([brest, lyon], { ...brest, name: 'Brest (bis)' })).toEqual([brest, lyon])
  })

  it('lists the days of a range, across months', () => {
    expect(daysBetween('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ])
  })

  it('adds up the known days only', () => {
    const rain = { '2026-12-01': 1.5, '2026-12-02': 0, '2026-12-04': 3.25 }
    expect(totalBetween(rain, '2026-12-01', '2026-12-05')).toEqual({ totalMm: 4.8, knownDays: 3 })
    expect(totalBetween(rain, '2026-11-01', '2026-11-30')).toEqual({ totalMm: null, knownDays: 0 })
  })

  it('totals each month of a year, up to a given day', () => {
    const rain = { '2026-01-31': 2, '2026-02-01': 1, '2026-02-15': 4, '2026-03-02': 9 }
    const totals = monthlyTotals(rain, 2026, '2026-03-01')
    expect(totals.slice(0, 4)).toEqual([2, 5, null, null])
  })

  it('compares the gauge with the estimate on days known on both sides', () => {
    const days = [entry('2026-12-01', 4), entry('2026-12-02', null), entry('2026-12-03', 0)]
    const rain = { '2026-12-01': 3.2, '2026-12-02': 8, '2026-12-03': 0.4 }
    expect(compareWithEstimate(days, rain)).toEqual({
      days: 2,
      gaugeMm: 4,
      estimateMm: 3.6,
      differenceMm: 0.4,
    })
    expect(compareWithEstimate([entry('2026-12-02', null)], rain)).toBeNull()
  })

  it('leaves out the days of a multi-day reading', () => {
    const inMultiDay: DayEntry = { ...entry('2026-12-01', null), inMultiDay: true }
    expect(compareWithEstimate([inMultiDay], { '2026-12-01': 5 })).toBeNull()
  })

  it('gives a ratio only when it means something', () => {
    expect(rainRatio(1142, 712)).toBe(1.6)
    expect(rainRatio(10, 0.5)).toBeNull()
    expect(rainRatio(null, 12)).toBeNull()
  })
})
