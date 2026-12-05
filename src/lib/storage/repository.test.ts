import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { date, reading } from '../domain/test-fixtures'
import { DEFAULT_SETTINGS, DEMO_DB_NAME, OverlapError, Repository } from './repository'

let dbCount = 0
const opened: Repository[] = []

async function openRepo(): Promise<Repository> {
  const repo = await Repository.open(`test-${++dbCount}`)
  opened.push(repo)
  return repo
}

afterEach(() => {
  for (const repo of opened.splice(0)) repo.close()
})

describe('settings', () => {
  it('start with the defaults: no first name, 1 mm threshold, large text', async () => {
    const repo = await openRepo()
    expect(await repo.getSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('are merged on update, persisted and queued for the backup', async () => {
    const repo = await openRepo()
    await repo.updateSettings({ firstName: 'Alex' }, date('2026-04-01 10:00'))
    await repo.updateSettings({ textSize: 'x-large' }, date('2026-04-01 10:05'))
    expect(await repo.getSettings()).toMatchObject({ firstName: 'Alex', textSize: 'x-large' })
    expect((await repo.listOutbox()).map((e) => e.key)).toEqual(['settings'])
  })
})

describe('readings', () => {
  const monday = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)
  const tuesday = reading('2026-04-07 08:00', '2026-04-08 08:00', 1)

  it('are saved, listed and queued for the backup', async () => {
    const repo = await openRepo()
    await repo.saveReadings([monday, tuesday])
    expect((await repo.listReadings()).map((r) => r.id).sort()).toEqual(
      [monday.id, tuesday.id].sort(),
    )
    expect((await repo.listOutbox()).map((e) => e.key).sort()).toEqual(
      [`reading:${monday.id}`, `reading:${tuesday.id}`].sort(),
    )
  })

  it('saving a reading again replaces it and queues it once', async () => {
    const repo = await openRepo()
    await repo.saveReadings([monday])
    await repo.saveReadings([{ ...monday, amountMm: 9 }])
    expect(await repo.listReadings()).toMatchObject([{ id: monday.id, amountMm: 9 }])
    expect(await repo.listOutbox()).toHaveLength(1)
  })

  it('a write that would create overlapping readings is refused and writes nothing', async () => {
    const repo = await openRepo()
    await repo.saveReadings([monday])
    const overlapping = reading('2026-04-07 06:00', '2026-04-08 08:00', 1)
    await expect(repo.saveReadings([tuesday, overlapping])).rejects.toBeInstanceOf(OverlapError)
    expect((await repo.listReadings()).map((r) => r.id)).toEqual([monday.id])
  })

  it('deleted readings do not count as overlapping', async () => {
    const repo = await openRepo()
    await repo.saveReadings([monday])
    const replacement = reading('2026-04-06 08:00', '2026-04-07 18:00', 5)
    await repo.saveReadings([{ ...monday, deleted: true }, replacement])
    expect(await repo.listReadings()).toHaveLength(2)
  })
})

describe('outbox', () => {
  const monday = reading('2026-04-06 08:00', '2026-04-07 08:00', 2)

  it('acknowledged entries are removed', async () => {
    const repo = await openRepo()
    await repo.saveReadings([monday], date('2026-04-07 08:00'))
    await repo.acknowledgeOutbox(await repo.listOutbox())
    expect(await repo.listOutbox()).toEqual([])
  })

  it('an entry queued again during the upload stays in the outbox', async () => {
    const repo = await openRepo()
    await repo.saveReadings([monday], date('2026-04-07 08:00'))
    const sent = await repo.listOutbox()
    await repo.saveReadings([{ ...monday, amountMm: 3 }], date('2026-04-07 08:01'))
    await repo.acknowledgeOutbox(sent)
    expect(await repo.listOutbox()).toHaveLength(1)
  })
})

describe('demo database', () => {
  it('never queues anything for the backup', async () => {
    const demo = await Repository.open(DEMO_DB_NAME)
    try {
      await demo.saveReadings([reading('2026-04-01 08:00', '2026-04-02 08:00', 2)])
      await demo.updateSettings({ firstName: 'Démo' })
      expect(demo.backedUp).toBe(false)
      expect(await demo.listOutbox()).toEqual([])
      expect(await demo.listReadings()).toHaveLength(1)
    } finally {
      demo.close()
      indexedDB.deleteDatabase(DEMO_DB_NAME)
    }
  })
})

describe('restore from the backup', () => {
  it('writes the merge result at once, keeping pending changes queued', async () => {
    const repo = await openRepo()
    const pending = reading('2026-03-01 08:00', '2026-03-02 08:00', 1)
    await repo.saveReadings([pending])
    const fromBackup = reading('2026-04-01 08:00', '2026-04-02 08:00', 2)
    const localOnly = reading('2026-04-02 08:00', '2026-04-03 08:00', 3)
    let seen: string[] = []
    await repo.restore((local) => {
      seen = local.readings.map((r) => r.id)
      expect(local.settingsPending).toBe(false)
      return {
        readings: [pending, fromBackup, localOnly],
        toSend: [localOnly],
        settings: { ...local.settings, firstName: 'Camille' },
      }
    })
    expect(seen).toEqual([pending.id])
    expect(await repo.listReadings()).toHaveLength(3)
    expect((await repo.getSettings()).firstName).toBe('Camille')
    expect((await repo.listOutbox()).map((e) => e.key).sort()).toEqual(
      [`reading:${localOnly.id}`, `reading:${pending.id}`].sort(),
    )
  })

  it('refuses overlapping readings and keeps the current data', async () => {
    const repo = await openRepo()
    const kept = reading('2026-03-01 08:00', '2026-03-02 08:00', 1)
    await repo.saveReadings([kept])
    await expect(
      repo.restore((local) => ({
        readings: [
          reading('2026-04-01 08:00', '2026-04-02 08:00', 2),
          reading('2026-04-01 20:00', '2026-04-02 20:00', 2),
        ],
        settings: local.settings,
        toSend: [],
      })),
    ).rejects.toThrow(OverlapError)
    expect(await repo.listReadings()).toEqual([kept])
  })

  it('queues readings again on demand', async () => {
    const repo = await openRepo()
    const a = reading('2026-03-01 08:00', '2026-03-02 08:00', 1)
    await repo.saveReadings([a])
    await repo.acknowledgeOutbox(await repo.listOutbox())
    await repo.requeue(undefined, true)
    expect((await repo.listOutbox()).map((e) => e.key).sort()).toEqual(
      [`reading:${a.id}`, 'settings'].sort(),
    )
  })
})

describe('outbox acknowledgement', () => {
  it('a change queued again in the same second is not lost', async () => {
    const repo = await openRepo()
    const a = reading('2026-03-01 08:00', '2026-03-02 08:00', 1)
    const now = date('2026-03-02 08:00')
    await repo.saveReadings([a], now)
    const sent = await repo.listOutbox()
    await repo.saveReadings([{ ...a, amountMm: 9 }], now)
    await repo.acknowledgeOutbox(sent)
    expect(await repo.listOutbox()).toHaveLength(1)
  })
})

describe('restore', () => {
  it('replaces every reading and the settings, with nothing left to back up', async () => {
    const repo = await openRepo()
    await repo.saveReadings([reading('2026-04-06 08:00', '2026-04-07 08:00', 2)])
    const restored = reading('2025-01-01 08:00', '2025-01-02 08:00', 7)
    await repo.replaceAll({
      readings: [restored],
      settings: { ...DEFAULT_SETTINGS, firstName: 'Alex' },
    })
    expect(await repo.listReadings()).toEqual([restored])
    expect((await repo.getSettings()).firstName).toBe('Alex')
    expect(await repo.listOutbox()).toEqual([])
  })
})

describe('persistence', () => {
  it('data survives closing and reopening the database', async () => {
    const name = `test-${++dbCount}`
    const first = await Repository.open(name)
    await first.updateSettings({ firstName: 'Alex' })
    first.close()
    const second = await Repository.open(name)
    opened.push(second)
    expect((await second.getSettings()).firstName).toBe('Alex')
  })
})
