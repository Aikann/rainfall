/**
 * Plausible fake readings for the demo mode (`?demo` in the address), so the
 * history screens can be tried without real data. Deterministic: the same
 * seed and dates always give the same readings.
 */
import { createReading, roundMm, toLocalIso, type Reading } from './domain'

/** Small seeded pseudo-random generator (mulberry32). */
function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Chance of rain in a day, by month (0 = January): wetter in autumn and winter. */
const RAIN_CHANCE = [0.45, 0.4, 0.38, 0.38, 0.4, 0.3, 0.25, 0.25, 0.32, 0.45, 0.5, 0.48]

/**
 * Daily readings at about 8 am from 1 January of the year before `until`'s
 * year up to `until`, with a few realistic quirks: a holiday covered by one
 * multi-day reading, a week without any reading, snow in winter, comments.
 */
export function demoReadings(until: Date, seed = 42): Reading[] {
  const rand = random(seed)
  const readings: Reading[] = []
  let id = 0
  const add = (start: Date, end: Date, amountMm: number, extra: Partial<Reading> = {}) =>
    readings.push({
      ...createReading(
        { start: toLocalIso(start), end: toLocalIso(end), amountMm, kind: 'measured', snow: false },
        { id: `demo-${++id}`, now: end },
      ),
      ...extra,
    })

  const firstYear = until.getFullYear() - 1
  let start = new Date(firstYear, 0, 1, 8, 0)
  while (true) {
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, 8, rand() * 40)
    if (end > until) break
    const month = start.getMonth()
    const day = start.getDate()

    // A summer holiday: one reading for two weeks; a week in spring not covered at all.
    if (month === 7 && day === 1) {
      const back = new Date(start.getFullYear(), 7, 15, 10, 0)
      if (back > until) break
      add(start, back, roundMm(8 + rand() * 20), { comment: 'Retour de vacances' })
      start = back
      continue
    }
    if (month === 3 && day === 10) {
      start = new Date(start.getFullYear(), 3, 17, 8, 0)
      continue
    }

    const rains = rand() < RAIN_CHANCE[month]
    const amount = rains ? roundMm(Math.max(0.2, -Math.log(1 - rand()) * 4.5)) : 0
    const snow = rains && (month <= 1 || month === 11) && rand() < 0.25
    add(start, end, amount, {
      ...(snow ? { snow: true, snowDepthCm: Math.round(rand() * 8) + 1 } : {}),
      ...(amount > 20 ? { comment: 'Gros orage' } : {}),
    })
    start = end
  }
  return readings
}
