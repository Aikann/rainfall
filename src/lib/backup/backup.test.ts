import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reading } from '../domain/test-fixtures'
import { Repository } from '../storage'
import { BackupError, createBackupClient, type BackupClient } from './client'
import { decodeSetupCode, encodeSetupCode } from './setup-code'
import { flushOutbox, mergeRestore, parseBackupReading, parseBackupSettings } from './sync'

const URL_OK = 'https://script.google.com/macros/s/AKfy-example_ID/exec'

describe('setup code', () => {
  it('round-trips the address and the secret, ignoring spaces added by messages', () => {
    const code = encodeSetupCode({ url: URL_OK, secret: 's3cr3t-é-value' })
    expect(code).toMatch(/^RAIN1-[\w-]+$/)
    const spaced = `  ${code.slice(0, 10)}\n${code.slice(10)} `
    expect(decodeSetupCode(spaced)).toEqual({ url: URL_OK, secret: 's3cr3t-é-value' })
  })

  it('refuses codes that are malformed or point elsewhere than Apps Script', () => {
    expect(decodeSetupCode('')).toBeNull()
    expect(decodeSetupCode('RAIN1-%%%')).toBeNull()
    expect(decodeSetupCode('hello')).toBeNull()
    expect(
      decodeSetupCode(encodeSetupCode({ url: 'https://evil.example/exec', secret: '12345678' })),
    ).toBeNull()
    expect(decodeSetupCode(encodeSetupCode({ url: URL_OK, secret: 'short' }))).toBeNull()
  })
})

describe('backup client', () => {
  const config = { url: URL_OK, secret: 'secret-123' }
  const answer = (body: unknown, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status }))

  it('posts the secret and the action as plain text JSON', async () => {
    const fetchFn = answer({ ok: true, count: 3, lastUpdatedAt: '2026-04-02T08:00:00+02:00' })
    const summary = await createBackupClient(config, fetchFn).summary()
    expect(summary).toEqual({ count: 3, lastUpdatedAt: '2026-04-02T08:00:00+02:00' })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(URL_OK)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['Content-Type']).toMatch(/^text\/plain/)
    expect(JSON.parse(String(init.body))).toEqual({ secret: 'secret-123', action: 'summary' })
  })

  it('reports why a request failed', async () => {
    const fail = async (fetchFn: typeof fetch) =>
      createBackupClient(config, fetchFn)
        .summary()
        .catch((e: BackupError) => e.kind)
    expect(await fail(answer({ ok: false, error: 'unauthorized' }))).toBe('unauthorized')
    expect(await fail(answer({ ok: false, error: 'not-set-up' }))).toBe('not-set-up')
    expect(await fail(answer({}, 500))).toBe('server')
    expect(await fail(vi.fn(async () => new Response('<html>Sign in</html>')))).toBe('not-set-up')
    expect(
      await fail(
        vi.fn(async () => {
          throw new TypeError('Load failed')
        }),
      ),
    ).toBe('offline')
  })
})

describe('reading and settings from the backup', () => {
  const r = reading('2026-04-01 08:00', '2026-04-02 08:00', 2.5)

  it('accepts what the script exports and rejects broken rows', () => {
    expect(parseBackupReading({ ...r, comment: 'Orage', snowDepthCm: 3 })).toEqual({
      ...r,
      comment: 'Orage',
      snowDepthCm: 3,
    })
    expect(parseBackupReading({ ...r, start: 'yesterday' })).toBeNull()
    expect(parseBackupReading({ ...r, amountMm: -1 })).toBeNull()
    expect(parseBackupReading({ ...r, kind: 'guess' })).toBeNull()
    expect(parseBackupReading(null)).toBeNull()
  })

  it('keeps only known, well-formed settings', () => {
    expect(
      parseBackupSettings({
        firstName: 'Camille',
        textSize: 'huge',
        rainyDayThresholdMm: 0.5,
        x: 1,
      }),
    ).toEqual({ firstName: 'Camille', rainyDayThresholdMm: 0.5 })
  })
})

describe('sending the outbox', () => {
  let n = 0
  const opened: Repository[] = []
  afterEach(() => opened.splice(0).forEach((repo) => repo.close()))
  const openRepo = async () => {
    const repo = await Repository.open(`backup-test-${++n}`)
    opened.push(repo)
    return repo
  }
  const fakeClient = () => {
    const sent = { readings: [] as unknown[], settings: [] as unknown[] }
    const client: BackupClient = {
      upsert: async (readings) => void sent.readings.push(...readings),
      putSettings: async (settings) => void sent.settings.push(settings),
      summary: async () => ({ count: 0, lastUpdatedAt: null }),
      export: async () => ({ readings: [], settings: {} }),
    }
    return { client, sent }
  }

  it('sends the queued readings and settings, without the backup configuration, then empties the outbox', async () => {
    const repo = await openRepo()
    const monday = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)
    await repo.saveReadings([monday])
    await repo.updateSettings({ firstName: 'Camille', backup: { url: URL_OK, secret: 'x' } })
    const { client, sent } = fakeClient()

    expect(await flushOutbox(repo, client)).toBe(2)
    expect(sent.readings).toEqual([monday])
    expect(sent.settings).toEqual([expect.objectContaining({ firstName: 'Camille' })])
    expect(sent.settings[0]).not.toHaveProperty('backup')
    expect(await repo.listOutbox()).toEqual([])
    expect(await flushOutbox(repo, client)).toBe(0)
  })

  it('keeps the outbox when the backup cannot be reached', async () => {
    const repo = await openRepo()
    await repo.saveReadings([reading('2026-04-06 08:00', '2026-04-07 08:00', 2)])
    const client: BackupClient = {
      ...fakeClient().client,
      upsert: async () => {
        throw new BackupError('offline', 'Load failed')
      },
    }
    await expect(flushOutbox(repo, client)).rejects.toThrow(BackupError)
    expect(await repo.listOutbox()).toHaveLength(1)
  })
})

describe('restoring from the backup', () => {
  const now = '2026-04-10T09:00:00+02:00'
  const a = reading('2026-04-01 08:00', '2026-04-02 08:00', 2, { id: 'a' })
  const b = reading('2026-04-02 08:00', '2026-04-03 08:00', 0, { id: 'b' })

  it('brings back everything on an empty phone', () => {
    expect(mergeRestore([], [a, b], now)).toEqual({ readings: [a, b], toSend: [] })
  })

  it('keeps the most recent version of each reading and sends local changes again', () => {
    const newerLocal = { ...a, amountMm: 3, updatedAt: '2026-04-05T08:00:00+02:00' }
    const result = mergeRestore([newerLocal], [a, b], now)
    expect(result.readings).toEqual([newerLocal, b])
    expect(result.toSend).toEqual([newerLocal])
  })

  it('a reading made on a new phone that overlaps the backup is set aside', () => {
    const overlapping = reading('2026-04-02 20:00', '2026-04-03 09:00', 4, { id: 'new' })
    const result = mergeRestore([overlapping], [a, b], now)
    const kept = result.readings.find((r) => r.id === 'new')
    expect(kept).toMatchObject({ deleted: true, updatedAt: now })
    expect(result.toSend).toEqual([kept])
  })
})
