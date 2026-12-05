import { describe, expect, it } from 'vitest'
import {
  atPlace,
  cardFigures,
  cardRange,
  compareHome,
  detailRange,
  forecastDays,
  formatEstimate,
  gaugeDaysOfYear,
  homeComparison,
  MIN_COMPARED_DAYS,
  lastWeek,
  monthToDate,
  sentenceText,
  shortWeekday,
  yearToDate,
  type HomeComparison,
} from './elsewhere'
import { daysBetween } from './domain'
import { dailyReadings, reading } from './domain/test-fixtures'

const brest = { name: 'Brest', region: 'Finistère', latitude: 48.39, longitude: -4.49 }
const today = '2026-12-05'

describe('« Ailleurs » figures', () => {
  it('a card shows the 7 days before today, yesterday and tomorrow', () => {
    const rain = {
      '2026-11-27': 9, // too old
      '2026-11-28': 1.5,
      '2026-11-30': 2,
      '2026-12-01': 0,
      '2026-12-02': 0.1,
      '2026-12-03': 3.3,
      '2026-12-04': 1.2,
      '2026-12-05': 6, // today: forecast, not in the week
      '2026-12-06': 0.1,
    }
    const card = cardFigures(rain, today)
    expect(card.week.map((d) => d.day)).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ])
    expect(card.week[1]).toEqual({ day: '2026-11-29', mm: null })
    expect(card.weekTotalMm).toBe(8.1)
    expect(card.yesterdayMm).toBe(1.2)
    expect(card.tomorrowMm).toBe(0.1)
  })

  it('knows nothing before anything is loaded', () => {
    const card = cardFigures({}, today)
    expect(card.weekTotalMm).toBeNull()
    expect(card.yesterdayMm).toBeNull()
    expect(card.tomorrowMm).toBeNull()
    expect(lastWeek({}, today)).toHaveLength(7)
  })

  it('the forecast runs from today over six days', () => {
    expect(forecastDays({ '2026-12-05': 2 }, today).map((d) => d.day)).toEqual([
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
    ])
  })

  it('asks Open-Meteo for the days each screen shows', () => {
    expect(cardRange(today)).toEqual({ from: '2026-11-28', to: '2026-12-06' })
    expect(detailRange(today, '2026-12-04')).toEqual({ from: '2026-01-01', to: '2026-12-10' })
    // Early January: the last week starts in December.
    expect(detailRange('2027-01-03', '2027-01-02')).toEqual({
      from: '2026-12-27',
      to: '2027-01-08',
    })
  })

  it('month and year totals only once every day is known', () => {
    const rain = { '2026-12-01': 1, '2026-12-02': 2.5, '2026-12-03': 0 }
    expect(monthToDate(rain, '2026-12-03')).toBe(3.5)
    expect(monthToDate(rain, '2026-12-04')).toBeNull()
    expect(yearToDate(rain, '2026-12-03')).toBeNull()
    expect(yearToDate({ '2026-01-01': 4 }, '2026-01-01')).toBe(4)
  })

  it('shows an estimate in millimetres, or « sec » when it is (almost) dry', () => {
    expect(formatEstimate(12.4)).toBe('12,4 mm')
    expect(formatEstimate(0.2)).toBe('0,2 mm')
    expect(formatEstimate(0.1)).toBe('sec')
    expect(formatEstimate(0)).toBe('sec')
    expect(formatEstimate(null)).toBe('—')
  })

  it('names days in short French', () => {
    expect(shortWeekday('2026-12-06')).toBe('Dim.')
  })
})

describe('comparison with home', () => {
  const figures = (estimateMm: number, gaugeMm: number, extra: Partial<HomeComparison> = {}) => ({
    year: 2026,
    thisYear: true,
    days: 338,
    periodDays: 338,
    gaugeMm,
    estimateMm,
    ...extra,
  })
  const text = (estimate: number, gauge: number, extra: Partial<HomeComparison> = {}) =>
    sentenceText(homeComparison(brest, figures(estimate, gauge, extra)))

  it('says how many times more or less it rained there', () => {
    expect(text(1139, 712)).toBe(
      'Cette année, il est tombé 1,6 fois plus d’eau à Brest que chez vous (712 mm relevés).',
    )
    expect(homeComparison(brest, figures(1139, 712)).strong).toBe('1,6 fois plus')
    expect(text(356, 712)).toBe(
      'Cette année, il est tombé 2 fois moins d’eau à Brest que chez vous (712 mm relevés).',
    )
  })

  it('says « à peu près autant » within 10 %', () => {
    expect(text(750, 712)).toBe(
      'Cette année, il est tombé à peu près autant d’eau à Brest que chez vous (712 mm relevés).',
    )
    expect(text(645, 712)).toContain('à peu près autant')
  })

  it('says on how many days when not every day was read', () => {
    expect(text(240, 120, { days: 212 })).toBe(
      'Sur vos 212 jours relevés cette année, il est tombé 2 fois plus d’eau à Brest que chez vous (120 mm relevés).',
    )
  })

  it('names the year when it is last year (1 January)', () => {
    expect(text(240, 120, { year: 2025, thisYear: false, periodDays: 365, days: 365 })).toMatch(
      /^En 2025, il est tombé 2 fois plus/,
    )
    expect(text(240, 120, { year: 2025, thisYear: false, days: 200 })).toMatch(
      /^Sur vos 200 jours relevés en 2025, /,
    )
  })

  it('gives the figures when a ratio would mean nothing', () => {
    expect(text(120, 0.5)).toBe('Cette année : 120 mm estimés à Brest, 0,5 mm relevés chez vous.')
  })

  it('compares only the days read, against the town on those same days', () => {
    // 1 to 10 December read (1 mm a day); nothing read before.
    const readings = dailyReadings('2026-12-01', Array<number>(10).fill(1))
    const days = gaugeDaysOfYear(readings, '2026-12-10', 1)
    expect(days[0].day).toBe('2026-01-01')
    expect(days.at(-1)?.day).toBe('2026-12-10')
    // The town has 5 mm every day of the year: only the 10 days read count.
    const rain = Object.fromEntries(daysBetween('2026-01-01', '2026-12-10').map((d) => [d, 5]))
    expect(compareHome(days, rain, '2026-12-10', '2026-12-11')).toEqual({
      year: 2026,
      thisYear: true,
      days: 10,
      periodDays: 344,
      gaugeMm: 10,
      estimateMm: 50,
    })
  })

  it('leaves days inside a multi-day reading out', () => {
    const readings = [
      ...dailyReadings('2026-01-01', Array<number>(8).fill(2)),
      reading('2026-01-09 08:00', '2026-01-12 08:00', 9),
    ]
    const days = gaugeDaysOfYear(readings, '2026-01-11', 1)
    const rain = Object.fromEntries(daysBetween('2026-01-01', '2026-01-11').map((d) => [d, 1]))
    expect(compareHome(days, rain, '2026-01-11', '2026-01-12')).toMatchObject({
      days: 8,
      periodDays: 11,
      gaugeMm: 16,
      estimateMm: 8,
    })
  })

  it('stops at `until` and compares last year on 1 January', () => {
    const readings = dailyReadings('2026-12-20', Array<number>(13).fill(1))
    const days = gaugeDaysOfYear(readings, '2026-12-31', 1)
    const rain = Object.fromEntries(daysBetween('2026-12-01', '2027-01-01').map((d) => [d, 2]))
    expect(compareHome(days, rain, '2026-12-31', '2027-01-01')).toMatchObject({
      year: 2026,
      thisYear: false,
      days: 12,
      gaugeMm: 12,
      estimateMm: 24,
    })
  })

  it('needs a week of days known on both sides', () => {
    const readings = dailyReadings('2026-12-01', Array<number>(10).fill(1))
    const days = gaugeDaysOfYear(readings, '2026-12-10', 1)
    const rain = Object.fromEntries(daysBetween('2026-12-04', '2026-12-10').map((d) => [d, 5]))
    expect(compareHome(days, rain, '2026-12-10', '2026-12-11')?.days).toBe(MIN_COMPARED_DAYS)
    expect(compareHome(days, rain, '2026-12-09', '2026-12-10')).toBeNull()
    expect(compareHome([], rain, '2026-12-10', '2026-12-11')).toBeNull()
  })

  it('uses French contractions with the town name', () => {
    expect(atPlace({ name: 'Le Havre', latitude: 49.5, longitude: 0.1 })).toBe('au Havre')
    expect(atPlace({ name: 'Les Sables-d’Olonne', latitude: 46.5, longitude: -1.8 })).toBe(
      'aux Sables-d’Olonne',
    )
    expect(atPlace({ latitude: 46.5, longitude: -1.8 })).toBe('à cet endroit')
  })
})
