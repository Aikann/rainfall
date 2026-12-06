import { describe, expect, it } from 'vitest'
import { dayKey } from './time'
import { daysBetween } from './weather'
import { completeYearTotals, daysInYear, recentAverage, yearRecords } from './year-records'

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

describe('recentAverage', () => {
  const years = (from: number, to: number, mm: (year: number) => number) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ year: from + i, totalMm: mm(from + i) }))

  it('averages the last ten complete years, rounded to the millimetre', () => {
    const totals = years(1940, 2025, (y) => (y === 2023 ? 1460 : y % 4 === 0 ? 732 : 730))
    expect(recentAverage(totals)).toEqual({ from: 2016, to: 2025, averageMm: 804 })
  })

  it('needs all ten years', () => {
    const totals = years(2016, 2025, () => 800).filter((t) => t.year !== 2019)
    expect(recentAverage(totals)).toBeNull()
    expect(recentAverage(years(2017, 2025, () => 800))).toBeNull()
    expect(recentAverage([])).toBeNull()
  })

  it('ends with the newest year known (last year not yet archived in early January)', () => {
    expect(recentAverage(years(1940, 2024, () => 600))).toEqual({
      from: 2015,
      to: 2024,
      averageMm: 600,
    })
  })
})
