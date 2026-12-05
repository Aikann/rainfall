/**
 * Talks to the Apps Script backup (apps-script/Code.gs). Requests are POSTs
 * with a text/plain JSON body: a "simple" request, so the browser sends no
 * CORS preflight, which Apps Script cannot answer.
 */
import type { Reading, Settings } from '../domain'
import type { BackupConfig } from './setup-code'

/** The ids of every row of the backup, deleted readings included. */
export type BackupSummary = { ids: string[] }
export type BackupExport = { readings: unknown[]; settings: Record<string, unknown> }

/** Why a backup request failed, for the messages shown to the user. */
export type BackupErrorKind =
  | 'offline'
  | 'unauthorized'
  | 'not-set-up'
  | 'server'
  /** The backup's readings and this phone's cannot be merged (overlaps). */
  | 'conflict'

export class BackupError extends Error {
  readonly kind: BackupErrorKind
  constructor(kind: BackupErrorKind, message: string) {
    super(message)
    this.name = 'BackupError'
    this.kind = kind
  }
}

export type BackupClient = {
  upsert(readings: readonly Reading[]): Promise<void>
  putSettings(settings: Omit<Settings, 'backup'>): Promise<void>
  summary(): Promise<BackupSummary>
  export(): Promise<BackupExport>
}

const TIMEOUT_MS = 30_000

export function createBackupClient(
  config: BackupConfig,
  fetchFn: typeof fetch = fetch,
): BackupClient {
  async function call(action: string, body: Record<string, unknown> = {}) {
    let response: Response
    try {
      response = await fetchFn(config.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...body, secret: config.secret, action }),
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (error) {
      throw new BackupError('offline', error instanceof Error ? error.message : String(error))
    }
    if (!response.ok) throw new BackupError('server', `HTTP ${response.status}`)
    let data: Record<string, unknown>
    try {
      data = (await response.json()) as Record<string, unknown>
    } catch {
      // A Google sign-in or error page instead of JSON: the deployment is wrong.
      throw new BackupError('not-set-up', 'The backup did not answer with JSON')
    }
    if (data.ok !== true) {
      const error = String(data.error ?? 'server')
      const kind: BackupErrorKind =
        error === 'unauthorized'
          ? 'unauthorized'
          : error === 'not-set-up'
            ? 'not-set-up'
            : error === 'busy'
              ? 'offline'
              : 'server'
      throw new BackupError(kind, String(data.message ?? error))
    }
    return data
  }

  return {
    async upsert(readings) {
      await call('upsert', { readings })
    },
    async putSettings(settings) {
      await call('putSettings', { settings })
    },
    async summary() {
      const data = await call('summary')
      const ids = Array.isArray(data.ids) ? data.ids : []
      return { ids: ids.filter((id): id is string => typeof id === 'string') }
    },
    async export() {
      const data = await call('export')
      return {
        readings: Array.isArray(data.readings) ? data.readings : [],
        settings:
          typeof data.settings === 'object' && data.settings !== null
            ? (data.settings as Record<string, unknown>)
            : {},
      }
    },
  }
}
