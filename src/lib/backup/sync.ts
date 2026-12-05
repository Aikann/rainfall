/**
 * Backup synchronization, independent of Svelte: sends the outbox, merges a
 * restore. The device is the working copy, the sheet the reference copy.
 */
import {
  findOverlappingPairs,
  toMs,
  uniquePlaces,
  type Place,
  type Reading,
  type Settings,
} from '../domain'
import type { Repository } from '../storage'
import type { BackupClient, BackupExport } from './client'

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
  const location = parsePlace(value.location)
  if (location) settings.location = location
  if (Array.isArray(value.favoritePlaces)) {
    // The same town twice (edited by hand, an older version) is kept once.
    settings.favoritePlaces = uniquePlaces(
      value.favoritePlaces.flatMap((p) => {
        const place = parsePlace(p)
        return place ? [place] : []
      }),
    )
  }
  return settings
}

function parsePlace(value: unknown): Place | undefined {
  const p = value as Record<string, unknown> | null | undefined
  if (!p || typeof p.latitude !== 'number' || typeof p.longitude !== 'number') return undefined
  const place: Place = { latitude: p.latitude, longitude: p.longitude }
  if (typeof p.name === 'string' && p.name !== '') place.name = p.name
  if (typeof p.region === 'string' && p.region !== '') place.region = p.region
  return place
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
  /** Readings the backup lacks or holds in an older version: to send again. */
  toSend: Reading[]
}

/**
 * Merges the backup into the local readings: for each id the most recently
 * updated version wins. Overlapping readings cannot both stay (rule 1): a
 * reading only on this phone gives way to the backup's; between two readings
 * both in the backup, the one created first stays. The other is marked
 * deleted — still in the data — and sent again.
 */
export function mergeRestore(
  local: readonly Reading[],
  remote: readonly Reading[],
  now: string,
): MergeResult {
  const merged = new Map(remote.map((r) => [r.id, r]))
  const remoteIds = new Set(merged.keys())
  const toSend = new Map<string, Reading>()
  for (const r of local) {
    const theirs = merged.get(r.id)
    if (!theirs || toMs(r.updatedAt) > toMs(theirs.updatedAt)) {
      merged.set(r.id, r)
      toSend.set(r.id, r)
    }
  }
  const setAside = (r: Reading) => {
    const deleted = { ...r, deleted: true, updatedAt: now }
    merged.set(r.id, deleted)
    toSend.set(r.id, deleted)
  }
  // Each pass sets one reading of a pair aside; repeat until no pair is left.
  for (let pairs = findOverlappingPairs([...merged.values()]); pairs.length > 0;) {
    const [a, b] = pairs[0]
    const aRemote = remoteIds.has(a.id)
    const bRemote = remoteIds.has(b.id)
    if (aRemote !== bRemote) setAside(aRemote ? b : a)
    else setAside(toMs(a.createdAt) <= toMs(b.createdAt) ? b : a)
    pairs = findOverlappingPairs([...merged.values()])
  }
  return { readings: [...merged.values()], toSend: [...toSend.values()] }
}

/**
 * Brings the backup onto the device (see `mergeRestore`), in one local
 * transaction. Settings: the backup's win on a new configuration
 * (`preferRemoteSettings`) or when no local change is waiting; the first
 * name typed on this phone and the backup configuration are always kept.
 * Returns the number of readings the device did not have.
 */
export async function restoreFromBackup(
  repo: Repository,
  exported: BackupExport,
  options: { preferRemoteSettings: boolean; now: string },
): Promise<number> {
  const remote = exported.readings.flatMap((r) => parseBackupReading(r) ?? [])
  const remoteSettings = parseBackupSettings(exported.settings)
  let added = 0
  await repo.restore((local) => {
    const known = new Set(local.readings.map((r) => r.id))
    added = remote.filter((r) => !known.has(r.id) && !r.deleted).length
    const merged = mergeRestore(local.readings, remote, options.now)
    const useRemote = options.preferRemoteSettings || !local.settingsPending
    const settings: Settings = {
      ...local.settings,
      ...(useRemote ? remoteSettings : {}),
      ...(local.settings.firstName ? { firstName: local.settings.firstName } : {}),
      backup: local.settings.backup,
    }
    return { ...merged, settings }
  })
  return added
}

/**
 * After a successful send: compares the ids on both sides. Readings the
 * backup lacks (another sheet, rows removed by hand) are queued again;
 * returns how many readings the backup has that the device lacks.
 */
export async function reconcile(
  repo: Repository,
  client: BackupClient,
): Promise<{ missingLocally: number; requeued: number }> {
  const { ids } = await client.summary()
  const remote = new Set(ids)
  const local = await repo.listReadings()
  const localIds = new Set(local.map((r) => r.id))
  const lacking = local.filter((r) => !remote.has(r.id)).map((r) => r.id)
  if (lacking.length > 0) await repo.requeue(lacking)
  return {
    missingLocally: ids.filter((id) => !localIds.has(id)).length,
    requeued: lacking.length,
  }
}
