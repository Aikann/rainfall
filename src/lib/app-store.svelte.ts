/**
 * The app's shared reactive state, loaded from local storage at start-up.
 * Screens read `app` and change data only through the functions below, which
 * write to IndexedDB first and then update the state.
 */
import type { Plan, Reading, Settings } from './domain'
import { DEFAULT_SETTINGS, Repository, requestPersistentStorage } from './storage'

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

/** Writes a successful plan from `src/lib/domain/operations.ts`. */
export async function applyPlan(plan: Extract<Plan, { ok: true }>): Promise<void> {
  await repo().saveReadings(plan.writes)
  await refresh()
}
