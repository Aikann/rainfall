/**
 * Open-Meteo client: town search and daily rain estimates. Free, no key,
 * CORS-enabled. Only coordinates and a town name typed by the user are sent.
 *
 * - Past days come from the "historical forecast" API: the high-resolution
 *   models' archived forecasts, the closest thing to what fell locally.
 * - Recent days and the forecast come from the forecast API.
 * - Yearly totals since 1940 come from the archive API (ERA5 reanalysis:
 *   coarser, but the only one that far back).
 */
import {
  ARCHIVE_START_YEAR,
  completeYearTotals,
  dayKey,
  type DailyRain,
  type DayKey,
  type Place,
  type YearTotal,
} from '../domain'

const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const HISTORICAL = 'https://historical-forecast-api.open-meteo.com/v1/forecast'
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive'
const TIMEZONE = 'Europe/Paris'
/** The historical API starts in 2022. */
export const HISTORY_START: DayKey = '2022-01-01'
/** Days covered by the forecast, today included. */
export const FORECAST_DAYS = 6
/**
 * A request still unanswered after this long fails as if offline: on a weak
 * network the screens (and the mascot's anecdote) stop waiting for it.
 */
export const REQUEST_TIMEOUT_MS = 15_000

export type WeatherErrorKind = 'offline' | 'server'

export class WeatherError extends Error {
  readonly kind: WeatherErrorKind

  constructor(kind: WeatherErrorKind) {
    super(kind === 'offline' ? 'Open-Meteo is unreachable' : 'Open-Meteo answered with an error')
    this.kind = kind
  }
}

type Fetch = (input: string, init: { signal: AbortSignal }) => Promise<Response>

export type WeatherClient = {
  searchPlaces(query: string): Promise<Place[]>
  /** Estimates from `from` to `to` (both in the past). */
  history(place: Place, from: DayKey, to: DayKey): Promise<DailyRain>
  /** The last `pastDays` days, today and the forecast. */
  recentAndForecast(place: Place, pastDays: number): Promise<DailyRain>
}

export type ManyPlacesWeatherClient = {
  /** Estimates of several places from `from` to `to` (past days), in one request, in order. */
  historyOfPlaces(places: readonly Place[], from: DayKey, to: DayKey): Promise<DailyRain[]>
}

export type ArchiveWeatherClient = {
  /** Total of each complete year from 1940 to `toYear` (a past year), oldest first. */
  yearTotals(place: Place, toYear: number): Promise<YearTotal[]>
}

export function createWeatherClient(
  fetchFn: Fetch = (url, init) => fetch(url, init),
): WeatherClient & ManyPlacesWeatherClient & ArchiveWeatherClient {
  async function getJson(url: string): Promise<unknown> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      let response: Response
      try {
        response = await fetchFn(url, { signal: controller.signal })
      } catch {
        throw new WeatherError('offline')
      }
      if (!response.ok) throw new WeatherError('server')
      try {
        return await response.json()
      } catch {
        // Also a body still arriving when the time is up.
        throw new WeatherError(controller.signal.aborted ? 'offline' : 'server')
      }
    } finally {
      clearTimeout(timer)
    }
  }

  const coordinates = (place: Place) =>
    `latitude=${place.latitude}&longitude=${place.longitude}&daily=precipitation_sum&timezone=${encodeURIComponent(TIMEZONE)}`

  return {
    async searchPlaces(query) {
      const name = query.trim()
      if (name.length < 2) return []
      return parsePlaces(
        await getJson(
          `${GEOCODING}?name=${encodeURIComponent(name)}&count=10&language=fr&format=json`,
        ),
      )
    },
    async history(place, from, to) {
      return parseDaily(
        await getJson(`${HISTORICAL}?${coordinates(place)}&start_date=${from}&end_date=${to}`),
      )
    },
    async recentAndForecast(place, pastDays) {
      return parseDaily(
        await getJson(
          `${FORECAST}?${coordinates(place)}&past_days=${pastDays}&forecast_days=${FORECAST_DAYS}`,
        ),
      )
    },
    async historyOfPlaces(places, from, to) {
      if (places.length === 0) return []
      const latitudes = places.map((p) => p.latitude).join(',')
      const longitudes = places.map((p) => p.longitude).join(',')
      const json = await getJson(
        `${HISTORICAL}?latitude=${latitudes}&longitude=${longitudes}&daily=precipitation_sum&timezone=${encodeURIComponent(TIMEZONE)}&start_date=${from}&end_date=${to}`,
      )
      // An array, one element per place; a single place gets a bare object.
      const elements = Array.isArray(json) ? json : [json]
      if (elements.length !== places.length) throw new WeatherError('server')
      return elements.map((element) => parseDaily(element))
    },
    async yearTotals(place, toYear) {
      if (toYear < ARCHIVE_START_YEAR) return []
      return parseYearTotals(
        await getJson(
          `${ARCHIVE}?${coordinates(place)}&start_date=${dayKey(ARCHIVE_START_YEAR, 1, 1)}&end_date=${dayKey(toYear, 12, 31)}`,
        ),
      )
    },
  }
}

type GeocodingResult = {
  name?: unknown
  latitude?: unknown
  longitude?: unknown
  feature_code?: unknown
  country_code?: unknown
  country?: unknown
  admin1?: unknown
  admin2?: unknown
}

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)

/** Towns and villages only (no countries or regions), with where they are. */
export function parsePlaces(json: unknown): Place[] {
  const results = (json as { results?: GeocodingResult[] } | null)?.results
  if (!Array.isArray(results)) return []
  return results.flatMap((r) => {
    const name = text(r.name)
    const code = text(r.feature_code)
    if (!name || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') return []
    if (code && !code.startsWith('PPL')) return []
    const parts = [text(r.admin2), text(r.admin1)]
    if (r.country_code !== 'FR') parts.push(text(r.country))
    const region = [...new Set(parts.filter((p) => p && p !== name))].join(', ')
    return [{ name, region: region || undefined, latitude: r.latitude, longitude: r.longitude }]
  })
}

/** `{ daily: { time: [...], precipitation_sum: [...] } }` → day → mm (nulls left out). */
export function parseDaily(json: unknown): DailyRain {
  const daily = (json as { daily?: { time?: unknown; precipitation_sum?: unknown } } | null)?.daily
  const days = daily?.time
  const amounts = daily?.precipitation_sum
  if (!Array.isArray(days) || !Array.isArray(amounts)) throw new WeatherError('server')
  const rain: Record<DayKey, number> = {}
  days.forEach((day, i) => {
    const mm = amounts[i]
    if (typeof day === 'string' && typeof mm === 'number' && mm >= 0) {
      rain[day] = Math.round(mm * 10) / 10
    }
  })
  return rain
}

/** `{ daily: { time: [...], precipitation_sum: [...] } }` → the total of each complete year. */
export function parseYearTotals(json: unknown): YearTotal[] {
  const daily = (json as { daily?: { time?: unknown; precipitation_sum?: unknown } } | null)?.daily
  const days = daily?.time
  const amounts = daily?.precipitation_sum
  if (!Array.isArray(days) || !Array.isArray(amounts)) throw new WeatherError('server')
  return completeYearTotals(days, amounts)
}
