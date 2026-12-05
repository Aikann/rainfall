/**
 * Interval rules (domain rules 1–4): overlaps, default interval, "gauge not
 * emptied" replacement, multi-day readings and the "rain only since
 * yesterday" split. All functions are pure and return new objects.
 */
import { addDays, dayKeyOf, HOUR_MS, startOfDayMs, toLocalIso, toMs } from './time'
import type { Interval, Reading, ReadingDraft } from './types'

/** An interval strictly longer than this is multi-day (rule 4). */
export const MULTI_DAY_THRESHOLD_MS = 36 * HOUR_MS

/** Length of an interval in milliseconds (`NaN` if a bound is invalid). */
export function durationMs(interval: Interval): number {
  return toMs(interval.end) - toMs(interval.start)
}

/** Rule 4: an interval longer than 36 h (strictly) is multi-day. */
export function isMultiDay(interval: Interval): boolean {
  return durationMs(interval) > MULTI_DAY_THRESHOLD_MS
}

/** Rule 1: two intervals overlap when they share some time; touching ends do not overlap. */
export function intervalsOverlap(a: Interval, b: Interval): boolean {
  return toMs(a.start) < toMs(b.end) && toMs(b.start) < toMs(a.end)
}

/** The readings that count: every non-deleted one. */
export function activeReadings(readings: readonly Reading[]): Reading[] {
  return readings.filter((r) => !r.deleted)
}

/** Non-deleted readings overlapping `interval`, except those whose id is in `ignoreIds`. */
export function findOverlaps(
  interval: Interval,
  readings: readonly Reading[],
  ignoreIds: readonly string[] = [],
): Reading[] {
  return activeReadings(readings).filter(
    (r) => !ignoreIds.includes(r.id) && intervalsOverlap(interval, r),
  )
}

/** Every pair of non-deleted readings that overlap (an integrity check for stored data). */
export function findOverlappingPairs(readings: readonly Reading[]): Array<[Reading, Reading]> {
  const sorted = activeReadings(readings).sort((a, b) => toMs(a.start) - toMs(b.start))
  const pairs: Array<[Reading, Reading]> = []
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && toMs(sorted[j].start) < toMs(sorted[i].end); j++) {
      if (intervalsOverlap(sorted[i], sorted[j])) pairs.push([sorted[i], sorted[j]])
    }
  }
  return pairs
}

/** Why a draft cannot be saved. */
export type ValidationError =
  | { code: 'invalid-date' }
  | { code: 'end-not-after-start' }
  | { code: 'invalid-amount' }
  | { code: 'overlap'; readingIds: string[] }

/**
 * Checks a draft against the rules before saving it: valid dates, end after
 * start, amount finite and >= 0 (exactly 0 for `declared-dry`), and no overlap
 * with non-deleted readings (rule 1). Pass the id of the reading being edited
 * or replaced in `ignoreIds`. Returns an empty array when the draft is valid.
 */
export function validateDraft(
  draft: ReadingDraft,
  readings: readonly Reading[],
  ignoreIds: readonly string[] = [],
): ValidationError[] {
  const errors: ValidationError[] = []
  const start = toMs(draft.start)
  const end = toMs(draft.end)
  if (Number.isNaN(start) || Number.isNaN(end)) {
    errors.push({ code: 'invalid-date' })
  } else if (end <= start) {
    errors.push({ code: 'end-not-after-start' })
  }
  if (
    !Number.isFinite(draft.amountMm) ||
    draft.amountMm < 0 ||
    (draft.kind === 'declared-dry' && draft.amountMm !== 0)
  ) {
    errors.push({ code: 'invalid-amount' })
  }
  if (errors.length === 0) {
    const overlaps = findOverlaps(draft, readings, ignoreIds)
    if (overlaps.length > 0) errors.push({ code: 'overlap', readingIds: overlaps.map((r) => r.id) })
  }
  return errors
}

/** The non-deleted reading with the latest end, if any. */
export function latestReading(readings: readonly Reading[]): Reading | undefined {
  let latest: Reading | undefined
  for (const r of activeReadings(readings)) {
    if (!latest || toMs(r.end) > toMs(latest.end)) latest = r
  }
  return latest
}

/**
 * Rule 2: the interval proposed for a new reading. It starts at the end of
 * the latest non-deleted reading and ends now. With no previous reading the
 * start is `undefined`: the user must give it.
 */
export function defaultInterval(
  readings: readonly Reading[],
  now: Date,
): { start: string | undefined; end: string } {
  return { start: latestReading(readings)?.end, end: toLocalIso(now) }
}

/** Turns a draft into a stored reading with the given id, created and updated `now`. */
export function createReading(draft: ReadingDraft, meta: { id: string; now: Date }): Reading {
  const at = toLocalIso(meta.now)
  return { ...draft, id: meta.id, createdAt: at, updatedAt: at, deleted: false }
}

/** Applies changes to a reading, bumping `updatedAt`. */
export function updateReading(
  reading: Reading,
  changes: Partial<ReadingDraft>,
  now: Date,
): Reading {
  return { ...reading, ...changes, updatedAt: toLocalIso(now) }
}

/** Soft-deletes a reading: it is kept (and backed up) but ignored everywhere. */
export function softDeleteReading(reading: Reading, now: Date): Reading {
  return { ...reading, deleted: true, updatedAt: toLocalIso(now) }
}

/**
 * Rule 3, "gauge not emptied": the gauge still holds the rain of the previous
 * reading, so the new amount covers everything since `previous.start`.
 * Returns the previous reading soft-deleted and the replacement draft: the
 * new draft's values over `previous.start` → `draft.end`, kind `measured`.
 * The replacement may be multi-day and then goes through the multi-day
 * question like any other draft. Validate it with `ignoreIds: [previous.id]`.
 */
export function replaceNotEmptied(
  previous: Reading,
  draft: ReadingDraft,
  now: Date,
): { deleted: Reading; replacement: ReadingDraft } {
  if (previous.deleted) throw new Error(`Reading ${previous.id} is already deleted`)
  return {
    deleted: softDeleteReading(previous, now),
    replacement: { ...draft, start: previous.start, kind: 'measured' },
  }
}

/** Rule 4: ask "did the rain fall only since yesterday?" for multi-day drafts with rain only. */
export function needsRainSinceYesterdayQuestion(draft: ReadingDraft): boolean {
  return isMultiDay(draft) && draft.amountMm > 0
}

/**
 * Rule 4, answer "rain fell only since yesterday": splits a multi-day draft
 * at yesterday 00:00 — yesterday being the local calendar day before the
 * day of `end` — into a `declared-dry` 0 mm draft from `start` to yesterday
 * 00:00 and a `measured` draft from yesterday 00:00 to `end` holding the
 * amount, snow and comment.
 *
 * Returns the draft unchanged (a single element) when no split applies: not
 * multi-day, 0 mm (all its days are dry anyway), or starting at or after
 * yesterday 00:00. Note that when `end` is after noon the measured part is
 * itself longer than 36 h and therefore still multi-day; only the earlier
 * days become known (dry).
 */
export function splitRainSinceYesterday(draft: ReadingDraft): ReadingDraft[] {
  if (!needsRainSinceYesterdayQuestion(draft)) return [draft]
  const yesterdayMs = startOfDayMs(addDays(dayKeyOf(draft.end), -1))
  if (toMs(draft.start) >= yesterdayMs) return [draft]
  const yesterday = toLocalIso(yesterdayMs)
  return [
    { start: draft.start, end: yesterday, amountMm: 0, kind: 'declared-dry', snow: false },
    { ...draft, start: yesterday, kind: 'measured' },
  ]
}
