/**
 * The mascot's anecdotes: one pure function per kind, each returning the
 * sentences it can say for sure, or nothing. A fact is only said when every
 * figure behind it is known (a half-loaded total would mislead). Estimates
 * and totals stop at yesterday: today is not over.
 */
import {
  addDays,
  compareWithEstimate,
  daysBetween,
  monthOfDay,
  parseDayKey,
  rainRatio,
  samePlace,
  uniquePlaces,
  type DailyRain,
  type DayKey,
  type Place,
} from '../domain'
import {
  atPlace,
  compareHome,
  DRY_BELOW_MM,
  forecastDays,
  MIN_COMPARED_DAYS,
  placeName,
  rainOn,
  totalSince,
  WEEK_DAYS,
  yearToDate,
} from '../elsewhere'
import { formatAmount } from '../format'
import {
  bathtubsOnRoof,
  BATHTUBS,
  cansPerM2,
  countText,
  glassesPerM2,
  GLASSES,
  landmarkOf,
  WATERING_CANS,
} from './comparisons'
import { gaugeDays, type GaugeFacts } from './gauge'
import {
  dayAndMonth,
  monthAndYear,
  plainText,
  sentence,
  strong,
  weekday,
  type Segment,
} from './text'

export type AnecdoteKind =
  | 'favorites-wettest-week'
  | 'favorites-ratio-month'
  | 'favorites-rained-yesterday'
  | 'home-vs-favorite-year'
  | 'home-rank-favorites-month'
  | 'home-vs-favorite-yesterday'
  | 'france-wettest'
  | 'france-driest'
  | 'france-home-rank'
  | 'dry-streak'
  | 'wettest-day'
  | 'year-ago'
  | 'litres-month'
  | 'rainy-days-vs-last-year'
  | 'next-rain'
  | 'gauge-vs-estimate'

export type Anecdote = {
  kind: AnecdoteKind
  /** The same fact said the same way has the same id (for the « already seen » rule). */
  id: string
  segments: Segment[]
  /**
   * A concrete comparison (glasses, bathtubs…): another way of saying a
   * figure of the kind. Only told alongside a plain sentence of its kind,
   * one per kind a day (see `select.ts`).
   */
  comparison?: boolean
}

export type PlaceEstimate = { place: Place; rain: DailyRain }

export type AnecdoteInputs = {
  today: DayKey
  gauge: GaugeFacts
  /** The home town and its estimates (forecast included), when chosen and loaded. */
  home?: PlaceEstimate
  /** A home town is chosen (even if its estimates are not loaded). */
  homeChosen?: boolean
  /** The favourite towns; days not loaded are simply missing from `rain`. */
  favorites: PlaceEstimate[]
  /** The reference towns, only when every town is loaded; `count` is said in the sentences. */
  france?: { count: number; towns: PlaceEstimate[] }
}

/** A day with at least this much rain is « de la pluie » in the forecast. */
export const RAIN_MM = 1
/** Month comparisons between towns wait for a few days of the month. */
export const MIN_MONTH_DAYS = 5
/** Days read needed to rank home among the reference towns. */
export const MIN_RANK_DAYS = 30
/** Shortest dry streak worth telling, and shortest record. */
export const MIN_DRY_STREAK = 5
export const MIN_DRY_RECORD = 7
/** The year's height of water needs this share of the days since 1 January read… */
export const MIN_YEAR_COVERAGE = 0.9
/** …and this many days since 1 January. */
export const MIN_YEAR_DAYS = 30

function anecdote(kind: AnecdoteKind, segments: Segment[]): Anecdote {
  return { kind, id: `${kind}:${plainText(segments)}`, segments }
}

function comparison(kind: AnecdoteKind, segments: Segment[]): Anecdote {
  return { ...anecdote(kind, segments), comparison: true }
}

const mm = (value: number) => `${formatAmount(value)} mm`
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1)
/** `qu’à Brest`, `qu’au Havre`. */
const thanAt = (place: Place) => `qu’${atPlace(place)}`

type Period = { from: DayKey; to: DayKey; words: string }

function yesterdayOf(today: DayKey): DayKey {
  return addDays(today, -1)
}

/** The last 7 days (yesterday and the six days before). */
function weekPeriod(today: DayKey): Period {
  return { from: addDays(today, -WEEK_DAYS), to: yesterdayOf(today), words: 'ces 7 derniers jours' }
}

/** This month up to yesterday; none on the first days of the month. */
function monthPeriod(today: DayKey, minDays = 1): Period | null {
  const yesterday = yesterdayOf(today)
  if (monthOfDay(yesterday) !== monthOfDay(today)) return null
  if (parseDayKey(yesterday).day < minDays) return null
  return { from: `${monthOfDay(today)}-01`, to: yesterday, words: 'ce mois-ci' }
}

/** This year up to yesterday; none on 1 January. */
function yearPeriod(today: DayKey): Period | null {
  const yesterday = yesterdayOf(today)
  if (parseDayKey(yesterday).year !== parseDayKey(today).year) return null
  return { from: `${today.slice(0, 4)}-01-01`, to: yesterday, words: 'cette année' }
}

/** Totals of every place over the period, or `null` unless every day of every place is known. */
function totals(places: readonly PlaceEstimate[], period: Period): number[] | null {
  const values = places.map((p) => totalSince(p.rain, period.from, period.to))
  return values.every((v) => v !== null) ? (values as number[]) : null
}

/** Index of the single highest value (`sign` −1: lowest); `null` on a tie. */
function uniqueExtreme(values: readonly number[], sign: 1 | -1): number | null {
  if (values.length === 0) return null
  const best = Math.max(...values.map((v) => sign * v))
  const at = values.flatMap((v, i) => (sign * v === best ? [i] : []))
  return at.length === 1 ? at[0] : null
}

function favoritesOf(inputs: AnecdoteInputs): PlaceEstimate[] {
  const places = uniquePlaces(inputs.favorites.map((f) => f.place))
  return places.map((place) => inputs.favorites.find((f) => f.place === place)!)
}

/** Favourites other than the home town (comparing the gauge with its own town is kind 16). */
function otherFavorites(inputs: AnecdoteInputs): PlaceEstimate[] {
  const home = inputs.home?.place
  return favoritesOf(inputs).filter((f) => !home || !samePlace(f.place, home))
}

/** One of « vos villes »: a favourite, or the home town (« chez vous »). */
type YourTown = PlaceEstimate & { home: boolean }

/**
 * « Vos villes »: the home town (always, favourite or not) and the other
 * favourites. None while the home town is chosen but its estimates are missing:
 * a sentence about « vos villes » must not silently leave home out.
 */
function yourTowns(inputs: AnecdoteInputs): YourTown[] {
  if (inputs.homeChosen && !inputs.home) return []
  const others = otherFavorites(inputs).map((f) => ({ ...f, home: false }))
  return inputs.home ? [{ ...inputs.home, home: true }, ...others] : others
}

/** `chez vous`, `à Brest`. */
const where = (town: YourTown) => (town.home ? 'chez vous' : atPlace(town.place))
/** `que chez vous`, `qu’à Brest`. */
const thanWhere = (town: YourTown) => (town.home ? 'que chez vous' : thanAt(town.place))

// ------------------------------------------------------------ Favourites

/** 1. The wettest favourite of the last 7 days. */
export function favoritesWettestWeek(inputs: AnecdoteInputs): Anecdote[] {
  const towns = yourTowns(inputs)
  if (towns.length < 2) return []
  const values = totals(towns, weekPeriod(inputs.today))
  const top = values && uniqueExtreme(values, 1)
  if (!values || top === null || values[top] < RAIN_MM) return []
  const segments = towns[top].home
    ? sentence(
        'C’est ',
        strong('chez vous'),
        ' qu’il a le plus plu parmi vos villes ces 7 derniers jours : ',
        strong(mm(values[top])),
        ' (estimation).',
      )
    : sentence(
        strong(placeName(towns[top].place)),
        ' a été la plus arrosée de vos villes ces 7 derniers jours : ',
        strong(mm(values[top])),
        '.',
      )
  return [anecdote('favorites-wettest-week', segments)]
}

/** 2. How many times more it rained in the wettest favourite than in the driest, this month. */
export function favoritesRatioMonth(inputs: AnecdoteInputs): Anecdote[] {
  const towns = yourTowns(inputs)
  const period = monthPeriod(inputs.today, MIN_MONTH_DAYS)
  if (towns.length < 2 || !period) return []
  const values = totals(towns, period)
  if (!values) return []
  const wettest = uniqueExtreme(values, 1)
  const driest = uniqueExtreme(values, -1)
  if (wettest === null || driest === null) return []
  const ratio = rainRatio(values[wettest], values[driest])
  if (ratio === null || ratio < 1.5) return []
  return [
    anecdote(
      'favorites-ratio-month',
      sentence(
        'Ce mois-ci, il est tombé ',
        strong(`${formatAmount(ratio)} fois plus`),
        ` de pluie ${where(towns[wettest])} ${thanWhere(towns[driest])}`,
        // Home's figure here is Open-Meteo's, not the gauge's: say so.
        towns[wettest].home || towns[driest].home ? ' (estimation).' : '.',
      ),
    ),
  ]
}

/** 3. In how many favourites it rained yesterday. */
export function favoritesRainedYesterday(inputs: AnecdoteInputs): Anecdote[] {
  const towns = yourTowns(inputs)
  if (towns.length < 2) return []
  const yesterday = yesterdayOf(inputs.today)
  // At home, the gauge when yesterday was read: she knows what fell there.
  const read = inputs.gauge.days.get(yesterday)?.amountMm ?? null
  const values = towns.map((f) => (f.home && read !== null ? read : rainOn(f.rain, yesterday)))
  if (values.some((v) => v === null)) return []
  const threshold = inputs.gauge.thresholdMm
  const rainy = (values as number[]).filter((v) => v >= threshold).length
  const n = towns.length
  let segments: Segment[]
  if (rainy === n) {
    segments = sentence('Hier, il a plu dans ', strong(`toutes vos villes`), '.')
  } else if (rainy > 0) {
    segments = sentence('Hier, il a plu dans ', strong(`${rainy} de vos ${n} villes`), '.')
  } else if ((values as number[]).every((v) => v < DRY_BELOW_MM)) {
    segments = sentence('Hier, temps sec dans ', strong('toutes vos villes'), '.')
  } else {
    return []
  }
  return [anecdote('favorites-rained-yesterday', segments)]
}

// ------------------------------------------------- Home against favourites

/** 4. Home against each favourite since 1 January, on the days read. */
export function homeVsFavoriteYear(inputs: AnecdoteInputs): Anecdote[] {
  const { today, gauge } = inputs
  const period = yearPeriod(today)
  if (!period) return []
  const days = gaugeDays(gauge, period.from, period.to)
  return otherFavorites(inputs).flatMap((f) => {
    if (yearToDate(f.rain, period.to) === null) return []
    const c = compareHome(days, f.rain, period.to, today)
    if (!c) return []
    const ratio = rainRatio(c.estimateMm, c.gaugeMm)
    const inverse = rainRatio(c.gaugeMm, c.estimateMm)
    let amount: string
    if (ratio !== null && ratio >= 0.9 && ratio <= 1.1) amount = 'à peu près autant'
    else if (ratio !== null && ratio > 1.1) amount = `${formatAmount(ratio)} fois plus`
    else if (inverse !== null && inverse > 1.1) amount = `${formatAmount(inverse)} fois moins`
    else return []
    const start = c.days === c.periodDays ? 'Cette année' : 'Sur vos jours relevés cette année'
    return [
      anecdote(
        'home-vs-favorite-year',
        sentence(
          `${start}, il est tombé `,
          strong(amount),
          ` d’eau ${atPlace(f.place)} que chez vous.`,
        ),
      ),
    ]
  })
}

/** 5. Home wettest or driest among the favourites this month, on the days read. */
export function homeRankFavoritesMonth(inputs: AnecdoteInputs): Anecdote[] {
  const period = monthPeriod(inputs.today)
  const favorites = otherFavorites(inputs)
  if (!period || favorites.length < 2) return []
  if (!totals(favorites, period)) return []
  const days = gaugeDays(inputs.gauge, period.from, period.to)
  const compared = favorites.map((f) => compareWithEstimate(days, f.rain))
  if (compared.some((c) => !c || c.days < MIN_COMPARED_DAYS)) return []
  const all = compared as NonNullable<(typeof compared)[number]>[]
  const gaugeMm = all[0].gaugeMm
  const partial = all[0].days < daysBetween(period.from, period.to).length
  const read = partial ? ' (sur vos jours relevés)' : ''
  if (gaugeMm >= RAIN_MM && all.every((c) => c.estimateMm < gaugeMm)) {
    return [
      anecdote(
        'home-rank-favorites-month',
        sentence(
          'Ce mois-ci, c’est ',
          strong('chez vous'),
          ` qu’il a le plus plu, devant toutes vos villes${read}.`,
        ),
      ),
    ]
  }
  if (all.every((c) => c.estimateMm > gaugeMm)) {
    return [
      anecdote(
        'home-rank-favorites-month',
        sentence(
          'Ce mois-ci, c’est ',
          strong('chez vous'),
          ` qu’il a le moins plu, parmi toutes vos villes${read}.`,
        ),
      ),
    ]
  }
  return []
}

/** 6. Yesterday at home against a favourite (only when yesterday was read). */
export function homeVsFavoriteYesterday(inputs: AnecdoteInputs): Anecdote[] {
  const yesterday = yesterdayOf(inputs.today)
  const home = inputs.gauge.days.get(yesterday)?.amountMm ?? null
  if (home === null) return []
  const threshold = inputs.gauge.thresholdMm
  return otherFavorites(inputs).flatMap((f) => {
    const there = rainOn(f.rain, yesterday)
    if (there === null || (home < threshold && there < threshold)) return []
    const homePart = home === 0 ? ['pas une goutte chez vous'] : [strong(mm(home)), ' chez vous']
    const dryThere = there < DRY_BELOW_MM
    const therePart = dryThere
      ? [`temps sec ${atPlace(f.place)}`]
      : [strong(mm(there)), ` ${atPlace(f.place)}`]
    const link = home === 0 || dryThere ? ', mais ' : ', et '
    return [
      anecdote(
        'home-vs-favorite-yesterday',
        sentence('Hier, ', ...homePart, link, ...therePart, '.'),
      ),
    ]
  })
}

// ------------------------------------------------------- Reference towns

function amongFrance(count: number): string {
  return `Parmi ${count} grandes villes de France`
}

/** 7. The wettest reference town yesterday, these 7 days and this year. */
export function franceWettest(inputs: AnecdoteInputs): Anecdote[] {
  const france = inputs.france
  if (!france) return []
  const yesterday = yesterdayOf(inputs.today)
  const periods = [
    { from: yesterday, to: yesterday, words: 'hier' },
    weekPeriod(inputs.today),
    yearPeriod(inputs.today),
  ].filter((p) => p !== null)
  return periods.flatMap((period) => {
    const values = totals(france.towns, period)
    const top = values && uniqueExtreme(values, 1)
    if (!values || top === null || values[top] < RAIN_MM) return []
    return [
      anecdote(
        'france-wettest',
        sentence(
          `${amongFrance(france.count)}, c’est `,
          strong(atPlace(france.towns[top].place)),
          ` qu’il a le plus plu ${period.words} : `,
          strong(mm(values[top])),
          '.',
        ),
      ),
    ]
  })
}

/** 8. The driest reference town this month and this year. */
export function franceDriest(inputs: AnecdoteInputs): Anecdote[] {
  const france = inputs.france
  if (!france) return []
  const periods = [monthPeriod(inputs.today, MIN_MONTH_DAYS), yearPeriod(inputs.today)].filter(
    (p) => p !== null,
  )
  return periods.flatMap((period) => {
    const values = totals(france.towns, period)
    const bottom = values && uniqueExtreme(values, -1)
    if (!values || bottom === null) return []
    const amount = values[bottom] < DRY_BELOW_MM ? 'pas une goutte' : mm(values[bottom])
    return [
      anecdote(
        'france-driest',
        sentence(
          `${amongFrance(france.count)}, c’est `,
          strong(atPlace(france.towns[bottom].place)),
          ` qu’il a le moins plu ${period.words} : `,
          strong(amount),
          '.',
        ),
      ),
    ]
  })
}

/** 9. How many reference towns had less rain than home this year, on the days read. */
export function franceHomeRank(inputs: AnecdoteInputs): Anecdote[] {
  const france = inputs.france
  const period = yearPeriod(inputs.today)
  if (!france || !period || !totals(france.towns, period)) return []
  const days = gaugeDays(inputs.gauge, period.from, period.to)
  const compared = france.towns.map((t) => compareWithEstimate(days, t.rain))
  if (compared.some((c) => !c || c.days < MIN_RANK_DAYS)) return []
  const all = compared as NonNullable<(typeof compared)[number]>[]
  const gaugeMm = all[0].gaugeMm
  const less = all.filter((c) => c.estimateMm < gaugeMm).length
  const more = all.filter((c) => c.estimateMm > gaugeMm).length
  const partial = all[0].days < daysBetween(period.from, period.to).length
  const when = partial ? 'sur vos jours relevés cette année' : 'cette année'
  const among = `${amongFrance(france.count)}, `
  let segments: Segment[]
  if (less === all.length) {
    segments = sentence(among, strong('aucune'), ` n’a eu autant de pluie que chez vous ${when}.`)
  } else if (more === all.length) {
    segments = sentence(among, strong('toutes'), ` ont eu plus de pluie que chez vous ${when}.`)
  } else if (less > 0) {
    segments = sentence(
      among,
      strong(String(less)),
      ` ${plural(less, 'a', 'ont')} eu moins de pluie que chez vous ${when}.`,
    )
  } else {
    return []
  }
  return [anecdote('france-home-rank', segments)]
}

// --------------------------------------------------------- Gauge only

/** 10. The current dry streak, and the longest one this year. */
export function dryStreak(inputs: AnecdoteInputs): Anecdote[] {
  const { gauge, today } = inputs
  const result: Anecdote[] = []
  let current = 0
  for (let day = gauge.lastDay; gauge.days.get(day)?.status === 'dry'; day = addDays(day, -1)) {
    current++
  }
  // « Cette année » only while the last day read is this year (not on 1 January).
  const year = parseDayKey(gauge.lastDay).year === parseDayKey(today).year
  let record = { length: 0, end: '' }
  if (year) {
    let run = 0
    for (const day of daysBetween(`${today.slice(0, 4)}-01-01`, gauge.lastDay)) {
      run = gauge.days.get(day)?.status === 'dry' ? run + 1 : 0
      if (run > record.length) record = { length: run, end: day }
    }
  }
  const currentIsRecord = year && current === record.length && record.end === gauge.lastDay
  if (currentIsRecord && current >= MIN_DRY_RECORD) {
    result.push(
      anecdote(
        'dry-streak',
        sentence(
          'Ici, c’est la sécheresse : ',
          strong(`${current} jours`),
          ' sans pluie d’affilée, votre record de l’année.',
        ),
      ),
    )
  } else if (current >= MIN_DRY_STREAK) {
    result.push(
      anecdote(
        'dry-streak',
        sentence(
          strong(`${current} jours`),
          ' d’affilée sans pluie chez vous : la goutte s’ennuie.',
        ),
      ),
    )
  }
  if (!currentIsRecord && record.length >= MIN_DRY_RECORD) {
    result.push(
      anecdote(
        'dry-streak',
        sentence(
          'Votre plus longue série sans pluie cette année : ',
          strong(`${record.length} jours`),
          ` d’affilée, jusqu’au ${dayAndMonth(record.end)}.`,
        ),
      ),
    )
  }
  return result
}

/** 11. The wettest day read this year. */
export function wettestDay(inputs: AnecdoteInputs): Anecdote[] {
  const { gauge, today } = inputs
  if (parseDayKey(gauge.lastDay).year !== parseDayKey(today).year) return []
  let best: { day: DayKey; amountMm: number } | null = null
  for (const d of gaugeDays(gauge, `${today.slice(0, 4)}-01-01`, gauge.lastDay)) {
    if (d.amountMm !== null && d.amountMm >= RAIN_MM && (!best || d.amountMm > best.amountMm)) {
      best = { day: d.day, amountMm: d.amountMm }
    }
  }
  if (!best) return []
  return [
    anecdote(
      'wettest-day',
      sentence(
        'Votre plus grosse pluie relevée cette année : ',
        strong(mm(best.amountMm)),
        `, le ${dayAndMonth(best.day)}.`,
      ),
    ),
    ...yearHeight(inputs),
  ]
}

/**
 * 11, comparison. The height the year's rain would reach, on the days read
 * since 1 January (gauge only), when nearly every day was read.
 */
export function yearHeight(inputs: AnecdoteInputs): Anecdote[] {
  const { gauge, today } = inputs
  if (parseDayKey(gauge.lastDay).year !== parseDayKey(today).year) return []
  const days = gaugeDays(gauge, `${today.slice(0, 4)}-01-01`, gauge.lastDay)
  const read = days.flatMap((d) => (d.amountMm === null ? [] : [d.amountMm]))
  if (days.length < MIN_YEAR_DAYS || read.length < days.length * MIN_YEAR_COVERAGE) return []
  const total = read.reduce((a, b) => a + b, 0)
  const landmark = landmarkOf(total)
  if (!landmark) return []
  const rain =
    read.length === days.length
      ? 'toute la pluie de l’année'
      : 'toute la pluie de vos jours relevés cette année'
  return [
    comparison(
      'wettest-day',
      sentence(
        `Si ${rain} restait sur place, vous auriez de l’eau `,
        strong(landmark),
        ` (${Math.round(total / 10)} cm).`,
      ),
    ),
  ]
}

/** 12. One year ago today (only when that day was read). */
export function yearAgo(inputs: AnecdoteInputs): Anecdote[] {
  const { year, month, day } = parseDayKey(inputs.today)
  if (month === 2 && day === 29) return []
  const then = `${year - 1}${inputs.today.slice(4)}`
  const entry = inputs.gauge.days.get(then)
  if (!entry || entry.amountMm === null) return []
  const amount = entry.amountMm
  const start = 'Il y a un an jour pour jour, '
  let segments: Segment[]
  if (amount === 0) segments = sentence(start, strong('pas une goutte'), ' chez vous.')
  else if (amount < inputs.gauge.thresholdMm) {
    segments = sentence(start, 'à peine ', strong(mm(amount)), ' chez vous.')
  } else segments = sentence(start, 'il tombait ', strong(mm(amount)), ' chez vous.')
  return [anecdote('year-ago', segments)]
}

/** 13. This month's rain in litres per square metre (1 mm = 1 L/m²). */
export function litresMonth(inputs: AnecdoteInputs): Anecdote[] {
  const total = inputs.gauge.thisMonth.totalMm
  if (total === null || total < RAIN_MM) return []
  return [
    anecdote(
      'litres-month',
      sentence(
        'Le saviez-vous ? Vos ',
        strong(mm(total)),
        ' de ce mois-ci, c’est ',
        // French: singular below 2 (« 1,4 litre »).
        strong(`${formatAmount(total)} ${total < 2 ? 'litre' : 'litres'}`),
        ' d’eau par mètre carré.',
      ),
    ),
    ...waterComparisons(inputs),
  ]
}

/**
 * 13, comparisons. This month's rain and yesterday's (read and rainy) in
 * glasses or watering cans on each square metre, or bathtubs from a roof.
 */
export function waterComparisons(inputs: AnecdoteInputs): Anecdote[] {
  const { gauge, today } = inputs
  const result: Anecdote[] = []
  const say = (segments: Segment[]) => result.push(comparison('litres-month', segments))
  const month = gauge.thisMonth.totalMm
  if (month !== null && month >= RAIN_MM) {
    const glasses = glassesPerM2(month)
    const cans = cansPerM2(month)
    const baths = bathtubsOnRoof(month)
    if (glasses) {
      say(
        sentence(
          strong(mm(month)),
          ' ce mois-ci : de quoi remplir ',
          strong(countText(glasses, GLASSES)),
          ' sur chaque mètre carré du jardin.',
        ),
      )
    }
    if (cans) {
      say(
        sentence(
          strong(mm(month)),
          ' ce mois-ci : de quoi remplir ',
          strong(countText(cans, WATERING_CANS)),
          ' sur chaque mètre carré.',
        ),
      )
    }
    if (baths) {
      say(
        sentence(
          'Ce mois-ci, sur un toit de 100 m², il est tombé de quoi remplir ',
          strong(countText(baths, BATHTUBS)),
          '.',
        ),
      )
    }
  }
  const entry = gauge.days.get(yesterdayOf(today))
  const yesterday = entry?.amountMm ?? null
  if (entry?.status === 'rainy' && yesterday !== null && yesterday >= gauge.thresholdMm) {
    const glasses = glassesPerM2(yesterday)
    const cans = cansPerM2(yesterday)
    const baths = bathtubsOnRoof(yesterday)
    const start = `Hier, ${mm(yesterday)} chez vous : `
    if (glasses) {
      say(
        sentence(
          start,
          'ça fait ',
          strong(countText(glasses, GLASSES)),
          ' sur chaque mètre carré du jardin.',
        ),
      )
    }
    if (cans) {
      say(
        sentence(
          start,
          'de quoi remplir ',
          strong(countText(cans, WATERING_CANS)),
          ' sur chaque mètre carré.',
        ),
      )
    }
    if (baths) {
      say(
        sentence(
          'Hier, sur un toit de 100 m², il est tombé de quoi remplir ',
          strong(countText(baths, BATHTUBS)),
          '.',
        ),
      )
    }
  }
  return result
}

/** 14. Rainy days this month so far against the whole same month last year. */
export function rainyDaysVsLastYear(inputs: AnecdoteInputs): Anecdote[] {
  const { gauge } = inputs
  const { thisMonth, lastYearMonth } = gauge
  if (monthOfDay(gauge.lastDay) !== thisMonth.month) return []
  const sofar = thisMonth.days.filter((d) => d.day <= gauge.lastDay)
  if (sofar.some((d) => d.status === 'unknown')) return []
  if (lastYearMonth.unknownDays > 0) return []
  const now = sofar.filter((d) => d.status === 'rainy').length
  const then = lastYearMonth.rainyDays
  const whole = `tout ${monthAndYear(lastYearMonth.days[0].day)}`
  const days = (n: number) => `${n} ${plural(n, 'jour', 'jours')} de pluie`
  let segments: Segment[]
  if (now > then) {
    segments = sentence(
      'Déjà ',
      strong(days(now)),
      ` ce mois-ci : plus que sur ${whole} (${then}).`,
    )
  } else if (now === then) {
    segments = sentence('Déjà ', strong(days(now)), ` ce mois-ci, autant que sur ${whole}.`)
  } else if (now === 0) {
    segments = sentence(
      'Aucun jour de pluie ce mois-ci pour l’instant, contre ',
      strong(String(then)),
      ` sur ${whole}.`,
    )
  } else {
    segments = sentence(
      strong(capitalize(days(now))),
      ' ce mois-ci pour l’instant, contre ',
      String(then),
      ` sur ${whole}.`,
    )
  }
  return [anecdote('rainy-days-vs-last-year', segments)]
}

// ------------------------------------------------------------ Forecast

/** 15. When the next rain is expected at home. */
export function nextRain(inputs: AnecdoteInputs): Anecdote[] {
  const home = inputs.home
  if (!home) return []
  const days = forecastDays(home.rain, inputs.today)
  if (days.some((d) => d.mm === null)) return []
  const first = days.findIndex((d) => (d.mm ?? 0) >= RAIN_MM)
  let segments: Segment[]
  if (first === 0) {
    segments = sentence(
      'Sortez le parapluie : environ ',
      strong(mm(days[0].mm!)),
      ' prévus aujourd’hui chez vous.',
    )
  } else if (first === 1) {
    segments = sentence('Environ ', strong(mm(days[1].mm!)), ' de pluie prévus demain chez vous.')
  } else if (first > 1) {
    segments = sentence(
      'Psst… pas de pluie prévue chez vous avant ',
      strong(weekday(days[first].day)),
      '.',
    )
  } else {
    segments = sentence(
      'Psst… pas de pluie prévue chez vous ces ',
      strong(`${days.length} prochains jours`),
      '.',
    )
  }
  return [anecdote('next-rain', segments)]
}

// ---------------------------------------------------- Gauge vs estimate

/** 16. The gauge against Open-Meteo this month, on the days known on both sides. */
export function gaugeVsEstimate(inputs: AnecdoteInputs): Anecdote[] {
  const period = monthPeriod(inputs.today)
  if (!inputs.home || !period) return []
  const days = gaugeDays(inputs.gauge, period.from, period.to)
  const c = compareWithEstimate(days, inputs.home.rain)
  if (!c || c.days < MIN_COMPARED_DAYS || c.estimateMm < RAIN_MM) return []
  const percent = Math.round(((c.gaugeMm - c.estimateMm) / c.estimateMm) * 100)
  const amount =
    Math.abs(percent) < 3
      ? 'à peu près autant'
      : `${Math.abs(percent)}\u202f% de ${percent > 0 ? 'plus' : 'moins'}`
  return [
    anecdote(
      'gauge-vs-estimate',
      sentence('Ce mois-ci, votre pluviomètre a mesuré ', strong(amount), ' qu’Open-Meteo.'),
    ),
  ]
}

const KINDS = [
  favoritesWettestWeek,
  favoritesRatioMonth,
  favoritesRainedYesterday,
  homeVsFavoriteYear,
  homeRankFavoritesMonth,
  homeVsFavoriteYesterday,
  franceWettest,
  franceDriest,
  franceHomeRank,
  dryStreak,
  wettestDay,
  yearAgo,
  litresMonth,
  rainyDaysVsLastYear,
  nextRain,
  gaugeVsEstimate,
]

/** Every anecdote that can be said for sure today. */
export function collectAnecdotes(inputs: AnecdoteInputs): Anecdote[] {
  return KINDS.flatMap((kind) => kind(inputs))
}
