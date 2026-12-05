/**
 * Local storage of readings and settings (IndexedDB). The repository writes
 * plans made by the domain (`src/lib/domain/operations.ts`) atomically, and
 * queues every change in the outbox for the online backup.
 */
import {
  DEFAULT_RAINY_DAY_THRESHOLD_MM,
  findOverlappingPairs,
  toLocalIso,
  type Reading,
  type Settings,
} from '../domain'
import { openRainfallDb, type OutboxEntry, type RainfallDatabase } from './db'

export const DEFAULT_SETTINGS: Settings = {
  firstName: '',
  rainyDayThresholdMm: DEFAULT_RAINY_DAY_THRESHOLD_MM,
  textSize: 'large',
}

/** Thrown when a write would leave overlapping readings (rule 1): nothing is written. */
export class OverlapError extends Error {
  constructor(readonly pairs: Array<[Reading, Reading]>) {
    super(`Overlapping readings: ${pairs.map(([a, b]) => `${a.id}/${b.id}`).join(', ')}`)
  }
}

/** Local database of the demo mode: never backed up. */
export const DEMO_DB_NAME = 'rainfall-demo'

export class Repository {
  private constructor(
    private readonly db: RainfallDatabase,
    /** False for the demo database: nothing is ever queued for the backup. */
    readonly backedUp: boolean,
  ) {}

  static async open(name?: string): Promise<Repository> {
    return new Repository(await openRainfallDb(name), name !== DEMO_DB_NAME)
  }

  close(): void {
    this.db.close()
  }

  /** Every reading, deleted ones included. */
  listReadings(): Promise<Reading[]> {
    return this.db.getAll('readings')
  }

  async getSettings(): Promise<Settings> {
    return { ...DEFAULT_SETTINGS, ...(await this.db.get('settings', 'settings')) }
  }

  /** Merges `changes` into the settings and queues them for the backup. */
  async updateSettings(changes: Partial<Settings>, now = new Date()): Promise<Settings> {
    const tx = this.db.transaction(['settings', 'outbox'], 'readwrite')
    const current = { ...DEFAULT_SETTINGS, ...(await tx.objectStore('settings').get('settings')) }
    const next = { ...current, ...changes }
    await tx.objectStore('settings').put(next, 'settings')
    if (this.backedUp) {
      await tx
        .objectStore('outbox')
        .put({ key: 'settings', type: 'settings', queuedAt: toLocalIso(now) })
    }
    await tx.done
    return next
  }

  /**
   * Writes readings (new or changed) in one transaction and queues them for
   * the backup. As a last line of defence it refuses, writing nothing, if the
   * result would contain overlapping readings.
   */
  async saveReadings(writes: readonly Reading[], now = new Date()): Promise<void> {
    const tx = this.db.transaction(['readings', 'outbox'], 'readwrite')
    const readings = tx.objectStore('readings')
    const byId = new Map((await readings.getAll()).map((r) => [r.id, r]))
    for (const r of writes) byId.set(r.id, r)
    const pairs = findOverlappingPairs([...byId.values()])
    if (pairs.length > 0) {
      tx.abort()
      await tx.done.catch(() => undefined)
      throw new OverlapError(pairs)
    }
    const queuedAt = toLocalIso(now)
    for (const r of writes) {
      await readings.put(r)
      if (!this.backedUp) continue
      await tx
        .objectStore('outbox')
        .put({ key: `reading:${r.id}`, type: 'reading', readingId: r.id, queuedAt })
    }
    await tx.done
  }

  /** Changes waiting to be backed up. */
  listOutbox(): Promise<OutboxEntry[]> {
    return this.db.getAll('outbox')
  }

  /**
   * Removes entries once backed up, unless they were queued again meanwhile
   * (a change made while the upload was in flight must still be sent).
   */
  async acknowledgeOutbox(sent: readonly OutboxEntry[]): Promise<void> {
    const tx = this.db.transaction('outbox', 'readwrite')
    for (const entry of sent) {
      const current = await tx.store.get(entry.key)
      if (current && current.queuedAt === entry.queuedAt) await tx.store.delete(entry.key)
    }
    await tx.done
  }

  /**
   * Replaces all local data with a restore from the backup, in one
   * transaction: readings and settings, with only `toSend` (local versions
   * the backup lacks) left queued. Refuses overlapping readings.
   */
  async restore(data: {
    readings: readonly Reading[]
    settings: Settings
    toSend: readonly Reading[]
  }): Promise<void> {
    const pairs = findOverlappingPairs([...data.readings])
    if (pairs.length > 0) throw new OverlapError(pairs)
    const tx = this.db.transaction(['readings', 'settings', 'outbox'], 'readwrite')
    await tx.objectStore('readings').clear()
    await tx.objectStore('outbox').clear()
    for (const r of data.readings) await tx.objectStore('readings').put(r)
    await tx.objectStore('settings').put(data.settings, 'settings')
    const queuedAt = toLocalIso(new Date())
    for (const r of data.toSend) {
      await tx
        .objectStore('outbox')
        .put({ key: `reading:${r.id}`, type: 'reading', readingId: r.id, queuedAt })
    }
    await tx.done
  }

  /** Replaces all local data (demo seeding). Nothing is queued. */
  async replaceAll(data: { readings: readonly Reading[]; settings: Settings }): Promise<void> {
    const tx = this.db.transaction(['readings', 'settings', 'outbox'], 'readwrite')
    await tx.objectStore('readings').clear()
    await tx.objectStore('outbox').clear()
    for (const r of data.readings) await tx.objectStore('readings').put(r)
    await tx.objectStore('settings').put(data.settings, 'settings')
    await tx.done
  }
}

/**
 * Asks the browser not to evict our data under storage pressure. Safari may
 * decline; installed home-screen apps are protected anyway. Returns whether
 * storage is persistent.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist().catch(() => false)
}
