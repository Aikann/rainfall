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
  reconcile,
  restoreFromBackup as restoreFromBackupData,
  type BackupConfig,
  type BackupErrorKind,
} from './backup'
import {
  DEFAULT_SETTINGS,
  DEMO_DB_NAME,
  OverlapError,
  Repository,
  requestPersistentStorage,
} from './storage'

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

/** A confirmation, optionally with an "Annuler" action; `success` shows a check mark. */
export type Notice = { text: string; undo?: () => Promise<void>; success?: boolean }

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
  // Plain objects: IndexedDB cannot store the proxies of reactive state (e.g. towns).
  await repo().updateSettings($state.snapshot(changes) as Partial<Settings>)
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
export function notify(
  text: string,
  undo?: () => Promise<void>,
  success: boolean = undo !== undefined,
): void {
  app.notice = { text, undo, success }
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
  if (error instanceof OverlapError) return 'conflict'
  return error instanceof BackupError ? error.kind : 'server'
}

/** Backup work (send, restore) runs one task at a time, in order. */
let lock: Promise<unknown> = Promise.resolve()
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = lock.then(task, task)
  lock = run.catch(() => undefined)
  return run
}

let queuedSync: Promise<void> | undefined

/**
 * Sends the outbox, then compares both sides (loss detection, and readings
 * the backup lacks are queued and sent). Safe to call often: calls made
 * before a run starts share it; a call during a run queues one more.
 */
export function syncBackup(): Promise<void> {
  queuedSync ??= exclusive(async () => {
    queuedSync = undefined
    await runSync()
  })
  return queuedSync
}

async function runSync(): Promise<void> {
  const config = backupConfig()
  if (!config) {
    app.backup = { status: 'off', missingLocally: 0 }
    return
  }
  app.backup.status = 'syncing'
  try {
    const client = createBackupClient(config)
    await flushOutbox(repo(), client)
    const { missingLocally, requeued } = await reconcile(repo(), client)
    if (requeued > 0) await flushOutbox(repo(), client)
    app.backup = { status: 'idle', missingLocally, lastSyncAt: new Date() }
  } catch (error) {
    app.backup = { ...app.backup, status: 'error', error: errorKind(error) }
  }
  await refresh()
}

function startBackup(): void {
  const run = () => void syncBackup()
  run()
  addEventListener('online', run)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run()
  })
  setInterval(() => {
    if (app.pendingBackup > 0 || app.backup.status === 'error') run()
  }, RETRY_MS)
}

export type BackupResult =
  { ok: true; restored: number; waiting?: boolean } | { ok: false; error: BackupErrorKind }

async function restoreWith(config: BackupConfig, preferRemoteSettings: boolean) {
  const exported = await createBackupClient(config).export()
  const restored = await restoreFromBackupData(repo(), exported, {
    preferRemoteSettings,
    now: toLocalIso(new Date()),
  })
  await refresh()
  return restored
}

/**
 * Brings the backup back onto this phone, merged with what is already here
 * (most recent version of each reading wins).
 */
export async function restoreFromBackup(): Promise<BackupResult> {
  const config = backupConfig()
  if (!config) return { ok: false, error: 'not-set-up' }
  try {
    const restored = await exclusive(() => restoreWith(config, false))
    void syncBackup()
    return { ok: true, restored }
  } catch (error) {
    await refresh()
    return { ok: false, error: errorKind(error) }
  }
}

/**
 * Uses a setup code. The backup is checked first (a wrong code is refused);
 * without network the code is kept and used as soon as possible. When the
 * backup already holds readings, they are merged in before anything is sent,
 * so its settings and readings are not overwritten by this phone's.
 */
export async function configureBackup(config: BackupConfig): Promise<BackupResult> {
  if (app.demo) return { ok: false, error: 'not-set-up' }
  const previous = app.settings.backup
  const changed = previous?.url !== config.url || previous?.secret !== config.secret
  let remoteCount: number | undefined
  try {
    remoteCount = (await createBackupClient(config).summary()).ids.length
  } catch (error) {
    if (errorKind(error) !== 'offline') return { ok: false, error: errorKind(error) }
  }
  try {
    const restored = await exclusive(async () => {
      await repo().updateSettings({ backup: config })
      // A new sheet must receive everything, not only what changes from now on.
      if (changed) await repo().requeue(undefined, true)
      await refresh()
      return remoteCount ? restoreWith(config, true) : 0
    })
    if (remoteCount === undefined) {
      app.backup = { ...app.backup, status: 'error', error: 'offline' }
      return { ok: true, restored: 0, waiting: true }
    }
    await syncBackup()
    return { ok: true, restored }
  } catch (error) {
    await refresh()
    return { ok: false, error: errorKind(error) }
  }
}
