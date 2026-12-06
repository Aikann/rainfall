import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clock } from '../clock.svelte'
import { daysBetween, type DailyRain, type DayKey, type Place } from '../domain'
import {
  FRANCE_FIRST_HOUR,
  FRANCE_RETRY_MS,
  franceRain,
  REFERENCE_TOWN_COUNT,
  setFranceClient,
} from './france.svelte'
import { WeatherError, type ManyPlacesWeatherClient } from './open-meteo'

const start = new Date(2026, 11, 5, 12).getTime()
const DAY = 24 * 60 * 60_000

/** A fake Open-Meteo: town i gets i mm a day, or fails while `failing`. */
function fakeClient() {
  const fake = {
    calls: [] as { count: number; from: DayKey; to: DayKey }[],
    failing: false,
    /** Days left unknown in the answers. */
    missing: [] as DayKey[],
    client: {
      historyOfPlaces: async (places: readonly Place[], from: DayKey, to: DayKey) => {
        fake.calls.push({ count: places.length, from, to })
        if (fake.failing) throw new WeatherError('offline')
        const days = daysBetween(from, to).filter((day) => !fake.missing.includes(day))
        return places.map((_, i): DailyRain => Object.fromEntries(days.map((day) => [day, i])))
      },
    } satisfies ManyPlacesWeatherClient,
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
  setFranceClient(fake.client)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('France rain', () => {
  it('fetches every town at once, from 1 December of last year to yesterday', async () => {
    const year = franceRain('2026-01-01', '2026-12-04')
    expect(year.status).toBe('loading')
    expect(franceRain('2026-01-01', '2026-12-04')).toBe(year)
    await settle()
    expect(fake.calls).toEqual([
      { count: REFERENCE_TOWN_COUNT, from: '2025-12-01', to: '2026-12-04' },
    ])
    expect(year.status).toBe('ready')
    expect(year.towns).toHaveLength(REFERENCE_TOWN_COUNT)
    expect(year.towns[0]!.place.name).toBe('Lille')
    expect(Object.keys(year.towns[3]!.rain)).toHaveLength(338)
    expect(year.towns[3]!.rain['2026-06-01']).toBe(3)

    // Other periods are answered at once from what was fetched.
    const week = franceRain('2026-11-28', '2026-12-04')
    expect(week.status).toBe('ready')
    expect(Object.keys(week.towns[0]!.rain)).toEqual(daysBetween('2026-11-28', '2026-12-04'))
    await settle()
    expect(fake.calls).toHaveLength(1)
  })

  it('never fetches twice at once', async () => {
    franceRain('2026-12-04', '2026-12-04')
    franceRain('2026-12-01', '2026-12-04')
    const year = franceRain('2026-01-01', '2026-12-04')
    await settle()
    expect(fake.calls).toHaveLength(1)
    expect(year.status).toBe('ready')
  })

  it('fetches at most once a day, and keeps it across visits', async () => {
    franceRain('2026-12-04', '2026-12-04')
    await settle()
    expect(store.size).toBe(1)

    // A new visit the same day: read from storage, nothing fetched.
    setFranceClient(fake.client)
    const again = franceRain('2026-11-01', '2026-11-30')
    expect(again.status).toBe('ready')
    await settle()
    expect(fake.calls).toHaveLength(1)

    // The next day, yesterday is missing: fetched again, storage replaced.
    setNow(start + DAY)
    const tomorrow = franceRain('2026-12-05', '2026-12-05')
    expect(tomorrow.status).toBe('loading')
    // Older days are still answered at once.
    expect(franceRain('2026-12-04', '2026-12-04').status).toBe('ready')
    await settle()
    expect(tomorrow.status).toBe('ready')
    expect(fake.calls[1]).toMatchObject({ from: '2025-12-01', to: '2026-12-05' })
    expect(store.size).toBe(1)
  })

  it('covers last year whole on 1 January, and earlier days when asked', async () => {
    setNow(new Date(2027, 0, 1, 9).getTime())
    franceRain('2026-01-01', '2026-12-31')
    await settle()
    expect(fake.calls[0]).toMatchObject({ from: '2025-12-01', to: '2026-12-31' })

    const older = franceRain('2025-06-01', '2025-06-30')
    expect(older.status).toBe('loading')
    await settle()
    expect(fake.calls[1]).toMatchObject({ from: '2025-06-01', to: '2026-12-31' })
    expect(older.status).toBe('ready')
  })

  it('is ready only when every town knows every day', async () => {
    fake.missing = ['2026-12-02']
    const week = franceRain('2026-11-28', '2026-12-04')
    await settle()
    expect(week.status).toBe('error')
    // Final until tomorrow: not fetched again.
    franceRain('2026-11-28', '2026-12-04')
    franceRain('2026-12-01', '2026-12-03')
    await settle()
    expect(fake.calls).toHaveLength(1)
    // Days around the gap are fine.
    expect(franceRain('2026-12-03', '2026-12-04').status).toBe('ready')
  })

  it('refuses today and the future', () => {
    expect(franceRain('2026-12-01', '2026-12-05').status).toBe('error')
    expect(franceRain('2026-12-04', '2026-12-01').status).toBe('error')
    expect(fake.calls).toHaveLength(0)
  })

  it('asks again on a later call after a failure, not in a loop', async () => {
    fake.failing = true
    const first = franceRain('2026-12-01', '2026-12-04')
    const other = franceRain('2026-01-01', '2026-12-04')
    await settle()
    expect(first.status).toBe('error')
    expect(other.status).toBe('error')
    expect(fake.calls).toHaveLength(1)
    await settle()
    expect(fake.calls).toHaveLength(1)

    fake.failing = false
    // Not straight away: only once the wait after a failure is over.
    setNow(start + FRANCE_RETRY_MS - 60_000)
    expect(franceRain('2026-12-01', '2026-12-04')).toBe(first)
    await settle()
    expect(fake.calls).toHaveLength(1)

    setNow(start + FRANCE_RETRY_MS)
    const retry = franceRain('2026-12-01', '2026-12-04')
    expect(retry).not.toBe(first)
    expect(retry.status).toBe('loading')
    await settle()
    expect(retry.status).toBe('ready')
    expect(fake.calls).toHaveLength(2)
    expect(franceRain('2026-12-01', '2026-12-04')).toBe(retry)
  })

  it('waits for the morning before fetching yesterday', async () => {
    setNow(new Date(2026, 11, 5, 3).getTime())
    const night = franceRain('2026-12-01', '2026-12-04')
    expect(night.status).toBe('error')
    await settle()
    expect(fake.calls).toHaveLength(0)

    setNow(new Date(2026, 11, 5, FRANCE_FIRST_HOUR).getTime())
    const morning = franceRain('2026-12-01', '2026-12-04')
    await settle()
    expect(morning.status).toBe('ready')
    expect(fake.calls).toHaveLength(1)
  })

  it('still works in memory when storage is full', async () => {
    storageFull = true
    const week = franceRain('2026-11-28', '2026-12-04')
    await settle()
    expect(week.status).toBe('ready')
    expect(store.size).toBe(0)
    expect(franceRain('2026-11-01', '2026-11-30').status).toBe('ready')
    await settle()
    expect(fake.calls).toHaveLength(1)
  })
})
