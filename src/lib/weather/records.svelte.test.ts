import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clock } from '../clock.svelte'
import type { Place, YearTotal } from '../domain'
import { WeatherError, type ArchiveWeatherClient } from './open-meteo'
import { placeRecords, RECORDS_RETRY_MS, setRecordsClient } from './records.svelte'

const start = new Date(2026, 11, 5, 12).getTime()
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const brest: Place = { name: 'Brest', latitude: 48.39, longitude: -4.49 }
const lyon: Place = { name: 'Lyon', latitude: 45.76, longitude: 4.84 }

/** A fake archive: year y gets y − 1000 mm, or it fails while `failing`. */
function fakeClient() {
  const fake = {
    calls: [] as { place: string; toYear: number }[],
    failing: false,
    /** Years left out of the answers (not archived yet). */
    missing: [] as number[],
    client: {
      yearTotals: async (place: Place, toYear: number) => {
        fake.calls.push({ place: place.name ?? '', toYear })
        if (fake.failing) throw new WeatherError('offline')
        const years: YearTotal[] = []
        for (let year = 1940; year <= toYear; year++) {
          if (!fake.missing.includes(year)) years.push({ year, totalMm: year - 1000 })
        }
        return years
      },
    } satisfies ArchiveWeatherClient,
  }
  return fake
}

function setNow(ms: number): void {
  vi.setSystemTime(ms)
  clock.now = new Date(ms)
}

/** Lets the queued fetches run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

let fake: ReturnType<typeof fakeClient>
let store: Map<string, string>
let storageFull: boolean

beforeEach(() => {
  store = new Map()
  storageFull = false
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (storageFull) throw new DOMException('full', 'QuotaExceededError')
      store.set(key, value)
    },
    removeItem: (key: string) => void store.delete(key),
  })
  vi.useFakeTimers({ toFake: ['Date'] })
  setNow(start)
  fake = fakeClient()
  setRecordsClient(fake.client)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('place records', () => {
  it('fetches up to last year once, and returns the same object for the same place', async () => {
    const records = placeRecords(brest)
    expect(records.status).toBe('loading')
    expect(placeRecords({ ...brest, name: 'Brest (29)' })).toBe(records)
    await settle()
    expect(fake.calls).toEqual([{ place: 'Brest', toYear: 2025 }])
    expect(records.status).toBe('ready')
    expect(records.years).toHaveLength(86)
    expect(records.years.at(-1)).toEqual({ year: 2025, totalMm: 1025 })

    // Every minute the clock ticks: nothing is asked again.
    setNow(start + 5 * MINUTE)
    expect(placeRecords(brest)).toBe(records)
    await settle()
    expect(fake.calls).toHaveLength(1)

    // Another town is another request.
    expect(placeRecords(lyon)).not.toBe(records)
    await settle()
    expect(fake.calls).toHaveLength(2)
  })

  it('never fetches the same place twice at once', async () => {
    placeRecords(brest)
    setNow(start + MINUTE)
    placeRecords(brest)
    await settle()
    expect(fake.calls).toHaveLength(1)
  })

  it('keeps the totals and fetches again only once another year has ended', async () => {
    placeRecords(brest)
    await settle()
    expect(JSON.parse(store.get('rainfall-records:48.390,-4.490')!)).toMatchObject({
      through: 2025,
      fetchedOn: '2026-12-05',
    })

    // The next visit (the app reloaded): shown at once, not fetched.
    setRecordsClient(fake.client)
    setNow(start + 20 * DAY)
    const later = placeRecords(brest)
    expect(later.status).toBe('ready')
    expect(later.years).toHaveLength(86)
    await settle()
    expect(fake.calls).toHaveLength(1)

    // 2026 has ended: asked again, the kept totals stay on screen meanwhile.
    setNow(new Date(2027, 0, 10, 12).getTime())
    expect(placeRecords(brest)).toBe(later)
    expect(later.status).toBe('ready')
    await settle()
    expect(fake.calls.at(-1)).toEqual({ place: 'Brest', toYear: 2026 })
    expect(later.years.at(-1)).toEqual({ year: 2026, totalMm: 1026 })
  })

  it('asks the next day when last year is not archived yet', async () => {
    setNow(new Date(2027, 0, 2, 12).getTime())
    fake.missing = [2026]
    const records = placeRecords(brest)
    await settle()
    expect(records.years.at(-1)!.year).toBe(2025)
    setNow(new Date(2027, 0, 2, 18).getTime())
    placeRecords(brest)
    await settle()
    expect(fake.calls).toHaveLength(1)

    fake.missing = []
    setNow(new Date(2027, 0, 3, 12).getTime())
    placeRecords(brest)
    await settle()
    expect(fake.calls).toHaveLength(2)
    expect(records.years.at(-1)!.year).toBe(2026)
  })

  it('after a failure, asks again no sooner than a quarter of an hour later', async () => {
    fake.failing = true
    const records = placeRecords(brest)
    await settle()
    expect(records.status).toBe('error')
    expect(records.error).toBe('offline')

    setNow(start + RECORDS_RETRY_MS - MINUTE)
    expect(placeRecords(brest)).toBe(records)
    await settle()
    expect(fake.calls).toHaveLength(1)

    fake.failing = false
    setNow(start + RECORDS_RETRY_MS)
    expect(placeRecords(brest)).toBe(records)
    await settle()
    expect(fake.calls).toHaveLength(2)
    expect(records.status).toBe('ready')
    expect(records.error).toBeUndefined()
  })

  it('keeps the totals in memory when the storage is full', async () => {
    storageFull = true
    const records = placeRecords(brest)
    await settle()
    expect(records.status).toBe('ready')
    expect(store.size).toBe(0)
    setNow(start + DAY)
    placeRecords(brest)
    await settle()
    expect(fake.calls).toHaveLength(1)
  })
})
