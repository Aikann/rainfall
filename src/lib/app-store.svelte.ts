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
import { DEFAULT_SETTINGS, DEMO_DB_NAME, Repository, requestPersistentStorage } from './storage'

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
  /**
   * Demo mode (`?demo` in the address): fake readings in a separate local
   * database, never backed up. Lets the history be tried without real data.
   */
  demo: boolean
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
  demo: false,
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

/** Two days without a reading make the demo look abandoned: generate it again. */
const DEMO_MAX_AGE_MS = 2 * 24 * 3600 * 1000

async function seedDemo(repo: Repository): Promise<void> {
  const readings = await repo.listReadings()
  const lastEnd = Math.max(0, ...readings.map((r) => Date.parse(r.end)))
  if (Date.now() - lastEnd < DEMO_MAX_AGE_MS) return
  const { demoReadings } = await import('./demo-data')
  await repo.replaceAll({
    readings: demoReadings(new Date()),
    settings: { ...(await repo.getSettings()), firstName: 'Démo' },
  })
}

/** Opens local storage and loads everything. Call once at start-up. */
export async function initApp(): Promise<void> {
  try {
    app.demo = new URLSearchParams(location.search).has('demo')
    repository = await Repository.open(app.demo ? DEMO_DB_NAME : undefined)
    if (app.demo) await seedDemo(repository)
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

/** A plan once applied: on success, `undo` puts every written reading back as it was. */
export type Applied =
  { ok: true; writes: Reading[]; undo: () => Promise<void> } | Extract<Plan, { ok: false }>

async function apply(plan: Plan): Promise<Applied> {
  if (!plan.ok) return plan
  // "Before" images: the stored version of each reading, or nothing for new ones.
  const before = plan.writes.map((w) => app.readings.find((r) => r.id === w.id))
  await repo().saveReadings(plan.writes)
  await refresh()
  return { ...plan, undo: () => restore(plan.writes, before) }
}

/** Undoes writes: changed readings get their previous version back, new ones are deleted. */
async function restore(writes: Reading[], before: (Reading | undefined)[]): Promise<void> {
  const updatedAt = toLocalIso(new Date())
  await repo().saveReadings(
    writes.map((w, i) => ({ ...(before[i] ?? { ...w, deleted: true }), updatedAt })),
  )
  await refresh()
}

/** Records a new reading (rules 1, 3 and 4); returns the errors if it is refused. */
export function recordReading(input: NewReadingInput): Promise<Applied> {
  return apply(planNewReading(app.readings, input, { now: new Date(), newId: newReadingId }))
}

export function editReading(id: string, changes: Partial<ReadingDraft>): Promise<Applied> {
  return apply(planEditReading(app.readings, id, changes, new Date()))
}

export function deleteReading(id: string): Promise<Applied> {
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
