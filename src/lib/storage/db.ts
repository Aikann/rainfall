/**
 * IndexedDB schema of the app. Bump `DB_VERSION` and add a migration step in
 * `upgrade` for every schema change; never edit a past step.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Reading, Settings } from '../domain'

export const DB_NAME = 'rainfall'
export const DB_VERSION = 1

/**
 * A change waiting to be sent to the online backup (step 6). `token` is new
 * at every enqueue: an entry is acknowledged only if it was not queued again
 * while it was being sent (timestamps alone are not precise enough).
 */
export type OutboxEntry =
  | {
      key: `reading:${string}`
      type: 'reading'
      readingId: string
      queuedAt: string
      token?: string
    }
  | { key: 'settings'; type: 'settings'; queuedAt: string; token?: string }

export interface RainfallDB extends DBSchema {
  /** Every reading, deleted ones included (soft delete), keyed by id. */
  readings: { key: string; value: Reading }
  /** One record, key `settings`. */
  settings: { key: 'settings'; value: Settings }
  /**
   * Pending backup uploads, one per changed reading (the latest state is sent),
   * plus one for the settings. Keyed so repeated changes collapse.
   */
  outbox: { key: string; value: OutboxEntry }
}

export type RainfallDatabase = IDBPDatabase<RainfallDB>

export function openRainfallDb(name = DB_NAME): Promise<RainfallDatabase> {
  return openDB<RainfallDB>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('readings', { keyPath: 'id' })
        db.createObjectStore('settings')
        db.createObjectStore('outbox', { keyPath: 'key' })
      }
    },
  })
}
