import { describe, expect, it } from 'vitest'
import { dayKey } from './time'
import { daysBetween } from './weather'
import { completeYearTotals, daysInYear, yearRecords } from './year-records'

/** Every day of `year`, `mm` each. */
function year(y: number, mm: number): { days: string[]; amounts: (number | null)[] } {
  const days = daysBetween(dayKey(y, 1, 1), dayKey(y, 12, 31))
  return { days, amounts: days.map(() => mm) }
}

function join(...parts: { days: string[]; amounts: (number | null)[] }[]) {
  return {
    days: parts.flatMap((p) => p.days),
    amounts: parts.flatMap((p) => p.amounts),
  }
}

describe('year records', () => {
  it('knows leap years', () => {
    expect(daysInYear(2023)).toBe(365)
    expect(daysInYear(2024)).toBe(366)
    expect(daysInYear(1900)).toBe(365)
    expect(daysInYear(2000)).toBe(366)
  })

  it('totals complete years only, rounded to the millimetre', () => {
    const withNull = year(1941, 2)
    withNull.amounts[100] = null
    const short = year(1942, 2)
    short.days.pop()
    short.amounts.pop()
    const all = join(year(1940, 1.5), withNull, short, year(1943, 0.33))
    expect(completeYearTotals(all.days, all.amounts)).toEqual([
      { year: 1940, totalMm: 549 },
      { year: 1943, totalMm: 120 },
    ])
  })

  it('ignores negative or non-numeric values and malformed days', () => {
    const negative = year(2001, 1)
    negative.amounts[3] = -1
    const all = join(negative, year(2002, 1))
    expect(
      completeYearTotals([...all.days, 'nope', 42], [...all.amounts, 5, 5]).map((t) => t.year),
    ).toEqual([2002])
    expect(completeYearTotals([], [])).toEqual([])
  })

  it('finds the wettest and the driest year, the most recent on a tie', () => {
    expect(yearRecords([])).toBeNull()
    expect(
      yearRecords([
        { year: 1953, totalMm: 586 },
        { year: 1990, totalMm: 1427 },
        { year: 2000, totalMm: 900 },
        { year: 2023, totalMm: 1427 },
        { year: 2010, totalMm: 586 },
      ]),
    ).toEqual({ wettest: { year: 2023, totalMm: 1427 }, driest: { year: 2010, totalMm: 586 } })
    expect(yearRecords([{ year: 1999, totalMm: 800 }])).toEqual({
      wettest: { year: 1999, totalMm: 800 },
      driest: { year: 1999, totalMm: 800 },
    })
  })
})
