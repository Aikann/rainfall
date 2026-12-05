/**
 * Figures and French sentences of the « Ailleurs » screens (Open-Meteo
 * estimates of the home town and the favourite towns). Pure, for testing.
 */
import {
  addDays,
  compareWithEstimate,
  daysBetween,
  monthKey,
  parseDayKey,
  rainRatio,
  summarizeMonth,
  totalBetween,
  type DailyRain,
  type DayEntry,
  type DayKey,
  type Place,
  type Reading,
} from './domain'
import { formatAmount } from './format'
import { FORECAST_DAYS } from './weather/open-meteo'

/** Below this, an estimated or forecast day is shown as « sec ». */
export const DRY_BELOW_MM = 0.2

/** Days of « 7 derniers jours » (yesterday and the six days before). */
export const WEEK_DAYS = 7

/** One day's estimate; `null` when Open-Meteo has no value for it (yet). */
export type DayRain = { day: DayKey; mm: number | null }

export function rainOn(rain: DailyRain, day: DayKey): number | null {
  return day in rain ? rain[day] : null
}

function series(rain: DailyRain, from: DayKey, to: DayKey): DayRain[] {
  return daysBetween(from, to).map((day) => ({ day, mm: rainOn(rain, day) }))
}

/** The `WEEK_DAYS` days before today (today is not over: it belongs to the forecast). */
export function lastWeek(rain: DailyRain, today: DayKey): DayRain[] {
  return series(rain, addDays(today, -WEEK_DAYS), addDays(today, -1))
}

/** Today and the next days, as far as the forecast goes. */
export function forecastDays(rain: DailyRain, today: DayKey): DayRain[] {
  return series(rain, today, addDays(today, FORECAST_DAYS - 1))
}

/** What a town's card in « Ailleurs » shows. */
export type CardFigures = {
  week: DayRain[]
  /** Total of the last 7 days; `null` while unknown. */
  weekTotalMm: number | null
  yesterdayMm: number | null
  tomorrowMm: number | null
}

export function cardFigures(rain: DailyRain, today: DayKey): CardFigures {
  const week = lastWeek(rain, today)
  return {
    week,
    weekTotalMm: totalBetween(rain, week[0].day, week[week.length - 1].day).totalMm,
    yesterdayMm: rainOn(rain, addDays(today, -1)),
    tomorrowMm: rainOn(rain, addDays(today, 1)),
  }
}

/** Days a card needs: the last week and tomorrow. */
export function cardRange(today: DayKey): { from: DayKey; to: DayKey } {
  return { from: addDays(today, -WEEK_DAYS), to: addDays(today, 1) }
}

/** Days the town detail needs: the year of `yearUntil`, the last week and the forecast. */
export function detailRange(today: DayKey, yearUntil: DayKey): { from: DayKey; to: DayKey } {
  const starts = [`${parseDayKey(yearUntil).year}-01-01`, addDays(today, -WEEK_DAYS)]
  return { from: starts.sort()[0], to: addDays(today, FORECAST_DAYS - 1) }
}

/**
 * Total from the 1st of `until`'s month (or of its year) to `until`;
 * `null` unless every day is known (a half-loaded total would mislead).
 */
export function totalSince(rain: DailyRain, from: DayKey, until: DayKey): number | null {
  if (until < from) return null
  const { totalMm, knownDays } = totalBetween(rain, from, until)
  return knownDays === daysBetween(from, until).length ? totalMm : null
}

export function monthToDate(rain: DailyRain, until: DayKey): number | null {
  return totalSince(rain, `${until.slice(0, 7)}-01`, until)
}

export function yearToDate(rain: DailyRain, until: DayKey): number | null {
  return totalSince(rain, `${until.slice(0, 4)}-01-01`, until)
}

/** `12,4 mm`, `sec` under 0.2 mm, `—` when unknown. */
export function formatEstimate(mm: number | null): string {
  if (mm === null) return '—'
  return mm < DRY_BELOW_MM ? 'sec' : `${formatAmount(mm)} mm`
}

/** The town's name, or a stand-in for a place saved as bare coordinates. */
export function placeName(place: Place): string {
  return place.name ?? 'Lieu sans nom'
}

/** `à Brest`, `au Havre`, `aux Sables-d’Olonne`, `à cet endroit`. */
export function atPlace(place: Place): string {
  const name = place.name
  if (!name) return 'à cet endroit'
  if (/^Le /.test(name)) return `au ${name.slice(3)}`
  if (/^Les /.test(name)) return `aux ${name.slice(4)}`
  return `à ${name}`
}

/** Below this many days known on both sides, the comparison with home is left out. */
export const MIN_COMPARED_DAYS = 7

/** The gauge's days from 1 January of `until`'s year to `until`. */
export function gaugeDaysOfYear(
  readings: readonly Reading[],
  until: DayKey,
  thresholdMm: number,
): DayEntry[] {
  const { year, month } = parseDayKey(until)
  return Array.from(
    { length: month },
    (_, i) => summarizeMonth(readings, monthKey(year, i + 1), thresholdMm).days,
  )
    .flat()
    .filter((d) => d.day <= until)
}

/**
 * The user's gauge against a town's estimate, from 1 January to `until`,
 * day by day on the days known on both sides (days without reading or
 * inside a multi-day reading are left out, so the comparison stays fair).
 */
export type HomeComparison = {
  year: number
  /** `false` early in January, when the period is still last year. */
  thisYear: boolean
  /** Days compared (known on both sides). */
  days: number
  /** Days from 1 January to `until`. */
  periodDays: number
  gaugeMm: number
  estimateMm: number
}

/**
 * `null` with fewer than `MIN_COMPARED_DAYS` days known on both sides.
 * `gaugeDays` are the gauge's days of the year (see `gaugeDaysOfYear`).
 */
export function compareHome(
  gaugeDays: readonly DayEntry[],
  rain: DailyRain,
  until: DayKey,
  today: DayKey,
): HomeComparison | null {
  const { year } = parseDayKey(until)
  const january = `${year}-01-01`
  const compared = compareWithEstimate(
    gaugeDays.filter((d) => d.day >= january && d.day <= until),
    rain,
  )
  if (!compared || compared.days < MIN_COMPARED_DAYS) return null
  return {
    year,
    thisYear: year === parseDayKey(today).year,
    days: compared.days,
    periodDays: daysBetween(january, until).length,
    gaugeMm: compared.gaugeMm,
    estimateMm: compared.estimateMm,
  }
}

/** A sentence with its key words apart, to show them in bold. */
export type Sentence = { before: string; strong: string; after: string }

export const sentenceText = (s: Sentence) => s.before + s.strong + s.after

/**
 * The comparison with home in a sentence: « Cette année, il est tombé 1,6
 * fois plus d’eau à Brest que chez vous (712 mm relevés). », or « Sur vos
 * 212 jours relevés cette année, … » when not every day was read.
 */
export function homeComparison(place: Place, c: HomeComparison): Sentence {
  const where = atPlace(place)
  const year = c.thisYear ? 'cette année' : `en ${c.year}`
  const period =
    c.days === c.periodDays
      ? year.charAt(0).toLocaleUpperCase('fr-FR') + year.slice(1)
      : `Sur vos ${c.days} jours relevés ${year}`
  const after = ` d’eau ${where} que chez vous (${formatAmount(c.gaugeMm)} mm relevés).`
  const before = `${period}, il est tombé `
  const ratio = rainRatio(c.estimateMm, c.gaugeMm)
  const inverse = rainRatio(c.gaugeMm, c.estimateMm)
  if (ratio !== null && ratio >= 0.9 && ratio <= 1.1) {
    return { before, strong: 'à peu près autant', after }
  }
  if (ratio !== null && ratio > 1.1) {
    return { before, strong: `${formatAmount(ratio)} fois plus`, after }
  }
  if (ratio !== null && inverse !== null) {
    return { before, strong: `${formatAmount(inverse)} fois moins`, after }
  }
  // Too little rain on one side for a meaningful ratio: just the figures.
  return {
    before: `${period} : `,
    strong: `${formatAmount(c.estimateMm)} mm`,
    after: ` estimés ${where}, ${formatAmount(c.gaugeMm)} mm relevés chez vous.`,
  }
}

function dateOf(day: DayKey): Date {
  const { year, month, day: d } = parseDayKey(day)
  return new Date(year, month - 1, d)
}

/** `Dim.`, `Lun.` (chart and forecast labels). */
export function shortWeekday(day: DayKey): string {
  const text = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(dateOf(day))
  return text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1)
}

/** `dimanche 6 décembre` (for screen readers). */
export function longDay(day: DayKey): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dateOf(day))
}

/** `Décembre` (the month of `day`, capitalised). */
export function monthName(day: DayKey): string {
  const text = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(dateOf(day))
  return text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1)
}
