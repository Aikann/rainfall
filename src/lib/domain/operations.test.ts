import { describe, expect, it } from 'vitest'
import {
  asksRainSinceYesterday,
  planDeleteReading,
  planEditReading,
  planNewReading,
  type PlanContext,
} from './operations'
import { at, date, draft, reading } from './test-fixtures'

function context(now: string): PlanContext {
  let n = 0
  return { now: date(now), newId: () => `new${++n}` }
}

describe('recording a new reading', () => {
  const monday = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)

  it('records the reading as entered when the gauge was emptied', () => {
    const plan = planNewReading(
      [monday],
      { draft: draft('2026-04-07 08:00', '2026-04-08 08:00', 3), gaugeEmptied: true },
      context('2026-04-08 08:00'),
    )
    expect(plan.ok && plan.writes.map((r) => [r.id, r.start, r.amountMm])).toEqual([
      ['new1', at('2026-04-07 08:00'), 3],
    ])
  })

  it('refuses a reading overlapping an existing one', () => {
    const plan = planNewReading(
      [monday],
      { draft: draft('2026-04-07 06:00', '2026-04-08 08:00', 3), gaugeEmptied: true },
      context('2026-04-08 08:00'),
    )
    expect(plan).toEqual({ ok: false, errors: [{ code: 'overlap', readingIds: [monday.id] }] })
  })

  it('gauge not emptied: replaces the latest reading, from its start, with the new amount', () => {
    const plan = planNewReading(
      [monday],
      { draft: draft('2026-04-07 08:00', '2026-04-07 18:00', 5), gaugeEmptied: false },
      context('2026-04-07 18:00'),
    )
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    const [deleted, replacement] = plan.writes
    expect(deleted).toMatchObject({ id: monday.id, deleted: true })
    expect(replacement).toMatchObject({
      id: 'new1',
      start: monday.start,
      end: at('2026-04-07 18:00'),
      amountMm: 5,
      deleted: false,
    })
  })

  it('gauge not emptied with no previous reading: records the reading as entered', () => {
    const plan = planNewReading(
      [],
      { draft: draft('2026-04-07 08:00', '2026-04-08 08:00', 3), gaugeEmptied: false },
      context('2026-04-08 08:00'),
    )
    expect(plan.ok && plan.writes).toHaveLength(1)
  })

  it('asks the multi-day question only for a multi-day reading with rain', () => {
    const now = date('2026-04-10 08:00')
    const long = draft('2026-04-07 08:00', '2026-04-10 08:00', 3)
    expect(asksRainSinceYesterday([monday], { draft: long, gaugeEmptied: true }, now)).toBe(true)
    expect(
      asksRainSinceYesterday(
        [monday],
        { draft: { ...long, amountMm: 0 }, gaugeEmptied: true },
        now,
      ),
    ).toBe(false)
  })

  it('asks the multi-day question when not emptying makes the reading multi-day', () => {
    const short = draft('2026-04-07 08:00', '2026-04-08 06:00', 3)
    const now = date('2026-04-08 06:00')
    expect(asksRainSinceYesterday([monday], { draft: short, gaugeEmptied: true }, now)).toBe(false)
    expect(asksRainSinceYesterday([monday], { draft: short, gaugeEmptied: false }, now)).toBe(true)
  })

  it('"rain only since yesterday": records a declared-dry part and a measured 24 h part', () => {
    const plan = planNewReading(
      [monday],
      {
        draft: draft('2026-04-07 08:00', '2026-04-10 08:00', 3),
        gaugeEmptied: true,
        rainOnlySinceYesterday: true,
      },
      context('2026-04-10 08:00'),
    )
    expect(plan.ok && plan.writes.map((r) => [r.kind, r.start, r.end, r.amountMm])).toEqual([
      ['declared-dry', at('2026-04-07 08:00'), at('2026-04-09 08:00'), 0],
      ['measured', at('2026-04-09 08:00'), at('2026-04-10 08:00'), 3],
    ])
  })

  it('"no / don\'t know": keeps one multi-day reading', () => {
    const plan = planNewReading(
      [monday],
      {
        draft: draft('2026-04-07 08:00', '2026-04-10 08:00', 3),
        gaugeEmptied: true,
        rainOnlySinceYesterday: false,
      },
      context('2026-04-10 08:00'),
    )
    expect(plan.ok && plan.writes).toHaveLength(1)
  })
})

describe('editing and deleting readings', () => {
  const monday = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)
  const tuesday = reading('2026-04-07 08:00', '2026-04-08 08:00', 1)

  it('an edit changes the reading and bumps updatedAt', () => {
    const plan = planEditReading(
      [monday, tuesday],
      tuesday.id,
      { amountMm: 4 },
      date('2026-04-09 10:00'),
    )
    expect(plan.ok && plan.writes[0]).toMatchObject({
      id: tuesday.id,
      amountMm: 4,
      updatedAt: at('2026-04-09 10:00'),
    })
  })

  it('an edit may not make the reading overlap another one', () => {
    const plan = planEditReading(
      [monday, tuesday],
      tuesday.id,
      { start: at('2026-04-07 06:00') },
      date('2026-04-09 10:00'),
    )
    expect(plan).toEqual({ ok: false, errors: [{ code: 'overlap', readingIds: [monday.id] }] })
  })

  it('a delete is a soft delete', () => {
    const plan = planDeleteReading([monday], monday.id, date('2026-04-09 10:00'))
    expect(plan.ok && plan.writes[0]).toMatchObject({ id: monday.id, deleted: true })
  })

  it('editing or deleting a reading that does not exist is a programming error', () => {
    expect(() => planDeleteReading([monday], 'nope', date('2026-04-09 10:00'))).toThrow()
    expect(() => planEditReading([], monday.id, {}, date('2026-04-09 10:00'))).toThrow()
  })
})
