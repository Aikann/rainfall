import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clock } from '../clock.svelte'
import { addDays, dayKeyOf, daysBetween, type DailyRain, type DayKey, type Place } from '../domain'
import { WeatherError, type WeatherClient } from './open-meteo'
import { placeRain, setWeatherClient } from './rain.svelte'

const place: Place = { name: 'Test', latitude: 45, longitude: 5 }
const today = '2026-12-05'
const start = new Date(2026, 11, 5, 12).getTime()
const MINUTE = 60_000

const dry = (from: DayKey, to: DayKey): DailyRain =>
  Object.fromEntries(daysBetween(from, to).map((day) => [day, 0]))

/** A fake Open-Meteo that answers dry days, or fails while `failing`. */
function fakeClient() {
  const fake = {
    calls: { history: 0, recent: 0 },
    failing: false,
    client: {
      searchPlaces: async () => [],
      history: async (_place: Place, from: DayKey, to: DayKey) => {
        fake.calls.history++
        if (fake.failing) throw new WeatherError('offline')
        return dry(from, to)
      },
      recentAndForecast: async (_place: Place, pastDays: number) => {
        fake.calls.recent++
        if (fake.failing) throw new WeatherError('server')
        const day = dayKeyOf(clock.now)
        return dry(addDays(day, -pastDays), addDays(day, 5))
      },
    } satisfies WeatherClient,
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

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  })
  vi.useFakeTimers({ toFake: ['Date'] })
  setNow(start)
  fake = fakeClient()
  setWeatherClient(fake.client)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('place rain', () => {
  it('returns the same request until a quarter of an hour passes', async () => {
    const first = placeRain(place, '2026-11-01', '2026-11-30')
    expect(first.status).toBe('loading')
    expect(first.fetching).toBe(true)
    expect(placeRain(place, '2026-11-01', '2026-11-30')).toBe(first)
    await settle()
    expect(first.status).toBe('ready')
    expect(first.fetching).toBe(false)
    expect(first.rain['2026-11-30']).toBe(0)

    setNow(start + 5 * MINUTE)
    expect(placeRain(place, '2026-11-01', '2026-11-30')).toBe(first)

    // A new request, which starts with what the previous one showed.
    setNow(start + 20 * MINUTE)
    const next = placeRain(place, '2026-11-01', '2026-11-30')
    expect(next).not.toBe(first)
    expect(next.status).toBe('ready')
    expect(next.rain['2026-11-30']).toBe(0)
    await settle()
    // Past days are kept: nothing fetched again.
    expect(fake.calls).toEqual({ history: 1, recent: 0 })
  })

  it('fetches the recent days and the forecast again after an hour', async () => {
    placeRain(place, today, addDays(today, 5))
    await settle()
    expect(fake.calls.recent).toBe(1)

    setNow(start + 30 * MINUTE)
    placeRain(place, today, addDays(today, 5))
    await settle()
    expect(fake.calls.recent).toBe(1)

    setNow(start + 61 * MINUTE)
    const later = placeRain(place, today, addDays(today, 5))
    expect(later.status).toBe('ready')
    await settle()
    expect(fake.calls.recent).toBe(2)
    expect(later.fetching).toBe(false)
  })

  it('asks again after a failure, without going back to loading', async () => {
    fake.failing = true
    const failed = placeRain(place, '2026-11-01', '2026-11-30')
    await settle()
    expect(failed.status).toBe('error')
    expect(failed.error).toBe('offline')

    fake.failing = false
    const retry = placeRain(place, '2026-11-01', '2026-11-30')
    expect(retry).not.toBe(failed)
    expect(retry.status).toBe('error')
    expect(retry.error).toBe('offline')
    expect(retry.fetching).toBe(true)
    await settle()
    expect(retry.status).toBe('ready')
    expect(retry.error).toBeUndefined()
    // Then kept as usual.
    expect(placeRain(place, '2026-11-01', '2026-11-30')).toBe(retry)
  })

  it('marks a period only partly cached as fetching until the rest comes', async () => {
    const month = placeRain(place, '2026-11-01', '2026-11-30')
    await settle()
    expect(month.status).toBe('ready')

    // The year: November is cached, the rest is not yet.
    const year = placeRain(place, '2026-01-01', '2026-12-04')
    expect(year.status).toBe('ready')
    expect(year.fetching).toBe(true)
    expect(year.rain['2026-11-15']).toBe(0)
    expect(year.rain['2026-03-15']).toBeUndefined()
    await settle()
    expect(year.fetching).toBe(false)
    expect(year.rain['2026-03-15']).toBe(0)
  })

  it('forgets the oldest requests', async () => {
    const first = placeRain(place, '2025-01-01', '2025-01-31')
    for (let i = 1; i <= 60; i++) placeRain(place, '2025-01-01', addDays('2025-01-31', i))
    await settle()
    expect(placeRain(place, '2025-01-01', '2025-01-31')).not.toBe(first)
  })
})
