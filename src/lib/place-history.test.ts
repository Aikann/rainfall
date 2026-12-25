import { describe, expect, it } from 'vitest'
import {
  addressPeriod,
  clampPeriod,
  finishedDays,
  fromArchive,
  isKnown,
  monthChoices,
  periodBounds,
  periodDays,
  periodFigures,
  periodTitle,
  shiftPeriod,
  switchedPeriod,
  yearChoices,
} from './place-history'

const TODAY = '2026-11-20'

describe('periods of a town’s history', () => {
  it('go from 1940 to the current month or year', () => {
    expect(periodBounds('year', TODAY)).toEqual({ first: '1940', last: '2026' })
    expect(periodBounds('month', TODAY)).toEqual({ first: '1940-01', last: '2026-11' })
    expect(clampPeriod('year', undefined, TODAY)).toBe('2026')
    expect(clampPeriod('year', '1900', TODAY)).toBe('1940')
    expect(clampPeriod('year', '2030', TODAY)).toBe('2026')
    expect(clampPeriod('month', '2026-12', TODAY)).toBe('2026-11')
    expect(clampPeriod('month', '1985-02', TODAY)).toBe('1985-02')
  })

  it('open on the previous period when nothing of the current one is over', () => {
    expect(clampPeriod('year', undefined, '2027-01-01')).toBe('2026')
    expect(clampPeriod('month', undefined, '2026-12-01')).toBe('2026-11')
    expect(clampPeriod('year', '2027', '2027-01-01')).toBe('2027')
    expect(addressPeriod('year', '2026', '2027-01-01')).toBeUndefined()
    expect(addressPeriod('year', '2027', '2027-01-01')).toBe('2027')
    expect(addressPeriod('month', '2026-11', TODAY)).toBeUndefined()
    expect(addressPeriod('month', '1985-02', TODAY)).toBe('1985-02')
  })

  it('move by month or by year', () => {
    expect(shiftPeriod('month', '1985-01', -1)).toBe('1984-12')
    expect(shiftPeriod('month', '1985-12', 1)).toBe('1986-01')
    expect(shiftPeriod('year', '1985', 1)).toBe('1986')
  })

  it('keep the year when the view changes', () => {
    expect(switchedPeriod('month', '1985-02', TODAY)).toBe('1985')
    expect(switchedPeriod('year', '1985', TODAY)).toBe('1985-12')
    expect(switchedPeriod('year', '2026', TODAY)).toBe('2026-11')
  })

  it('stop at yesterday, today not being over', () => {
    expect(periodDays('month', '2024-02')).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(finishedDays('year', '1985', TODAY)).toEqual({ from: '1985-01-01', to: '1985-12-31' })
    expect(finishedDays('month', '2026-11', TODAY)).toEqual({
      from: '2026-11-01',
      to: '2026-11-19',
    })
    expect(finishedDays('month', '2026-11', '2026-11-01')).toBeNull()
    expect(finishedDays('year', '2026', '2026-01-01')).toBeNull()
  })

  it('come from the archive before 2022', () => {
    expect(fromArchive('2021-12')).toBe(true)
    expect(fromArchive('1940')).toBe(true)
    expect(fromArchive('2022')).toBe(false)
  })

  it('offer every year since 1940 and the months up to now', () => {
    const years = yearChoices(TODAY)
    expect(years[0]).toBe(2026)
    expect(years.at(-1)).toBe(1940)
    expect(years).toHaveLength(87)
    expect(monthChoices(1985, TODAY)).toHaveLength(12)
    expect(monthChoices(2026, TODAY)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('have French titles', () => {
    expect(periodTitle('month', '2024-02')).toBe('Février 2024')
    expect(periodTitle('year', '1985')).toBe('1985')
  })
})

describe('figures of a period', () => {
  it('give each day of a month, nothing drawn after yesterday', () => {
    const rain = { '2026-11-01': 3, '2026-11-02': 0.1, '2026-11-04': 5.5, '2026-11-20': 9 }
    const figures = periodFigures(
      'month',
      '2026-11',
      rain,
      finishedDays('month', '2026-11', TODAY),
      1,
    )
    expect(figures.values).toHaveLength(30)
    expect(figures.values.slice(0, 4)).toEqual([3, 0.1, null, 5.5])
    expect(figures.values[18]).toBeNull()
    expect(figures.values[19]).toBe('future')
    expect(figures.totalMm).toBe(8.6)
    expect(figures.rainyDays).toBe(2)
    expect(figures.wettest).toEqual({ index: 3, mm: 5.5 })
  })

  it('give each month of a year, the months to come left empty', () => {
    const rain = { '2026-01-10': 4, '2026-01-11': 2, '2026-03-01': 7, '2026-11-19': 1 }
    const figures = periodFigures('year', '2026', rain, finishedDays('year', '2026', TODAY), 1)
    expect(figures.values).toEqual([
      6,
      null,
      7,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      1,
      'future',
    ])
    expect(figures.totalMm).toBe(14)
    expect(figures.rainyDays).toBe(4)
    expect(figures.wettest).toEqual({ index: 2, mm: 7 })
  })

  it('have nothing before the first finished day, and no wettest when all dry', () => {
    const empty = periodFigures('month', '2026-11', {}, null, 1)
    expect(empty.values.every((v) => v === 'future')).toBe(true)
    expect(empty.totalMm).toBeNull()
    expect(empty.wettest).toBeNull()
    const dry = periodFigures(
      'month',
      '1985-02',
      { '1985-02-01': 0 },
      finishedDays('month', '1985-02', TODAY),
      1,
    )
    expect(dry.totalMm).toBe(0)
    expect(dry.wettest).toBeNull()
  })

  it('know whether every finished day has a value', () => {
    expect(
      isKnown({ '2026-11-01': 0, '2026-11-02': 1 }, { from: '2026-11-01', to: '2026-11-02' }),
    ).toBe(true)
    expect(isKnown({ '2026-11-01': 0 }, { from: '2026-11-01', to: '2026-11-02' })).toBe(false)
    expect(isKnown({}, null)).toBe(true)
  })
})
