/* eslint-disable svelte/prefer-svelte-reactivity -- the Dates here are one-off "now" timestamps, never reactive state */
/**
 * The app's shared reactive state, loaded from local storage at start-up.
 * Screens read `app` and change data only through the functions below, which
 * write to IndexedDB first and then update the state.
 */
import {
  planDeleteReading,
  planEditReading,
  planNewReading,
  type NewReadingInput,
  type Plan,
  type Reading,
  type ReadingDraft,
  type Settings,
  toLocalIso,
} from './domain'
import { DEFAULT_SETTINGS, Repository, requestPersistentStorage } from './storage'

/** A confirmation, optionally with an "Annuler" action. */
export type Notice = { text: string; undo?: () => Promise<void> }

type AppState = {
  /** False until local data is loaded: screens wait for it. */
  ready: boolean
  /** Every reading, deleted ones included (filter with `activeReadings`). */
  readings: Reading[]
  settings: Settings
  /** Changes not yet backed up online. */
  pendingBackup: number
  /** Set when local storage cannot be opened (e.g. private browsing). */
  storageError?: string
  /** Short confirmation shown at the bottom of the screen ("Relevé enregistré"). */
  notice?: Notice
}

export const app = $state<AppState>({
  ready: false,
  readings: [],
  settings: { ...DEFAULT_SETTINGS },
  pendingBackup: 0,
})

let repository: Repository | undefined

function repo(): Repository {
  if (!repository) throw new Error('initApp() has not completed')
  return repository
}

async function refresh(): Promise<void> {
  const [readings, settings, outbox] = await Promise.all([
    repo().listReadings(),
    repo().getSettings(),
    repo().listOutbox(),
  ])
  app.readings = readings
  app.settings = settings
  app.pendingBackup = outbox.length
}

/** Opens local storage and loads everything. Call once at start-up. */
export async function initApp(): Promise<void> {
  try {
    repository = await Repository.open()
    await refresh()
    void requestPersistentStorage()
  } catch (error) {
    app.storageError = error instanceof Error ? error.message : String(error)
  } finally {
    app.ready = true
  }
}

export async function updateSettings(changes: Partial<Settings>): Promise<void> {
  app.settings = { ...app.settings, ...changes } // immediate feedback
  await repo().updateSettings(changes)
  await refresh()
}

async function apply(plan: Plan): Promise<Plan> {
  if (plan.ok) {
    await repo().saveReadings(plan.writes)
    await refresh()
  }
  return plan
}

/** Records a new reading (rules 1, 3 and 4); returns the errors if it is refused. */
export function recordReading(input: NewReadingInput): Promise<Plan> {
  return apply(planNewReading(app.readings, input, { now: new Date(), newId: newReadingId }))
}

export function editReading(id: string, changes: Partial<ReadingDraft>): Promise<Plan> {
  return apply(planEditReading(app.readings, id, changes, new Date()))
}

export function deleteReading(id: string): Promise<Plan> {
  return apply(planDeleteReading(app.readings, id, new Date()))
}

function newReadingId(): string {
  return crypto.randomUUID()
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined

/** Shows a short confirmation for a few seconds (longer when it can be undone). */
export function notify(text: string, undo?: () => Promise<void>): void {
  app.notice = { text, undo }
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (app.notice = undefined), undo ? 8000 : 4000)
}

export function dismissNotice(): void {
  clearTimeout(noticeTimer)
  app.notice = undefined
}

/**
 * Undoes a recorded plan: readings it created are deleted, readings it
 * deleted (gauge not emptied) are restored. Used by the "Annuler" button.
 */
export async function undoPlan(plan: Extract<Plan, { ok: true }>): Promise<void> {
  const now = new Date()
  const writes = plan.writes.map((r) =>
    r.deleted
      ? { ...r, deleted: false, updatedAt: toLocalIso(now) }
      : { ...r, deleted: true, updatedAt: toLocalIso(now) },
  )
  await repo().saveReadings(writes)
  await refresh()
}
