/**
 * The Open-Meteo estimate in the history screens: which days to ask for,
 * what to draw and the French sentences. Pure, for testing.
 */
import {
  addDays,
  daysBetween,
  type DailyRain,
  type DayKey,
  type GaugeComparison,
  type RainTotal,
} from './domain'
import { formatAmount } from './format'
import { HISTORY_START, type WeatherErrorKind } from './weather/open-meteo'

/** Always shown with the figures, so they are never taken for a measurement. */
export const ESTIMATE_LABEL = 'Open-Meteo (estimation)'

export type DayRange = { from: DayKey; to: DayKey }

/**
 * The days of `from`–`to` that have an estimate: up to yesterday (today is
 * not over, and its reading usually comes tomorrow morning) and not before
 * the start of the archive. `null` when none.
 */
export function estimateRange(from: DayKey, to: DayKey, today: DayKey): DayRange | null {
  const start = from < HISTORY_START ? HISTORY_START : from
  const yesterday = addDays(today, -1)
  const end = to > yesterday ? yesterday : to
  return start <= end ? { from: start, to: end } : null
}

/** The estimate of each day, `null` when unknown or outside `range`. */
export function dailyEstimates(
  days: readonly DayKey[],
  rain: DailyRain,
  range: DayRange,
): (number | null)[] {
  return days.map((day) => (day >= range.from && day <= range.to && day in rain ? rain[day] : null))
}

/** Whether every day of `range` is known. */
export function isComplete(total: RainTotal, range: DayRange): boolean {
  return total.knownDays === daysBetween(range.from, range.to).length
}

export type EstimateStatus = 'loading' | 'ready' | 'unavailable'

/**
 * What to show. Days kept from an earlier visit show even when Open-Meteo
 * cannot be reached, but only if they cover the whole period: a partial
 * total would look like a dry spell. While the missing days are being
 * fetched, it is loading.
 */
export function estimateStatus(
  request: {
    status: 'loading' | 'ready' | 'error'
    error?: WeatherErrorKind
    fetching?: boolean
  },
  complete: boolean,
): EstimateStatus {
  if (request.status === 'loading') return 'loading'
  if (complete) return request.status === 'error' ? 'unavailable' : 'ready'
  if (request.status === 'error' || request.error) return 'unavailable'
  // Once fetched, a day Open-Meteo has no value for simply shows no estimate.
  return request.fetching ? 'loading' : 'ready'
}

/** The quiet line shown instead of the estimate. */
export function unavailableText(error: WeatherErrorKind | undefined): string {
  return error === 'offline'
    ? 'Estimation Open-Meteo indisponible hors connexion'
    : 'Estimation Open-Meteo indisponible pour le moment'
}

/** « Sur vos 18 jours relevés : vous 62 mm, Open-Meteo 58 mm ». */
export function gaugeVsEstimateText(comparison: GaugeComparison): string {
  const days =
    comparison.days === 1 ? 'Sur votre jour relevé' : `Sur vos ${comparison.days} jours relevés`
  return `${days} : vous ${formatAmount(comparison.gaugeMm)} mm, Open-Meteo ${formatAmount(comparison.estimateMm)} mm`
}

/** « Open-Meteo (estimation) : 712 mm à ce jour » (or « sur l’année » for a past year). */
export function yearEstimateText(totalMm: number, toDate: boolean): string {
  return `${ESTIMATE_LABEL} : ${formatAmount(totalMm)} mm ${toDate ? 'à ce jour' : 'sur l’année'}`
}
