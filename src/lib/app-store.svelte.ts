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
import {
  BackupError,
  createBackupClient,
  flushOutbox,
  mergeRestore,
  parseBackupReading,
  parseBackupSettings,
  type BackupConfig,
  type BackupErrorKind,
} from './backup'
import { DEFAULT_SETTINGS, DEMO_DB_NAME, Repository, requestPersistentStorage } from './storage'

/** State of the online backup, for the status shown to the user. */
export type BackupState = {
  /** `off`: not configured, or demo mode. */
  status: 'off' | 'idle' | 'syncing' | 'error'
  error?: BackupErrorKind
  /** Last time everything was sent (this session only). */
  lastSyncAt?: Date
  /** Readings in the backup that this phone does not have (loss detection). */
  missingLocally: number
}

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
  backup: BackupState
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
  backup: { status: 'off', missingLocally: 0 },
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
    startBackup()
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
  void syncBackup()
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
  void syncBackup()
  return { ...plan, undo: () => restore(plan.writes, before) }
}

/** Undoes writes: changed readings get their previous version back, new ones are deleted. */
async function restore(writes: Reading[], before: (Reading | undefined)[]): Promise<void> {
  const updatedAt = toLocalIso(new Date())
  await repo().saveReadings(
    writes.map((w, i) => ({ ...(before[i] ?? { ...w, deleted: true }), updatedAt })),
  )
  await refresh()
  void syncBackup()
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

// ---------------------------------------------------------------- Backup

const RETRY_MS = 5 * 60 * 1000

function backupConfig(): BackupConfig | undefined {
  return app.demo ? undefined : app.settings.backup
}

function errorKind(error: unknown): BackupErrorKind {
  return error instanceof BackupError ? error.kind : 'server'
}

let syncing: Promise<void> | undefined
let syncAgain = false

/**
 * Sends the outbox to the backup. Safe to call often: one run at a time, and
 * a call during a run starts one more run after it.
 */
export async function syncBackup(): Promise<void> {
  const config = backupConfig()
  if (!config) {
    app.backup = { status: 'off', missingLocally: 0 }
    return
  }
  if (syncing) {
    syncAgain = true
    return syncing
  }
  syncing = (async () => {
    do {
      syncAgain = false
      app.backup.status = 'syncing'
      try {
        await flushOutbox(repo(), createBackupClient(config))
        app.backup = { ...app.backup, status: 'idle', error: undefined, lastSyncAt: new Date() }
      } catch (error) {
        app.backup = { ...app.backup, status: 'error', error: errorKind(error) }
        syncAgain = false
      }
      await refresh()
    } while (syncAgain)
  })()
  try {
    await syncing
  } finally {
    syncing = undefined
  }
}

/** Loss detection: does the backup hold readings this phone does not have? */
export async function checkBackup(): Promise<void> {
  const config = backupConfig()
  if (!config) return
  try {
    const { count } = await createBackupClient(config).summary()
    app.backup.missingLocally = Math.max(0, count - app.readings.length)
  } catch (error) {
    app.backup = { ...app.backup, status: 'error', error: errorKind(error) }
  }
}

function startBackup(): void {
  const run = () => void syncBackup().then(checkBackup)
  run()
  addEventListener('online', run)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run()
  })
  setInterval(() => {
    if (app.pendingBackup > 0) void syncBackup()
  }, RETRY_MS)
}

export type BackupResult = { ok: true; restored: number } | { ok: false; error: BackupErrorKind }

/**
 * Brings the backup back onto this phone, merged with what is already here
 * (most recent version of each reading wins; nothing local is lost).
 */
export async function restoreFromBackup(): Promise<BackupResult> {
  const config = backupConfig()
  if (!config) return { ok: false, error: 'not-set-up' }
  try {
    const exported = await createBackupClient(config).export()
    const remote = exported.readings.flatMap((r) => parseBackupReading(r) ?? [])
    const before = app.readings.length
    const merged = mergeRestore(app.readings, remote, toLocalIso(new Date()))
    const local = app.settings
    const settings: Settings = {
      ...local,
      ...parseBackupSettings(exported.settings),
      ...(local.firstName ? { firstName: local.firstName } : {}),
      backup: config,
    }
    await repo().restore({ readings: merged.readings, settings, toSend: merged.toSend })
    await refresh()
    app.backup.missingLocally = 0
    void syncBackup()
    return { ok: true, restored: Math.max(0, app.readings.length - before) }
  } catch (error) {
    await refresh()
    return { ok: false, error: errorKind(error) }
  }
}

/**
 * Checks a setup code's backup, then uses it. On a phone without readings,
 * the backup's readings are brought back at once.
 */
export async function configureBackup(config: BackupConfig): Promise<BackupResult> {
  if (app.demo) return { ok: false, error: 'not-set-up' }
  let count: number
  try {
    count = (await createBackupClient(config).summary()).count
  } catch (error) {
    return { ok: false, error: errorKind(error) }
  }
  await repo().updateSettings({ backup: config })
  await refresh()
  if (count > 0 && app.readings.length === 0) return restoreFromBackup()
  await syncBackup()
  await checkBackup()
  return { ok: true, restored: 0 }
}
