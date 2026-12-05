import { describe, expect, it } from 'vitest'
import {
  assignedMonth,
  compareMonthToDate,
  compareMonthWithPreviousYear,
  compareYearToDate,
  lastDayWithData,
  summarizeMonth,
  summarizeYear,
} from './stats'
import { dailyReadings, draft, reading } from './test-fixtures'

const THRESHOLD = 1

describe('rule 7 — the month a reading counts in', () => {
  it('a daily reading counts in the month of its day: 31 January 8 am → 1 February is January', () => {
    expect(assignedMonth(draft('2026-01-31 08:00', '2026-02-01 08:00'))).toBe('2026-01')
  })

  it('31 March 8 pm → 1 April 8 pm is April', () => {
    expect(assignedMonth(draft('2026-03-31 20:00', '2026-04-01 20:00'))).toBe('2026-04')
  })

  it('a multi-day reading counts in the month holding most of its interval', () => {
    expect(assignedMonth(draft('2026-04-28 08:00', '2026-05-02 08:00'))).toBe('2026-04')
    expect(assignedMonth(draft('2026-04-29 20:00', '2026-05-03 08:00'))).toBe('2026-05')
  })

  it('a multi-day reading split evenly between two months counts in the earlier one', () => {
    expect(assignedMonth(draft('2026-04-30 00:00', '2026-05-02 00:00'))).toBe('2026-04')
  })

  it('a multi-day reading across New Year counts in the year holding most of it', () => {
    expect(assignedMonth(draft('2026-12-30 08:00', '2027-01-03 08:00'))).toBe('2027-01')
  })
})

describe('rule 7 — month summary', () => {
  it('with no data the total is unknown (null), not 0, and every day is unknown', () => {
    const s = summarizeMonth([], '2026-04', THRESHOLD)
    expect(s.totalMm).toBeNull()
    expect(s.days).toHaveLength(30)
    expect(s.days.every((d) => d.status === 'unknown' && d.amountMm === null)).toBe(true)
    expect(s).toMatchObject({ rainyDays: 0, dryDays: 0, unknownDays: 30, wettestDay: null })
    expect(s.multiDayReadings).toEqual([])
  })

  it('lists every day of the month, 28 in February and 29 in a leap February', () => {
    expect(summarizeMonth([], '2026-02', THRESHOLD).days).toHaveLength(28)
    expect(summarizeMonth([], '2028-02', THRESHOLD).days.at(-1)?.day).toBe('2028-02-29')
  })

  it('totals the readings of the month and gives each day its amount and status', () => {
    const s = summarizeMonth(dailyReadings('2026-04-01', [2.5, 0, 0.4, 1]), '2026-04', THRESHOLD)
    expect(s.totalMm).toBe(3.9)
    expect(s.days.slice(0, 5)).toEqual([
      { day: '2026-04-01', status: 'rainy', amountMm: 2.5, inMultiDay: false },
      { day: '2026-04-02', status: 'dry', amountMm: 0, inMultiDay: false },
      { day: '2026-04-03', status: 'dry', amountMm: 0.4, inMultiDay: false },
      { day: '2026-04-04', status: 'rainy', amountMm: 1, inMultiDay: false },
      { day: '2026-04-05', status: 'unknown', amountMm: null, inMultiDay: false },
    ])
    expect(s).toMatchObject({ rainyDays: 2, dryDays: 2, unknownDays: 26 })
  })

  it('a reading ending on the 1st at 8 am counts in the previous month', () => {
    const readings = dailyReadings('2026-03-31', [5])
    expect(summarizeMonth(readings, '2026-03', THRESHOLD).totalMm).toBe(5)
    expect(summarizeMonth(readings, '2026-04', THRESHOLD).totalMm).toBeNull()
  })

  it('daily readings across the spring-forward change all count, each on its own day', () => {
    const s = summarizeMonth(dailyReadings('2026-03-27', [1, 2, 3, 4, 5]), '2026-03', THRESHOLD)
    expect(s.totalMm).toBe(15)
    expect(s.days.slice(26).map((d) => d.amountMm)).toEqual([1, 2, 3, 4, 5])
  })

  it('daily readings across the fall-back change all count, each on its own day', () => {
    const s = summarizeMonth(dailyReadings('2026-10-24', [1, 2, 3]), '2026-10', THRESHOLD)
    expect(s.days.slice(23, 26).map((d) => d.amountMm)).toEqual([1, 2, 3])
  })

  it('the wettest day has the highest amount; a tie goes to the earlier day', () => {
    const s = summarizeMonth(dailyReadings('2026-04-01', [2, 7, 3, 7]), '2026-04', THRESHOLD)
    expect(s.wettestDay).toEqual({ day: '2026-04-02', amountMm: 7 })
  })

  it('a month with only dry days has no wettest day', () => {
    const s = summarizeMonth(dailyReadings('2026-04-01', [0, 0]), '2026-04', THRESHOLD)
    expect(s.totalMm).toBe(0)
    expect(s.wettestDay).toBeNull()
  })

  it('a multi-day reading counts in the total but is shown apart from the daily series', () => {
    const multi = reading('2026-04-10 08:00', '2026-04-13 08:00', 12)
    const s = summarizeMonth([...dailyReadings('2026-04-01', [2]), multi], '2026-04', THRESHOLD)
    expect(s.totalMm).toBe(14)
    expect(s.multiDayReadings).toEqual([
      { readingId: multi.id, start: multi.start, end: multi.end, amountMm: 12 },
    ])
    expect(s.days[10]).toEqual({
      day: '2026-04-11',
      status: 'unknown',
      amountMm: null,
      inMultiDay: true,
    })
    expect(s.wettestDay).toEqual({ day: '2026-04-01', amountMm: 2 })
  })

  it('a multi-day reading across two months counts only in the month holding most of it', () => {
    const multi = reading('2026-04-28 08:00', '2026-05-02 08:00', 10)
    expect(summarizeMonth([multi], '2026-04', THRESHOLD).totalMm).toBe(10)
    expect(summarizeMonth([multi], '2026-05', THRESHOLD).totalMm).toBeNull()
    expect(summarizeMonth([multi], '2026-05', THRESHOLD).multiDayReadings).toEqual([])
  })

  it('a month known only through a 0 mm multi-day reading of the previous month totals 0, not null', () => {
    const multi = reading('2026-04-27 08:00', '2026-05-01 20:00', 0)
    const may = summarizeMonth([multi], '2026-05', THRESHOLD)
    expect(may.days[0].status).toBe('dry')
    expect(may.totalMm).toBe(0)
  })

  it('a month only touched by a rainy multi-day reading of another month stays unknown', () => {
    const multi = reading('2026-04-27 08:00', '2026-05-01 20:00', 8)
    expect(summarizeMonth([multi], '2026-05', THRESHOLD).totalMm).toBeNull()
  })

  it('deleted readings are ignored', () => {
    const readings = [
      ...dailyReadings('2026-04-01', [2]),
      reading('2026-04-02 08:00', '2026-04-03 08:00', 9, { deleted: true }),
    ]
    const s = summarizeMonth(readings, '2026-04', THRESHOLD)
    expect(s.totalMm).toBe(2)
    expect(s.days[1].status).toBe('unknown')
  })

  it('totals are exact to 0.1 mm', () => {
    const s = summarizeMonth(dailyReadings('2026-04-01', [0.1, 0.2, 0.4]), '2026-04', THRESHOLD)
    expect(s.totalMm).toBe(0.7)
  })
})

describe('rule 7 — year summary', () => {
  it('with no data the year total and every month total are unknown (null)', () => {
    const s = summarizeYear([], 2026, THRESHOLD)
    expect(s.totalMm).toBeNull()
    expect(s.months).toHaveLength(12)
    expect(s.months.every((m) => m.totalMm === null)).toBe(true)
    expect(s.wettestMonth).toBeNull()
    expect(s.rainyDays).toBe(0)
  })

  it('gives each month its total and sums them, unknown months left out', () => {
    const readings = [
      ...dailyReadings('2026-01-10', [3, 0.5]),
      ...dailyReadings('2026-03-01', [10]),
    ]
    const s = summarizeYear(readings, 2026, THRESHOLD)
    expect(s.months.map((m) => m.totalMm)).toEqual([
      3.5,
      null,
      10,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ])
    expect(s.totalMm).toBe(13.5)
    expect(s.rainyDays).toBe(2)
    expect(s.months[0]).toMatchObject({ month: '2026-01', rainyDays: 1 })
  })

  it('the wettest month has the highest total; a tie goes to the earlier month', () => {
    const readings = [
      ...dailyReadings('2026-02-01', [5]),
      ...dailyReadings('2026-05-01', [8]),
      ...dailyReadings('2026-07-01', [8]),
    ]
    expect(summarizeYear(readings, 2026, THRESHOLD).wettestMonth).toEqual({
      month: '2026-05',
      totalMm: 8,
    })
  })

  it('a multi-day reading across New Year counts in the year holding most of it', () => {
    const multi = reading('2026-12-30 08:00', '2027-01-03 08:00', 20)
    expect(summarizeYear([multi], 2026, THRESHOLD).totalMm).toBeNull()
    expect(summarizeYear([multi], 2027, THRESHOLD).totalMm).toBe(20)
    expect(summarizeYear([multi], 2027, THRESHOLD).months[0].totalMm).toBe(20)
  })

  it('the 31 December 8 am reading belongs to the old year', () => {
    const readings = dailyReadings('2026-12-31', [4])
    expect(summarizeYear(readings, 2026, THRESHOLD).totalMm).toBe(4)
    expect(summarizeYear(readings, 2027, THRESHOLD).totalMm).toBeNull()
  })
})

describe('rule 8 — month view compares with the same month of the previous year', () => {
  it('gives both totals, rainy days and the difference', () => {
    const readings = [
      ...dailyReadings('2025-04-01', [5, 1]),
      ...dailyReadings('2026-04-01', [2, 0, 3]),
    ]
    expect(compareMonthWithPreviousYear(readings, '2026-04', THRESHOLD)).toEqual({
      current: { from: '2026-04-01', to: '2026-04-30', totalMm: 5, rainyDays: 2 },
      previous: { from: '2025-04-01', to: '2025-04-30', totalMm: 6, rainyDays: 2 },
      differenceMm: -1,
    })
  })

  it('when the previous year has no data, its figures and the difference are unknown, not 0', () => {
    const c = compareMonthWithPreviousYear(dailyReadings('2026-04-01', [2]), '2026-04', THRESHOLD)
    expect(c.previous).toMatchObject({ totalMm: null, rainyDays: null })
    expect(c.differenceMm).toBeNull()
  })

  it('a previous year with only dry days is known: 0 mm', () => {
    const readings = [...dailyReadings('2025-04-01', [0]), ...dailyReadings('2026-04-01', [2])]
    const c = compareMonthWithPreviousYear(readings, '2026-04', THRESHOLD)
    expect(c.previous).toMatchObject({ totalMm: 0, rainyDays: 0 })
    expect(c.differenceMm).toBe(2)
  })

  it('January compares with January of the previous year', () => {
    const readings = [...dailyReadings('2025-01-05', [4]), ...dailyReadings('2026-01-05', [1])]
    const c = compareMonthWithPreviousYear(readings, '2026-01', THRESHOLD)
    expect(c.previous.totalMm).toBe(4)
    expect(c.differenceMm).toBe(-3)
  })
})

describe('rule 8 — the current month compares with the same days of the previous year', () => {
  const readings = [
    ...dailyReadings('2025-04-01', [5, 1, 0, 9]),
    ...dailyReadings('2026-04-01', [2, 0, 3]),
  ]

  it('counts from the 1st to the date in both years, later days left out', () => {
    expect(compareMonthToDate(readings, '2026-04-03', THRESHOLD)).toEqual({
      current: { from: '2026-04-01', to: '2026-04-03', totalMm: 5, rainyDays: 2 },
      previous: { from: '2025-04-01', to: '2025-04-03', totalMm: 6, rainyDays: 2 },
      differenceMm: -1,
    })
  })

  it('on the last day of the month it equals the whole-month comparison', () => {
    expect(compareMonthToDate(readings, '2026-04-30', THRESHOLD)).toEqual(
      compareMonthWithPreviousYear(readings, '2026-04', THRESHOLD),
    )
  })

  it('29 February compares with 28 February of a non-leap year', () => {
    const c = compareMonthToDate(dailyReadings('2027-02-28', [5]), '2028-02-29', THRESHOLD)
    expect(c.previous).toMatchObject({ from: '2027-02-01', to: '2027-02-28', totalMm: 5 })
  })
})

describe('rule 8 — year view compares with the previous year at the same date', () => {
  const readings = [
    ...dailyReadings('2025-01-10', [4]),
    ...dailyReadings('2025-06-14', [3, 7]),
    ...dailyReadings('2026-02-01', [2]),
    ...dailyReadings('2026-06-14', [1]),
  ]

  it('counts 1 January to the date in both years, later readings left out', () => {
    expect(compareYearToDate(readings, '2026-06-14', THRESHOLD)).toEqual({
      current: { from: '2026-01-01', to: '2026-06-14', totalMm: 3, rainyDays: 2 },
      previous: { from: '2025-01-01', to: '2025-06-14', totalMm: 7, rainyDays: 2 },
      differenceMm: -4,
    })
  })

  it('when the previous year has no data, its figures and the difference are unknown, not 0', () => {
    const c = compareYearToDate(dailyReadings('2026-02-01', [2]), '2026-06-14', THRESHOLD)
    expect(c.current.totalMm).toBe(2)
    expect(c.previous).toMatchObject({ totalMm: null, rainyDays: null })
    expect(c.differenceMm).toBeNull()
  })

  it('the previous year has data only after the date: still unknown up to the date', () => {
    const c = compareYearToDate(readings, '2026-01-05', THRESHOLD)
    expect(c.previous.totalMm).toBeNull()
    expect(c.current.totalMm).toBeNull()
  })

  it('29 February compares with 28 February of a non-leap year', () => {
    const c = compareYearToDate(dailyReadings('2027-02-28', [5]), '2028-02-29', THRESHOLD)
    expect(c.previous).toMatchObject({ from: '2027-01-01', to: '2027-02-28', totalMm: 5 })
  })

  it('on 31 December the year-to-date figures equal the year total', () => {
    const multi = reading('2026-12-29 08:00', '2027-01-01 08:00', 6)
    const all = [...readings, multi]
    const c = compareYearToDate(all, '2026-12-31', THRESHOLD)
    expect(c.current.totalMm).toBe(summarizeYear(all, 2026, THRESHOLD).totalMm)
    expect(c.current.totalMm).toBe(9)
  })

  it('on the last day of a month, a multi-day reading counting in that month is included', () => {
    const multi = reading('2026-05-28 08:00', '2026-06-02 08:00', 6)
    expect(compareYearToDate([multi], '2026-05-31', THRESHOLD).current.totalMm).toBe(6)
    expect(compareYearToDate([multi], '2026-05-30', THRESHOLD).current.totalMm).toBe(6)
    expect(compareYearToDate([multi], '2026-05-28', THRESHOLD).current.totalMm).toBeNull()
  })

  it('mid-month, a multi-day reading counts once at least half of it lies before the date ends', () => {
    // 10 May 00:00 → 14 May 00:00: half of it lies before 12 May 00:00.
    const multi = reading('2026-05-10 00:00', '2026-05-14 00:00', 6)
    expect(compareYearToDate([multi], '2026-05-10', THRESHOLD).current.totalMm).toBeNull()
    expect(compareYearToDate([multi], '2026-05-11', THRESHOLD).current.totalMm).toBe(6)
  })

  it('a multi-day reading counting in the previous year is not in this year to date', () => {
    const multi = reading('2025-12-28 08:00', '2026-01-02 08:00', 6)
    expect(compareYearToDate([multi], '2026-01-31', THRESHOLD).current.totalMm).toBeNull()
    expect(compareYearToDate([multi], '2026-01-31', THRESHOLD).previous.totalMm).toBeNull()
  })
})

describe('rule 8 — comparisons run to the last day with data', () => {
  it('stops at yesterday while today is still unknown', () => {
    expect(lastDayWithData(dailyReadings('2026-04-01', [2]), '2026-04-03', THRESHOLD)).toBe(
      '2026-04-02',
    )
  })

  it('includes today once a reading is attributed to it', () => {
    const today = [reading('2026-04-03 07:00', '2026-04-03 18:00', 4)]
    expect(lastDayWithData(today, '2026-04-03', THRESHOLD)).toBe('2026-04-03')
  })
})
