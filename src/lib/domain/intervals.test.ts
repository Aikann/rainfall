import { describe, expect, it } from 'vitest'
import {
  createReading,
  defaultInterval,
  findOverlappingPairs,
  findOverlaps,
  intervalsOverlap,
  isMultiDay,
  latestReading,
  needsRainSinceYesterdayQuestion,
  replaceNotEmptied,
  softDeleteReading,
  splitRainSinceYesterday,
  updateReading,
  validateDraft,
} from './intervals'
import { at, date, draft, reading } from './test-fixtures'

describe('rule 1 — readings never overlap', () => {
  const monday = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)

  it('two intervals sharing some time overlap', () => {
    expect(intervalsOverlap(monday, draft('2026-04-07 07:00', '2026-04-08 08:00'))).toBe(true)
  })

  it('an interval inside another one overlaps it', () => {
    expect(intervalsOverlap(monday, draft('2026-04-06 12:00', '2026-04-06 13:00'))).toBe(true)
  })

  it('touching ends are fine: one reading may start exactly when the previous ends', () => {
    expect(intervalsOverlap(monday, draft('2026-04-07 08:00', '2026-04-08 08:00'))).toBe(false)
    expect(intervalsOverlap(draft('2026-04-05 08:00', '2026-04-06 08:00'), monday)).toBe(false)
  })

  it('the same instant written with different offsets is compared as one instant', () => {
    const utc = { start: '2026-04-07T06:00:00Z', end: '2026-04-08T06:00:00Z' }
    expect(intervalsOverlap(monday, utc)).toBe(false)
  })

  it('a draft overlapping a reading is rejected and names the reading', () => {
    expect(validateDraft(draft('2026-04-07 06:00', '2026-04-08 08:00'), [monday])).toEqual([
      { code: 'overlap', readingIds: [monday.id] },
    ])
  })

  it('deleted readings are ignored when looking for overlaps', () => {
    const deleted = { ...monday, deleted: true }
    expect(validateDraft(draft('2026-04-06 08:00', '2026-04-07 08:00'), [deleted])).toEqual([])
  })

  it('the reading being edited (or replaced) can be ignored', () => {
    const edited = draft('2026-04-06 07:00', '2026-04-07 08:00', 3)
    expect(findOverlaps(edited, [monday], [monday.id])).toEqual([])
    expect(validateDraft(edited, [monday], [monday.id])).toEqual([])
  })

  it('stored data can be checked for every overlapping pair', () => {
    const a = reading('2026-04-01 08:00', '2026-04-02 08:00')
    const b = reading('2026-04-02 08:00', '2026-04-03 08:00')
    const c = reading('2026-04-02 20:00', '2026-04-04 08:00')
    const d = reading('2026-04-01 00:00', '2026-04-10 00:00', 0, { deleted: true })
    expect(findOverlappingPairs([c, a, b, d])).toEqual([[b, c]])
    expect(findOverlappingPairs([])).toEqual([])
  })
})

describe('validating a draft', () => {
  it('a valid draft has no errors', () => {
    expect(validateDraft(draft('2026-04-06 08:00', '2026-04-07 08:00', 2.5), [])).toEqual([])
  })

  it('the end must be after the start', () => {
    expect(validateDraft(draft('2026-04-07 08:00', '2026-04-07 08:00'), [])).toEqual([
      { code: 'end-not-after-start' },
    ])
    expect(validateDraft(draft('2026-04-07 08:00', '2026-04-06 08:00'), [])).toEqual([
      { code: 'end-not-after-start' },
    ])
  })

  it('dates must be valid', () => {
    const bad = { ...draft('2026-04-06 08:00', '2026-04-07 08:00'), start: 'yesterday' }
    expect(validateDraft(bad, [])).toEqual([{ code: 'invalid-date' }])
  })

  it('amounts must be finite and not negative; 0 mm is a valid reading', () => {
    const d = draft('2026-04-06 08:00', '2026-04-07 08:00')
    expect(validateDraft({ ...d, amountMm: -0.5 }, [])).toEqual([{ code: 'invalid-amount' }])
    expect(validateDraft({ ...d, amountMm: Number.NaN }, [])).toEqual([{ code: 'invalid-amount' }])
    expect(validateDraft({ ...d, amountMm: 0 }, [])).toEqual([])
  })

  it('a declared-dry reading holds exactly 0 mm', () => {
    const d = draft('2026-04-06 08:00', '2026-04-07 08:00', 1, { kind: 'declared-dry' })
    expect(validateDraft(d, [])).toEqual([{ code: 'invalid-amount' }])
  })
})

describe('rule 2 — default interval', () => {
  const now = date('2026-04-08 08:15')

  it('starts at the end of the latest reading and ends now', () => {
    const readings = [
      reading('2026-04-06 08:00', '2026-04-07 08:00'),
      reading('2026-04-05 08:00', '2026-04-06 08:00'),
    ]
    expect(defaultInterval(readings, now)).toEqual({
      start: readings[0].end,
      end: at('2026-04-08 08:15'),
    })
  })

  it('ignores deleted readings', () => {
    const kept = reading('2026-04-05 08:00', '2026-04-06 08:00')
    const deleted = reading('2026-04-06 08:00', '2026-04-07 08:00', 0, { deleted: true })
    expect(defaultInterval([kept, deleted], now).start).toBe(kept.end)
    expect(latestReading([kept, deleted])).toBe(kept)
  })

  it('with no previous reading the start is left for the user to give', () => {
    expect(defaultInterval([], now)).toEqual({ start: undefined, end: at('2026-04-08 08:15') })
    const onlyDeleted = reading('2026-04-06 08:00', '2026-04-07 08:00', 0, { deleted: true })
    expect(defaultInterval([onlyDeleted], now).start).toBeUndefined()
  })

  it('the end is stored with the local offset of now', () => {
    expect(defaultInterval([], date('2026-01-10 08:00')).end).toBe('2026-01-10T08:00:00+01:00')
    expect(defaultInterval([], date('2026-07-10 08:00')).end).toBe('2026-07-10T08:00:00+02:00')
  })
})

describe('creating, updating and deleting readings', () => {
  const now = date('2026-04-08 08:15')

  it('a new reading gets its id, timestamps and is not deleted', () => {
    const d = draft('2026-04-07 08:00', '2026-04-08 08:00', 1.5)
    expect(createReading(d, { id: 'abc', now })).toEqual({
      ...d,
      id: 'abc',
      createdAt: '2026-04-08T08:15:00+02:00',
      updatedAt: '2026-04-08T08:15:00+02:00',
      deleted: false,
    })
  })

  it('an update changes the given fields and updatedAt only, without mutating the original', () => {
    const r = reading('2026-04-07 08:00', '2026-04-08 08:00', 1.5)
    const updated = updateReading(r, { amountMm: 2 }, now)
    expect(updated).toEqual({ ...r, amountMm: 2, updatedAt: '2026-04-08T08:15:00+02:00' })
    expect(r.amountMm).toBe(1.5)
  })

  it('deleting is soft: the reading is kept, flagged and its updatedAt bumped', () => {
    const r = reading('2026-04-07 08:00', '2026-04-08 08:00', 1.5)
    const deleted = softDeleteReading(r, now)
    expect(deleted).toEqual({ ...r, deleted: true, updatedAt: '2026-04-08T08:15:00+02:00' })
    expect(r.deleted).toBe(false)
  })
})

describe('rule 3 — gauge not emptied', () => {
  const now = date('2026-04-08 08:15')
  const previous = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)
  const newDraft = draft('2026-04-07 08:00', '2026-04-08 08:15', 5, { comment: 'orage' })

  it('the previous reading is soft-deleted', () => {
    const { deleted } = replaceNotEmptied(previous, newDraft, now)
    expect(deleted).toEqual({ ...previous, deleted: true, updatedAt: at('2026-04-08 08:15') })
  })

  it('the replacement runs from the previous start to now and holds the new amount', () => {
    const { replacement } = replaceNotEmptied(previous, newDraft, now)
    expect(replacement).toEqual({
      start: previous.start,
      end: at('2026-04-08 08:15'),
      amountMm: 5,
      kind: 'measured',
      snow: false,
      comment: 'orage',
    })
  })

  it('the replacement does not overlap anything once the previous one is ignored', () => {
    const before = reading('2026-04-05 08:00', '2026-04-06 08:00', 1)
    const { replacement } = replaceNotEmptied(previous, newDraft, now)
    expect(validateDraft(replacement, [before, previous], [previous.id])).toEqual([])
  })

  it('a replacement spanning more than 36 h becomes multi-day', () => {
    const { replacement } = replaceNotEmptied(previous, newDraft, now)
    expect(isMultiDay(replacement)).toBe(true)
  })

  it('an already deleted reading cannot be replaced', () => {
    expect(() => replaceNotEmptied({ ...previous, deleted: true }, newDraft, now)).toThrow()
  })

  it('the inputs are not mutated', () => {
    replaceNotEmptied(previous, newDraft, now)
    expect(previous.deleted).toBe(false)
    expect(newDraft.start).toBe(at('2026-04-07 08:00'))
  })
})

describe('rule 4 — multi-day readings', () => {
  it('an interval of exactly 36 h is not multi-day', () => {
    expect(isMultiDay(draft('2026-04-06 08:00', '2026-04-07 20:00'))).toBe(false)
  })

  it('an interval longer than 36 h is multi-day', () => {
    expect(isMultiDay(draft('2026-04-06 08:00', '2026-04-07 20:01'))).toBe(true)
  })

  it('duration is real elapsed time: 36 h across the spring-forward night reads 37 h on the clock', () => {
    // 28 March 08:00 (+01:00) → 29 March 21:00 (+02:00) is 36 h of real time.
    expect(isMultiDay(draft('2026-03-28 08:00', '2026-03-29 21:00'))).toBe(false)
    expect(isMultiDay(draft('2026-03-28 08:00', '2026-03-29 21:01'))).toBe(true)
  })

  it('duration is real elapsed time: 36 h across the fall-back night reads 35 h on the clock', () => {
    // 24 October 08:00 (+02:00) → 25 October 19:00 (+01:00) is 36 h of real time.
    expect(isMultiDay(draft('2026-10-24 08:00', '2026-10-25 19:00'))).toBe(false)
    expect(isMultiDay(draft('2026-10-24 08:00', '2026-10-25 19:01'))).toBe(true)
  })

  it('the "rain only since yesterday?" question is asked for multi-day readings with rain', () => {
    expect(needsRainSinceYesterdayQuestion(draft('2026-04-05 08:00', '2026-04-08 08:00', 4))).toBe(
      true,
    )
  })

  it('a 0 mm multi-day reading needs no question', () => {
    expect(needsRainSinceYesterdayQuestion(draft('2026-04-05 08:00', '2026-04-08 08:00', 0))).toBe(
      false,
    )
  })

  it('a reading of 36 h or less needs no question', () => {
    expect(needsRainSinceYesterdayQuestion(draft('2026-04-07 08:00', '2026-04-08 08:00', 4))).toBe(
      false,
    )
  })
})

describe('rule 4 — "rain fell only since yesterday" split', () => {
  it('splits into a declared-dry 0 mm reading until yesterday 00:00 and a measured reading after', () => {
    const d = draft('2026-04-05 08:00', '2026-04-08 08:00', 4, { snow: true, comment: 'neige' })
    expect(splitRainSinceYesterday(d)).toEqual([
      {
        start: at('2026-04-05 08:00'),
        end: at('2026-04-07 00:00'),
        amountMm: 0,
        kind: 'declared-dry',
        snow: false,
      },
      {
        start: at('2026-04-07 00:00'),
        end: at('2026-04-08 08:00'),
        amountMm: 4,
        kind: 'measured',
        snow: true,
        comment: 'neige',
      },
    ])
  })

  it('the two parts touch exactly, so they do not overlap', () => {
    const [dry, wet] = splitRainSinceYesterday(draft('2026-04-05 08:00', '2026-04-08 08:00', 4))
    expect(dry.end).toBe(wet.start)
    expect(intervalsOverlap(dry, wet)).toBe(false)
  })

  it('a morning reading gives a measured part of at most 36 h, attributed by the day rule', () => {
    const [, wet] = splitRainSinceYesterday(draft('2026-04-05 08:00', '2026-04-08 08:00', 4))
    expect(isMultiDay(wet)).toBe(false)
  })

  it('an afternoon reading gives a measured part still longer than 36 h (still multi-day)', () => {
    const [, wet] = splitRainSinceYesterday(draft('2026-04-05 18:00', '2026-04-08 18:00', 4))
    expect(wet.start).toBe(at('2026-04-07 00:00'))
    expect(isMultiDay(wet)).toBe(true)
  })

  it('yesterday is relative to the day the reading ends, across a month boundary', () => {
    const [dry, wet] = splitRainSinceYesterday(draft('2026-04-28 08:00', '2026-05-01 08:00', 4))
    expect(dry.end).toBe(at('2026-04-30 00:00'))
    expect(wet.start).toBe(at('2026-04-30 00:00'))
  })

  it('a reading ending exactly at midnight splits at the midnight 24 h earlier', () => {
    const [dry, wet] = splitRainSinceYesterday(draft('2026-04-05 08:00', '2026-04-08 00:00', 4))
    expect(dry.end).toBe(at('2026-04-07 00:00'))
    expect(wet.end).toBe(at('2026-04-08 00:00'))
  })

  it('yesterday 00:00 is local midnight, even across the spring-forward night', () => {
    // Ends Monday 30 March; yesterday is Sunday 29 March, whose midnight is still +01:00.
    const [dry, wet] = splitRainSinceYesterday(draft('2026-03-27 08:00', '2026-03-30 08:00', 4))
    expect(dry.end).toBe('2026-03-29T00:00:00+01:00')
    expect(wet.start).toBe('2026-03-29T00:00:00+01:00')
    expect(Date.parse(wet.end) - Date.parse(wet.start)).toBe(31 * 3600 * 1000)
  })

  it('yesterday 00:00 is local midnight, even across the fall-back night', () => {
    const [dry, wet] = splitRainSinceYesterday(draft('2026-10-23 08:00', '2026-10-26 08:00', 4))
    expect(dry.end).toBe('2026-10-25T00:00:00+02:00')
    expect(Date.parse(wet.end) - Date.parse(wet.start)).toBe(33 * 3600 * 1000)
  })

  it('no split is needed when the reading starts after yesterday 00:00', () => {
    const d = draft('2026-04-07 06:00', '2026-04-08 20:00', 4)
    expect(isMultiDay(d)).toBe(true)
    expect(splitRainSinceYesterday(d)).toEqual([d])
  })

  it('no split is needed when the reading starts exactly at yesterday 00:00', () => {
    const d = draft('2026-04-07 00:00', '2026-04-08 20:00', 4)
    expect(splitRainSinceYesterday(d)).toEqual([d])
  })

  it('a 0 mm multi-day reading is never split', () => {
    const d = draft('2026-04-05 08:00', '2026-04-08 08:00', 0)
    expect(splitRainSinceYesterday(d)).toEqual([d])
  })

  it('a reading that is not multi-day is never split', () => {
    const d = draft('2026-04-06 22:00', '2026-04-08 08:00', 3)
    expect(splitRainSinceYesterday(d)).toEqual([d])
  })
})
