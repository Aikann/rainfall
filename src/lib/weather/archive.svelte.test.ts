import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clock } from '../clock.svelte'
import type { DayKey, Place } from '../domain'
import { ARCHIVE_RETRY_MS, archiveRain, setArchiveClient } from './archive.svelte'
import { WeatherError, type ArchiveDailyClient } from './open-meteo'

const start = new Date(2026, 11, 5, 12).getTime()

const brest: Place = { name: 'Brest', latitude: 48.39, longitude: -4.49 }
const lyon: Place = { name: 'Lyon', latitude: 45.76, longitude: 4.84 }

/** A fake archive: 2 mm on the first day asked, or a failure while `failing`. */
function fakeClient() {
  const fake = {
    calls: [] as { place: string; from: DayKey; to: DayKey }[],
    failing: false,
    client: {
      archiveDaily: async (place: Place, from: DayKey, to: DayKey) => {
        fake.calls.push({ place: place.name ?? '', from, to })
        if (fake.failing) throw new WeatherError('offline')
        return { [from]: 2 }
      },
    } satisfies ArchiveDailyClient,
  }
  return fake
}

function setNow(ms: number): void {
  vi.setSystemTime(ms)
  clock.now = new Date(ms)
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

let fake: ReturnType<typeof fakeClient>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  setNow(start)
  fake = fakeClient()
  setArchiveClient(fake.client)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('archive rain', () => {
  it('fetches a whole year once, and returns the same object for the same place and year', async () => {
    const rain = archiveRain(brest, 1985)
    expect(rain.status).toBe('loading')
    expect(archiveRain({ ...brest, name: 'Brest (29)' }, 1985)).toBe(rain)
    await settle()
    expect(fake.calls).toEqual([{ place: 'Brest', from: '1985-01-01', to: '1985-12-31' }])
    expect(rain.status).toBe('ready')
    expect(rain.rain).toEqual({ '1985-01-01': 2 })

    setNow(start + 60 * 60_000)
    expect(archiveRain(brest, 1985)).toBe(rain)
    await settle()
    expect(fake.calls).toHaveLength(1)

    // Another year or another town is another request.
    archiveRain(brest, 1986)
    archiveRain(lyon, 1985)
    await settle()
    expect(fake.calls).toHaveLength(3)
  })

  it('never fetches the same year twice at once', async () => {
    archiveRain(brest, 1985)
    archiveRain(brest, 1985)
    await settle()
    expect(fake.calls).toHaveLength(1)
  })

  it('after a failure, asks again at the next look, not at once', async () => {
    fake.failing = true
    const rain = archiveRain(brest, 1985)
    await settle()
    expect(rain.status).toBe('error')
    expect(rain.error).toBe('offline')

    expect(archiveRain(brest, 1985)).toBe(rain)
    await settle()
    expect(fake.calls).toHaveLength(1)

    fake.failing = false
    setNow(start + ARCHIVE_RETRY_MS)
    expect(archiveRain(brest, 1985)).toBe(rain)
    await Promise.resolve()
    expect(rain.status).toBe('loading')
    await settle()
    expect(fake.calls).toHaveLength(2)
    expect(rain.status).toBe('ready')
    expect(rain.error).toBeUndefined()
  })

  it('forgets the oldest years looked at beyond thirty', async () => {
    for (let year = 1950; year < 1981; year++) archiveRain(brest, year)
    await settle()
    expect(fake.calls).toHaveLength(31)
    archiveRain(brest, 1980)
    await settle()
    expect(fake.calls).toHaveLength(31)
    archiveRain(brest, 1950)
    await settle()
    expect(fake.calls).toHaveLength(32)
  })
})
