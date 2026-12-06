import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, type DailyRain, type Place, type Reading } from '../domain'
import { dailyReadings } from '../domain/test-fixtures'
import {
  collectAnecdotes,
  currentAnecdote,
  dryStreak,
  favoritesRainedYesterday,
  favoritesRatioMonth,
  favoritesWettestWeek,
  franceDriest,
  franceHomeRank,
  franceWettest,
  gaugeFacts,
  gaugeVsEstimate,
  homeRankFavoritesMonth,
  homeVsFavoriteYear,
  homeVsFavoriteYesterday,
  litresMonth,
  nextAnecdote,
  nextRain,
  plainText,
  rainyDaysVsLastYear,
  sentence,
  strong,
  wettestDay,
  yearAgo,
  type Anecdote,
  type AnecdoteInputs,
  type AnecdoteKind,
  type HistoryEntry,
  type PlaceEstimate,
} from '.'

const TODAY = '2026-12-05' // a Saturday
const YESTERDAY = '2026-12-04'
const THRESHOLD = 1

const town = (name: string, latitude: number): Place => ({ name, latitude, longitude: 2 })
const brest = town('Brest', 48.39)
const lyon = town('Lyon', 45.76)
const nice = town('Nice', 43.7)
const home = town('Chez-nous', 47)

/** Every day from `from` to `to` at `mm`, with `extra` days on top. */
function rain(from: string, to: string, mm: number, extra: Record<string, number> = {}): DailyRain {
  return { ...Object.fromEntries(daysBetween(from, to).map((d) => [d, mm])), ...extra }
}

/** A year of estimates up to tomorrow + forecast. */
const yearOf = (mm: number, extra: Record<string, number> = {}) =>
  rain('2026-01-01', '2026-12-31', mm, extra)

/** Daily readings at 8 am from `first`, one amount a day. */
function readings(first: string, amounts: number[]): Reading[] {
  return dailyReadings(first, amounts)
}

/** Readings every day of 2026 up to yesterday, at `mm` (attributed to each day). */
function readEveryDay(mm: number | ((day: string) => number)): Reading[] {
  const days = daysBetween('2026-01-01', YESTERDAY)
  return readings(
    '2026-01-01',
    days.map((d) => (typeof mm === 'number' ? mm : mm(d))),
  )
}

function inputs(patch: Partial<AnecdoteInputs> & { readings?: Reading[] } = {}): AnecdoteInputs {
  const { readings: rs = [], ...rest } = patch
  return {
    today: TODAY,
    gauge: gaugeFacts(rs, TODAY, THRESHOLD),
    favorites: [],
    ...rest,
  }
}

const texts = (list: Anecdote[]) => list.map((a) => plainText(a.segments))

describe('sentences', () => {
  it('merge plain text and keep bold segments apart', () => {
    const s = sentence('Il a plu ', strong('3 mm'), ' à ', 'Brest', '.')
    expect(s).toEqual([
      { text: 'Il a plu ' },
      { text: '3 mm', strong: true },
      { text: ' à Brest.' },
    ])
    expect(plainText(s)).toBe('Il a plu 3 mm à Brest.')
  })

  it('bold the key figure', () => {
    const [a] = litresMonth(inputs({ readings: readings('2026-12-01', [40, 46]) }))
    expect(a.segments.filter((s) => s.strong).map((s) => s.text)).toEqual(['86 mm', '86 litres'])
  })
})

describe('favourites', () => {
  const week = (place: Place, mm: number): PlaceEstimate => ({
    place,
    rain: rain('2026-11-28', YESTERDAY, mm),
  })

  it('1. names the wettest favourite of the last 7 days', () => {
    const list = favoritesWettestWeek(inputs({ favorites: [week(brest, 3), week(lyon, 1)] }))
    expect(texts(list)).toEqual([
      'Brest a été la plus arrosée de vos villes ces 7 derniers jours : 21 mm.',
    ])
  })

  it('1. says nothing with a missing day, a tie, one town or a dry week', () => {
    const missing = { place: brest, rain: rain('2026-11-29', YESTERDAY, 3) }
    expect(favoritesWettestWeek(inputs({ favorites: [missing, week(lyon, 1)] }))).toEqual([])
    expect(favoritesWettestWeek(inputs({ favorites: [week(brest, 1), week(lyon, 1)] }))).toEqual([])
    expect(favoritesWettestWeek(inputs({ favorites: [week(brest, 3)] }))).toEqual([])
    expect(favoritesWettestWeek(inputs({ favorites: [week(brest, 0.1), week(lyon, 0)] }))).toEqual(
      [],
    )
  })

  it('2. compares the wettest and the driest favourite this month', () => {
    const month = (place: Place, mm: number) => ({ place, rain: rain('2026-12-01', YESTERDAY, mm) })
    const favorites = [month(brest, 6), month(lyon, 2.5), month(nice, 2)]
    // Not on the first days of the month.
    expect(favoritesRatioMonth(inputs({ favorites }))).toEqual([])
    const later = '2026-12-20'
    const longer = (place: Place, mm: number) => ({
      place,
      rain: rain('2026-12-01', '2026-12-19', mm),
    })
    const list = favoritesRatioMonth(
      inputs({ today: later, favorites: [longer(brest, 6), longer(lyon, 2.5), longer(nice, 2)] }),
    )
    expect(texts(list)).toEqual([
      'Ce mois-ci, il est tombé 3 fois plus de pluie à Brest qu’à Nice.',
    ])
    // Too close to tell.
    expect(
      favoritesRatioMonth(
        inputs({ today: later, favorites: [longer(brest, 2.5), longer(nice, 2)] }),
      ),
    ).toEqual([])
  })

  it('3. counts the favourites where it rained yesterday', () => {
    const y = (place: Place, mm: number) => ({ place, rain: { [YESTERDAY]: mm } })
    expect(
      texts(favoritesRainedYesterday(inputs({ favorites: [y(brest, 4), y(lyon, 0), y(nice, 1)] }))),
    ).toEqual(['Hier, il a plu dans 2 de vos 3 villes.'])
    expect(
      texts(favoritesRainedYesterday(inputs({ favorites: [y(brest, 4), y(lyon, 2)] }))),
    ).toEqual(['Hier, il a plu dans toutes vos villes.'])
    expect(
      texts(favoritesRainedYesterday(inputs({ favorites: [y(brest, 0), y(lyon, 0.1)] }))),
    ).toEqual(['Hier, temps sec dans toutes vos villes.'])
    // A little rain but no rainy day: not « sec », not « il a plu ».
    expect(favoritesRainedYesterday(inputs({ favorites: [y(brest, 0.5), y(lyon, 0)] }))).toEqual([])
    expect(
      favoritesRainedYesterday(inputs({ favorites: [y(brest, 4), { place: lyon, rain: {} }] })),
    ).toEqual([])
  })
})

describe('« vos villes » include the home town', () => {
  const week = (place: Place, mm: number): PlaceEstimate => ({
    place,
    rain: rain('2026-11-28', YESTERDAY, mm),
  })
  const y = (place: Place, mm: number) => ({ place, rain: { [YESTERDAY]: mm } })

  it('counts home even when it is not a favourite', () => {
    const home = week(nice, 4)
    // One favourite is enough: with home, that makes two towns.
    expect(
      texts(favoritesWettestWeek(inputs({ home, homeChosen: true, favorites: [week(brest, 3)] }))),
    ).toEqual([
      'C’est chez vous qu’il a le plus plu parmi vos villes ces 7 derniers jours : 28 mm (estimation).',
    ])
    expect(
      texts(
        favoritesRainedYesterday(
          inputs({ home: y(nice, 0), homeChosen: true, favorites: [y(brest, 4), y(lyon, 2)] }),
        ),
      ),
    ).toEqual(['Hier, il a plu dans 2 de vos 3 villes.'])
  })

  it('says « chez vous » in a ratio', () => {
    const longer = (place: Place, mm: number) => ({
      place,
      rain: rain('2026-12-01', '2026-12-19', mm),
    })
    expect(
      texts(
        favoritesRatioMonth(
          inputs({
            today: '2026-12-20',
            home: longer(nice, 1),
            homeChosen: true,
            favorites: [longer(brest, 3)],
          }),
        ),
      ),
    ).toEqual(['Ce mois-ci, il est tombé 3 fois plus de pluie à Brest que chez vous (estimation).'])
  })

  it('counts home once when it is also a favourite', () => {
    const home = y(brest, 4)
    expect(
      texts(
        favoritesRainedYesterday(
          inputs({ home, homeChosen: true, favorites: [y(brest, 4), y(lyon, 0), y(nice, 0)] }),
        ),
      ),
    ).toEqual(['Hier, il a plu dans 1 de vos 3 villes.'])
  })

  it('takes yesterday at home from the gauge when it was read', () => {
    // Open-Meteo says dry at home, but the gauge read 4 mm: it rained there.
    expect(
      texts(
        favoritesRainedYesterday(
          inputs({
            readings: readings(YESTERDAY, [4]),
            home: y(nice, 0),
            homeChosen: true,
            favorites: [y(brest, 0), y(lyon, 0)],
          }),
        ),
      ),
    ).toEqual(['Hier, il a plu dans 1 de vos 3 villes.'])
  })

  it('says nothing about « vos villes » while the home estimates are missing', () => {
    expect(
      favoritesRainedYesterday(inputs({ homeChosen: true, favorites: [y(brest, 4), y(lyon, 2)] })),
    ).toEqual([])
  })
})

describe('home against the favourites', () => {
  it('4. compares home with each favourite since 1 January', () => {
    const list = homeVsFavoriteYear(
      inputs({
        readings: readEveryDay(1),
        favorites: [
          { place: brest, rain: yearOf(2) },
          { place: lyon, rain: yearOf(1) },
        ],
      }),
    )
    expect(texts(list)).toEqual([
      'Cette année, il est tombé 2 fois plus d’eau à Brest que chez vous.',
      'Cette année, il est tombé à peu près autant d’eau à Lyon que chez vous.',
    ])
  })

  it('4. says « sur vos jours relevés » when some days were not read', () => {
    const rs = readEveryDay(2).filter((r) => !r.start.startsWith('2026-03'))
    const list = homeVsFavoriteYear(
      inputs({ readings: rs, favorites: [{ place: brest, rain: yearOf(1) }] }),
    )
    expect(texts(list)).toEqual([
      'Sur vos jours relevés cette année, il est tombé 2 fois moins d’eau à Brest que chez vous.',
    ])
  })

  it('4. needs the whole year of the town, and skips the home town', () => {
    const partial = rain('2026-06-01', '2026-12-10', 2)
    expect(
      homeVsFavoriteYear(
        inputs({ readings: readEveryDay(1), favorites: [{ place: brest, rain: partial }] }),
      ),
    ).toEqual([])
    expect(
      homeVsFavoriteYear(
        inputs({
          readings: readEveryDay(1),
          home: { place: brest, rain: yearOf(2) },
          favorites: [{ place: brest, rain: yearOf(2) }],
        }),
      ),
    ).toEqual([])
  })

  it('4. says nothing on 1 January (the year has just begun)', () => {
    expect(
      homeVsFavoriteYear(
        inputs({
          today: '2027-01-01',
          readings: readEveryDay(1),
          favorites: [{ place: brest, rain: yearOf(2) }],
        }),
      ),
    ).toEqual([])
  })

  it('5. home is the wettest or the driest of the favourites this month', () => {
    const today = '2026-12-20'
    const rs = readings('2026-12-01', Array(19).fill(3))
    const month = (place: Place, mm: number) => ({
      place,
      rain: rain('2026-12-01', '2026-12-19', mm),
    })
    expect(
      texts(
        homeRankFavoritesMonth(
          inputs({ today, readings: rs, favorites: [month(brest, 2), month(lyon, 1)] }),
        ),
      ),
    ).toEqual(['Ce mois-ci, c’est chez vous qu’il a le plus plu, devant toutes vos villes.'])
    expect(
      texts(
        homeRankFavoritesMonth(
          inputs({ today, readings: rs, favorites: [month(brest, 4), month(lyon, 5)] }),
        ),
      ),
    ).toEqual(['Ce mois-ci, c’est chez vous qu’il a le moins plu, parmi toutes vos villes.'])
    expect(
      homeRankFavoritesMonth(
        inputs({ today, readings: rs, favorites: [month(brest, 4), month(lyon, 1)] }),
      ),
    ).toEqual([])
    // Fewer than 7 days read.
    expect(
      homeRankFavoritesMonth(
        inputs({
          today,
          readings: readings('2026-12-01', [3, 3]),
          favorites: [month(brest, 2), month(lyon, 1)],
        }),
      ),
    ).toEqual([])
  })

  it('6. yesterday at home against a favourite, only when yesterday was read', () => {
    const rs = readings('2026-12-01', [0, 0, 0, 4.5])
    const y = (place: Place, mm: number) => ({ place, rain: { [YESTERDAY]: mm } })
    expect(
      texts(
        homeVsFavoriteYesterday(inputs({ readings: rs, favorites: [y(brest, 12), y(lyon, 0)] })),
      ),
    ).toEqual([
      'Hier, 4,5 mm chez vous, et 12 mm à Brest.',
      'Hier, 4,5 mm chez vous, mais temps sec à Lyon.',
    ])
    const dry = readings('2026-12-01', [0, 0, 0, 0])
    expect(
      texts(
        homeVsFavoriteYesterday(inputs({ readings: dry, favorites: [y(brest, 12), y(lyon, 0)] })),
      ),
    ).toEqual(['Hier, pas une goutte chez vous, mais 12 mm à Brest.'])
    const notRead = readings('2026-12-01', [0, 0, 0])
    expect(
      homeVsFavoriteYesterday(inputs({ readings: notRead, favorites: [y(brest, 12)] })),
    ).toEqual([])
  })
})

describe('reference towns', () => {
  /** 40 towns: town i gets `i / 10` mm a day; `special` overrides some towns' rain. */
  function france(special: Record<number, DailyRain> = {}): AnecdoteInputs['france'] {
    const towns = Array.from({ length: 40 }, (_, i) => ({
      place: town(`Ville ${i}`, 40 + i / 10),
      rain: special[i] ?? yearOf(i / 10),
    }))
    return { count: 40, towns }
  }

  it('7. names the wettest town yesterday, these 7 days and this year', () => {
    const list = franceWettest(inputs({ france: france({ 7: yearOf(5, { [YESTERDAY]: 18 }) }) }))
    expect(texts(list)).toEqual([
      'Parmi 40 grandes villes de France, c’est à Ville 7 qu’il a le plus plu hier : 18 mm.',
      'Parmi 40 grandes villes de France, c’est à Ville 7 qu’il a le plus plu ces 7 derniers jours : 48 mm.',
      'Parmi 40 grandes villes de France, c’est à Ville 7 qu’il a le plus plu cette année : 1\u202f703 mm.',
    ])
  })

  it('7. says nothing while a town misses a day', () => {
    const list = franceWettest(inputs({ france: france({ 3: rain('2026-11-20', YESTERDAY, 50) }) }))
    // The year of town 3 is unknown: only yesterday and the week are certain.
    expect(list.map((a) => a.id)).toHaveLength(2)
    expect(texts(list)[0]).toContain('Ville 3')
  })

  it('8. names the driest town this month and this year', () => {
    const list = franceDriest(inputs({ today: '2026-12-20', france: france() }))
    expect(texts(list)).toEqual([
      'Parmi 40 grandes villes de France, c’est à Ville 0 qu’il a le moins plu ce mois-ci : pas une goutte.',
      'Parmi 40 grandes villes de France, c’est à Ville 0 qu’il a le moins plu cette année : pas une goutte.',
    ])
  })

  it('9. ranks home among the towns this year, on the days read', () => {
    // 2 mm a day at home: towns 0 to 19 had less.
    const list = franceHomeRank(inputs({ readings: readEveryDay(2), france: france() }))
    expect(texts(list)).toEqual([
      'Parmi 40 grandes villes de France, 20 ont eu moins de pluie que chez vous cette année.',
    ])
    const wet = franceHomeRank(inputs({ readings: readEveryDay(5), france: france() }))
    expect(texts(wet)).toEqual([
      'Parmi 40 grandes villes de France, aucune n’a eu autant de pluie que chez vous cette année.',
    ])
    const few = readings('2026-11-01', Array(20).fill(2))
    expect(franceHomeRank(inputs({ readings: few, france: france() }))).toEqual([])
  })

  it('says nothing without the towns', () => {
    const i = inputs({ readings: readEveryDay(2) })
    expect([...franceWettest(i), ...franceDriest(i), ...franceHomeRank(i)]).toEqual([])
  })
})

describe('gauge only', () => {
  it('10. tells the current dry streak, as the record of the year', () => {
    const rs = readEveryDay((d) => (d >= '2026-11-20' ? 0 : d.endsWith('5') ? 3 : 0))
    expect(texts(dryStreak(inputs({ readings: rs })))).toEqual([
      'Ici, c’est la sécheresse : 19 jours sans pluie d’affilée, votre record de l’année.',
    ])
  })

  it('10. tells a shorter current streak and the record apart', () => {
    const rs = readEveryDay((d) =>
      d >= '2026-11-28' ? 0 : d >= '2026-07-01' && d <= '2026-07-20' ? 0 : 3,
    )
    expect(texts(dryStreak(inputs({ readings: rs })))).toEqual([
      '7 jours d’affilée sans pluie chez vous : la goutte s’ennuie.',
      'Votre plus longue série sans pluie cette année : 20 jours d’affilée, jusqu’au 20 juillet.',
    ])
  })

  it('10. a day without reading breaks the streak', () => {
    const rs = readEveryDay(0).filter((r) => !r.start.startsWith('2026-12-01'))
    // Only 3 dry days since: too short to tell; the record stays.
    expect(texts(dryStreak(inputs({ readings: rs })))).toEqual([
      'Votre plus longue série sans pluie cette année : 334 jours d’affilée, jusqu’au 30 novembre.',
    ])
  })

  it('11. tells the wettest day read this year', () => {
    const rs = readEveryDay((d) => (d === '2026-10-14' ? 32 : 1))
    expect(texts(wettestDay(inputs({ readings: rs })))).toEqual([
      'Votre plus grosse pluie relevée cette année : 32 mm, le 14 octobre.',
    ])
    expect(wettestDay(inputs({ readings: readEveryDay(0) }))).toEqual([])
  })

  it('12. tells what fell one year ago, only with a reading that day', () => {
    const rain = (mm: number) => yearAgo(inputs({ readings: readings('2025-12-05', [mm]) }))
    expect(texts(rain(14))).toEqual(['Il y a un an jour pour jour, il tombait 14 mm chez vous.'])
    expect(texts(rain(0))).toEqual(['Il y a un an jour pour jour, pas une goutte chez vous.'])
    expect(texts(rain(0.5))).toEqual(['Il y a un an jour pour jour, à peine 0,5 mm chez vous.'])
    expect(yearAgo(inputs({ readings: readings('2025-12-06', [3]) }))).toEqual([])
  })

  it('13. turns this month into litres per square metre', () => {
    expect(texts(litresMonth(inputs({ readings: readings('2026-12-01', [40, 46.5]) })))).toEqual([
      'Le saviez-vous ? Vos 86,5 mm de ce mois-ci, c’est 86,5 litres d’eau par mètre carré.',
    ])
    expect(litresMonth(inputs())).toEqual([])
  })

  it('14. compares the rainy days with the whole same month last year', () => {
    const lastYear = readings(
      '2025-12-01',
      Array.from({ length: 31 }, (_, i) => (i < 9 ? 5 : 0)),
    )
    const now = (amounts: number[]) =>
      texts(
        rainyDaysVsLastYear(
          inputs({ readings: [...lastYear, ...readings('2026-12-01', amounts)] }),
        ),
      )
    expect(now([2, 0, 3, 0])).toEqual([
      '2 jours de pluie ce mois-ci pour l’instant, contre 9 sur tout décembre 2025.',
    ])
    expect(now([0, 0, 0, 0])).toEqual([
      'Aucun jour de pluie ce mois-ci pour l’instant, contre 9 sur tout décembre 2025.',
    ])
    // A day of this month not read: not certain.
    expect(now([2, 0, 3])).toEqual([])
    // Last year's month not fully read.
    expect(
      rainyDaysVsLastYear(
        inputs({ readings: [...lastYear.slice(1), ...readings('2026-12-01', [2, 0, 3, 0])] }),
      ),
    ).toEqual([])
  })

  it('14. says when this month already beats last year', () => {
    const lastYear = readings(
      '2025-12-01',
      Array.from({ length: 31 }, (_, i) => (i < 2 ? 5 : 0)),
    )
    expect(
      texts(
        rainyDaysVsLastYear(
          inputs({ readings: [...lastYear, ...readings('2026-12-01', [2, 2, 3, 0])] }),
        ),
      ),
    ).toEqual(['Déjà 3 jours de pluie ce mois-ci : plus que sur tout décembre 2025 (2).'])
  })
})

describe('forecast and estimate', () => {
  const forecast = (amounts: number[]) => ({
    place: home,
    rain: Object.fromEntries(amounts.map((mm, i) => [addDays(TODAY, i), mm])),
  })

  it('15. tells when the next rain is expected at home', () => {
    const say = (amounts: number[]) => texts(nextRain(inputs({ home: forecast(amounts) })))
    expect(say([0, 0, 0.5, 0, 4, 0])).toEqual([
      'Psst… pas de pluie prévue chez vous avant mercredi.',
    ])
    expect(say([0, 8, 0, 0, 0, 0])).toEqual(['Environ 8 mm de pluie prévus demain chez vous.'])
    expect(say([6, 0, 0, 0, 0, 0])).toEqual([
      'Sortez le parapluie : environ 6 mm prévus aujourd’hui chez vous.',
    ])
    expect(say([0, 0, 0, 0, 0, 0])).toEqual([
      'Psst… pas de pluie prévue chez vous ces 6 prochains jours.',
    ])
    // The forecast is incomplete: nothing.
    expect(say([0, 0, 0])).toEqual([])
    expect(nextRain(inputs())).toEqual([])
  })

  it('16. compares the gauge with Open-Meteo this month (7 days at least)', () => {
    const today = '2026-12-20'
    const rs = readings('2026-12-01', Array(19).fill(2.7))
    const estimate = { place: home, rain: rain('2026-12-01', '2026-12-25', 2.5) }
    expect(texts(gaugeVsEstimate(inputs({ today, readings: rs, home: estimate })))).toEqual([
      'Ce mois-ci, votre pluviomètre a mesuré 8 % de plus qu’Open-Meteo.',
    ])
    const close = readings('2026-12-01', Array(19).fill(2.5))
    expect(texts(gaugeVsEstimate(inputs({ today, readings: close, home: estimate })))).toEqual([
      'Ce mois-ci, votre pluviomètre a mesuré à peu près autant qu’Open-Meteo.',
    ])
    // Only 4 days read this month.
    expect(
      gaugeVsEstimate(inputs({ readings: readings('2026-12-01', [1, 1, 1, 1]), home: estimate })),
    ).toEqual([])
  })
})

describe('offline', () => {
  it('only the gauge speaks without estimates', () => {
    const rs = readEveryDay((d) =>
      d === '2026-10-14' ? 32 : d === '2026-12-01' ? 5 : d >= '2026-11-20' ? 0 : 2,
    )
    const kinds = new Set(collectAnecdotes(inputs({ readings: rs })).map((a) => a.kind))
    expect([...kinds].sort()).toEqual(['dry-streak', 'litres-month', 'wettest-day'].sort())
  })

  it('nothing at all without data', () => {
    expect(collectAnecdotes(inputs())).toEqual([])
  })
})

// ------------------------------------------------------------ Selection

function fake(kind: AnecdoteKind, n: number): Anecdote {
  const text = `${kind} ${n}`
  return { kind, id: `${kind}:${text}`, segments: [{ text }] }
}

const POOL: Anecdote[] = [
  fake('dry-streak', 1),
  fake('wettest-day', 1),
  fake('litres-month', 1),
  fake('year-ago', 1),
  fake('next-rain', 1),
  fake('france-wettest', 1),
  fake('france-wettest', 2),
  fake('france-wettest', 3),
]

/** Shows the anecdote of each day from `first` for `days` days, as the app would. */
function simulate(first: string, days: number, pool = POOL) {
  let history: HistoryEntry[] = []
  const shown: (Anecdote | null)[] = []
  for (let i = 0; i < days; i++) {
    const day = addDays(first, i)
    const s = currentAnecdote(pool, history, day)
    history = s.history
    shown.push(s.anecdote)
  }
  return { shown, history }
}

describe('choosing the anecdote of the day', () => {
  it('is the same all day (deterministic, kept in the history)', () => {
    const first = currentAnecdote(POOL, [], TODAY)
    expect(currentAnecdote(POOL, [], TODAY).anecdote).toEqual(first.anecdote)
    expect(first.changed).toBe(true)
    const again = currentAnecdote([...POOL].reverse(), first.history, TODAY)
    expect(again.anecdote).toEqual(first.anecdote)
    expect(again.changed).toBe(false)
  })

  it('stays the same when more facts become known later in the day', () => {
    const first = currentAnecdote(POOL.slice(0, 3), [], TODAY)
    const later = currentAnecdote(POOL, first.history, TODAY)
    expect(later.anecdote).toEqual(first.anecdote)
  })

  it('updates the same kind when its figures change during the day', () => {
    const pool = [fake('dry-streak', 1), fake('wettest-day', 1)]
    const first = currentAnecdote(pool, [], TODAY)
    const kind = first.anecdote!.kind
    const updated = pool.map((a) => (a.kind === kind ? fake(kind, 2) : a))
    const later = currentAnecdote(updated, first.history, TODAY)
    expect(later.anecdote).toEqual(fake(kind, 2))
    expect(later.history.filter((e) => e.day === TODAY)).toHaveLength(1)
  })

  it('never tells the same kind two days in a row', () => {
    const { shown } = simulate('2026-11-01', 40)
    for (let i = 1; i < shown.length; i++) {
      if (shown[i] && shown[i - 1]) expect(shown[i]!.kind).not.toBe(shown[i - 1]!.kind)
    }
  })

  it('never repeats an anecdote seen in the last 7 days', () => {
    const { shown } = simulate('2026-11-01', 40)
    shown.forEach((a, i) => {
      if (!a) return
      const before = shown.slice(Math.max(0, i - 7), i).map((b) => b?.id)
      expect(before).not.toContain(a.id)
    })
    // Eight anecdotes, one a day: each comes back after a week.
    expect(shown.filter((a) => a !== null).length).toBeGreaterThan(30)
  })

  it('shows nothing rather than a repeat', () => {
    const pool = [fake('dry-streak', 1)]
    const { shown } = simulate(TODAY, 3, pool)
    expect(shown.map((a) => a?.id ?? null)).toEqual([pool[0].id, null, null])
  })

  it('shows nothing when nothing is certain', () => {
    expect(currentAnecdote([], [], TODAY)).toEqual({ anecdote: null, history: [], changed: false })
  })

  it('forgets what is older than 7 days', () => {
    const old: HistoryEntry = { day: '2026-11-01', kind: 'year-ago', id: 'x' }
    expect(currentAnecdote([], [old], TODAY).history).toEqual([])
  })

  it('picks the kind first, so a town-by-town kind is not told more often', () => {
    const picks = Array.from(
      { length: 200 },
      (_, i) => currentAnecdote(POOL, [], addDays('2026-01-01', i)).anecdote!.kind,
    )
    const france = picks.filter((k) => k === 'france-wettest').length
    expect(france).toBeLessThan(200 * 0.35)
  })
})

describe('a tap on the mascot', () => {
  it('shows another anecdote, of another kind, deterministically', () => {
    const day = currentAnecdote(POOL, [], TODAY)
    const tap = nextAnecdote(POOL, day.history, TODAY, day.anecdote!)
    expect(tap.anecdote!.id).not.toBe(day.anecdote!.id)
    expect(tap.anecdote!.kind).not.toBe(day.anecdote!.kind)
    expect(nextAnecdote(POOL, day.history, TODAY, day.anecdote!)).toEqual(tap)
    // The tapped one is what shows now, until the next tap.
    expect(currentAnecdote(POOL, tap.history, TODAY).anecdote).toEqual(tap.anecdote)
  })

  it('goes through every anecdote before coming back to the oldest one', () => {
    let s = currentAnecdote(POOL, [], TODAY)
    const ids = [s.anecdote!.id]
    for (let i = 0; i < POOL.length; i++) {
      s = nextAnecdote(POOL, s.history, TODAY, s.anecdote!)
      ids.push(s.anecdote!.id)
    }
    expect(new Set(ids.slice(0, POOL.length)).size).toBe(POOL.length)
    expect(ids[POOL.length]).toBe(ids[0])
  })

  it('keeps the only anecdote there is', () => {
    const pool = [fake('dry-streak', 1)]
    const day = currentAnecdote(pool, [], TODAY)
    const tap = nextAnecdote(pool, day.history, TODAY, day.anecdote!)
    expect(tap).toEqual({ anecdote: pool[0], history: day.history, changed: false })
  })

  it('counts as seen for the next days', () => {
    const day = currentAnecdote(POOL, [], TODAY)
    const tap = nextAnecdote(POOL, day.history, TODAY, day.anecdote!)
    const tomorrow = currentAnecdote(POOL, tap.history, addDays(TODAY, 1))
    expect([day.anecdote!.id, tap.anecdote!.id]).not.toContain(tomorrow.anecdote!.id)
  })
})
