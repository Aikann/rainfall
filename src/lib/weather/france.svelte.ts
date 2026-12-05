/**
 * Rain estimates for a fixed list of reference towns across France, for the
 * « France » anecdotes (« parmi 40 grandes villes de France… »). Open-Meteo
 * cannot rank all of France; a fixed, well-spread list is honest and cheap
 * (one multi-location request a day, cached).
 *
 * Interface shared by the anecdote engine; the implementation fills it in.
 */
import type { DailyRain, DayKey, Place } from '../domain'

/** Number of reference towns, as said in the sentences. */
export const REFERENCE_TOWN_COUNT = 40

export type ReferenceTownRain = { place: Place; rain: DailyRain }

export class FranceRain {
  /** `ready` only when every town covers the requested days. */
  status = $state<'loading' | 'ready' | 'error'>('loading')
  towns = $state<ReferenceTownRain[]>([])
}

/**
 * Estimates of every reference town from `from` to `to` (past days only:
 * `to` at most yesterday). Call it from a `$derived`: the same request
 * returns the same object.
 */
export function franceRain(from: DayKey, to: DayKey): FranceRain {
  void from
  void to
  const result = new FranceRain()
  result.status = 'error'
  return result
}
