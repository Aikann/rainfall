/**
 * Backup synchronization, independent of Svelte: sends the outbox, merges a
 * restore. The device is the working copy, the sheet the reference copy.
 */
import { findOverlappingPairs, toMs, type Reading, type Settings } from '../domain'
import type { Repository } from '../storage'
import type { BackupClient } from './client'

/** Readings sent per request: keeps each Apps Script call short. */
const BATCH = 200

const TEXT_SIZES = ['normal', 'large', 'x-large']

/** A reading from the backup, checked field by field; `null` if unusable. */
export function parseBackupReading(value: unknown): Reading | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  const isDate = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x))
  if (typeof v.id !== 'string' || v.id === '') return null
  if (!isDate(v.start) || !isDate(v.end) || !isDate(v.createdAt) || !isDate(v.updatedAt))
    return null
  if (typeof v.amountMm !== 'number' || !Number.isFinite(v.amountMm) || v.amountMm < 0) return null
  if (v.kind !== 'measured' && v.kind !== 'declared-dry') return null
  const reading: Reading = {
    id: v.id,
    start: v.start,
    end: v.end,
    amountMm: v.amountMm,
    kind: v.kind,
    snow: v.snow === true,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    deleted: v.deleted === true,
  }
  if (typeof v.snowDepthCm === 'number' && Number.isFinite(v.snowDepthCm)) {
    reading.snowDepthCm = v.snowDepthCm
  }
  if (typeof v.comment === 'string' && v.comment !== '') reading.comment = v.comment
  return reading
}

/** The settings found in the backup, unknown or malformed values left out. */
export function parseBackupSettings(value: Record<string, unknown>): Partial<Settings> {
  const settings: Partial<Settings> = {}
  if (typeof value.firstName === 'string') settings.firstName = value.firstName
  if (typeof value.rainyDayThresholdMm === 'number' && value.rainyDayThresholdMm > 0) {
    settings.rainyDayThresholdMm = value.rainyDayThresholdMm
  }
  if (typeof value.textSize === 'string' && TEXT_SIZES.includes(value.textSize)) {
    settings.textSize = value.textSize as Settings['textSize']
  }
  const location = value.location as Record<string, unknown> | undefined
  if (location && typeof location.latitude === 'number' && typeof location.longitude === 'number') {
    settings.location = { latitude: location.latitude, longitude: location.longitude }
  }
  return settings
}

/**
 * Sends every queued change to the backup and removes it from the outbox.
 * Returns the number of outbox entries sent.
 */
export async function flushOutbox(repo: Repository, client: BackupClient): Promise<number> {
  const entries = await repo.listOutbox()
  if (entries.length === 0) return 0
  const byId = new Map((await repo.listReadings()).map((r) => [r.id, r]))
  const readings = entries.flatMap((e) => {
    const r = e.type === 'reading' ? byId.get(e.readingId) : undefined
    return r ? [r] : []
  })
  for (let i = 0; i < readings.length; i += BATCH) {
    await client.upsert(readings.slice(i, i + BATCH))
  }
  if (entries.some((e) => e.type === 'settings')) {
    const settings: Partial<Settings> = { ...(await repo.getSettings()) }
    delete settings.backup
    await client.putSettings(settings as Omit<Settings, 'backup'>)
  }
  await repo.acknowledgeOutbox(entries)
  return entries.length
}

export type MergeResult = {
  /** Everything to keep on the device. */
  readings: Reading[]
  /** Local readings missing from the backup or newer there: to send again. */
  toSend: Reading[]
}

/**
 * Merges the backup into the local readings: for each id the most recently
 * updated version wins. A local-only reading that overlaps a reading of the
 * backup (recorded on a new phone before restoring) is deleted, so that the
 * result never breaks rule 1; it stays in the data, marked deleted.
 */
export function mergeRestore(
  local: readonly Reading[],
  remote: readonly Reading[],
  now: string,
): MergeResult {
  const merged = new Map(remote.map((r) => [r.id, r]))
  const remoteIds = new Set(merged.keys())
  const toSend: Reading[] = []
  for (const r of local) {
    const theirs = merged.get(r.id)
    if (!theirs || toMs(r.updatedAt) > toMs(theirs.updatedAt)) {
      merged.set(r.id, r)
      toSend.push(r)
    }
  }
  for (const [a, b] of findOverlappingPairs([...merged.values()])) {
    const loser = !remoteIds.has(a.id) ? a : !remoteIds.has(b.id) ? b : undefined
    if (!loser) continue
    const deleted = { ...loser, deleted: true, updatedAt: now }
    merged.set(loser.id, deleted)
    const i = toSend.findIndex((r) => r.id === loser.id)
    if (i >= 0) toSend[i] = deleted
  }
  return { readings: [...merged.values()], toSend }
}
