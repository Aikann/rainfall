import { describe, expect, it } from 'vitest'
import { demoReadings } from './demo-data'
import { findOverlappingPairs, isMultiDay, summarizeYear } from './domain'

describe('demo readings', () => {
  const until = new Date(2026, 11, 5, 9, 0)
  const readings = demoReadings(until)

  it('cover last year and this year up to the given date, without overlaps', () => {
    expect(readings[0].start.startsWith('2025-01-01')).toBe(true)
    expect(Date.parse(readings.at(-1)!.end)).toBeLessThanOrEqual(until.getTime())
    expect(findOverlappingPairs(readings)).toEqual([])
  })

  it('look like a real year: rain, dry days, a holiday and some snow', () => {
    const year = summarizeYear(readings, 2025, 1)
    expect(year.totalMm).toBeGreaterThan(300)
    expect(year.totalMm).toBeLessThan(1500)
    expect(year.rainyDays).toBeGreaterThan(60)
    expect(readings.some(isMultiDay)).toBe(true)
    expect(readings.some((r) => r.snow)).toBe(true)
  })

  it('are the same every time', () => {
    expect(demoReadings(until)).toEqual(readings)
  })
})
