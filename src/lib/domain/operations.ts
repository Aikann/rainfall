/**
 * User operations on readings (record, edit, delete), planned as pure
 * functions: they take the current readings and return the readings to write,
 * or why the operation is refused. Storage applies the plan atomically.
 */
import {
  createReading,
  latestReading,
  needsRainSinceYesterdayQuestion,
  replaceNotEmptied,
  softDeleteReading,
  splitRainSinceYesterday,
  updateReading,
  validateDraft,
  type ValidationError,
} from './intervals'
import type { Reading, ReadingDraft } from './types'

/** What the user entered on the "new reading" screen. */
export type NewReadingInput = {
  draft: ReadingDraft
  /** Answer to "Avez-vous vidé le pluviomètre depuis le dernier relevé ?". */
  gaugeEmptied: boolean
  /**
   * Answer to the multi-day question (rule 4), when it was asked: `true` =
   * "rain fell only since yesterday at the same time".
   */
  rainOnlySinceYesterday?: boolean
}

/** The readings to write (new or changed), or the reasons the operation is refused. */
export type Plan = { ok: true; writes: Reading[] } | { ok: false; errors: ValidationError[] }

/** Injected so plans are deterministic in tests. */
export type PlanContext = { now: Date; newId: () => string }

/**
 * The draft actually recorded once rule 3 is applied: when the gauge was not
 * emptied, the new reading replaces the latest one and starts where it started.
 */
export function effectiveDraft(
  readings: readonly Reading[],
  input: Pick<NewReadingInput, 'draft' | 'gaugeEmptied'>,
  now: Date,
): { draft: ReadingDraft; replaced?: Reading } {
  const previous = input.gaugeEmptied ? undefined : latestReading(readings)
  if (!previous) return { draft: input.draft }
  const { deleted, replacement } = replaceNotEmptied(previous, input.draft, now)
  return { draft: replacement, replaced: deleted }
}

/** Whether the UI must ask the multi-day question (rule 4) before recording. */
export function asksRainSinceYesterday(
  readings: readonly Reading[],
  input: Pick<NewReadingInput, 'draft' | 'gaugeEmptied'>,
  now: Date,
): boolean {
  return needsRainSinceYesterdayQuestion(effectiveDraft(readings, input, now).draft)
}

/** Plans recording a new reading: rules 3 (not emptied) and 4 (split), validated by rule 1. */
export function planNewReading(
  readings: readonly Reading[],
  input: NewReadingInput,
  ctx: PlanContext,
): Plan {
  const { draft, replaced } = effectiveDraft(readings, input, ctx.now)
  const drafts = input.rainOnlySinceYesterday ? splitRainSinceYesterday(draft) : [draft]
  const ignoreIds = replaced ? [replaced.id] : []
  const errors = drafts.flatMap((d) => validateDraft(d, readings, ignoreIds))
  if (errors.length > 0) return { ok: false, errors }
  const created = drafts.map((d) => createReading(d, { id: ctx.newId(), now: ctx.now }))
  return { ok: true, writes: replaced ? [replaced, ...created] : created }
}

/** Plans editing an existing reading (interval, amount, snow, comment). */
export function planEditReading(
  readings: readonly Reading[],
  id: string,
  changes: Partial<ReadingDraft>,
  now: Date,
): Plan {
  const current = readings.find((r) => r.id === id && !r.deleted)
  if (!current) throw new Error(`No active reading ${id}`)
  const updated = updateReading(current, changes, now)
  const errors = validateDraft(updated, readings, [id])
  return errors.length > 0 ? { ok: false, errors } : { ok: true, writes: [updated] }
}

/** Plans deleting a reading (soft delete: it stays in the backup). */
export function planDeleteReading(readings: readonly Reading[], id: string, now: Date): Plan {
  const current = readings.find((r) => r.id === id && !r.deleted)
  if (!current) throw new Error(`No active reading ${id}`)
  return { ok: true, writes: [softDeleteReading(current, now)] }
}
