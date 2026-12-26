/**
 * Data model and shared types of the rainfall domain.
 *
 * Instants are ISO 8601 strings with a UTC offset. Calendar computations
 * (days, months) always use the device's local time zone.
 */

/** How a reading was obtained. */
export type ReadingKind =
  /** Read from the gauge (including "no rain" readings of 0 mm). */
  | 'measured'
  /** 0 mm stated by the user ("rain fell only since yesterday"), not read from the gauge. */
  | 'declared-dry'

/** One gauge reading: the rain collected over the interval `start` → `end`. */
export type Reading = {
  /** UUID generated on the device. */
  id: string
  /** ISO datetime: start of the collection interval (gauge last emptied). */
  start: string
  /** ISO datetime: when the gauge was read. */
  end: string
  /** Water equivalent in millimetres, 0.1 mm precision, >= 0. */
  amountMm: number
  kind: ReadingKind
  /** Precipitation was (partly) snow. */
  snow: boolean
  snowDepthCm?: number
  /** Free text, stored even if unused by the UI. */
  comment?: string
  createdAt: string
  updatedAt: string
  /** Soft delete: deleted readings are kept but ignored everywhere. */
  deleted: boolean
}

/** The user-editable part of a reading, before it gets an id and timestamps. */
export type ReadingDraft = Pick<
  Reading,
  'start' | 'end' | 'amountMm' | 'kind' | 'snow' | 'snowDepthCm' | 'comment'
>

/** A time interval, as ISO datetimes. The end is exclusive. */
export type Interval = Pick<Reading, 'start' | 'end'>

/** User settings stored on the device. */
export type Settings = {
  firstName: string
  /** A day is rainy when its total is at least this amount. */
  rainyDayThresholdMm: number
  textSize: 'normal' | 'large' | 'x-large'
  /** From the setup code. */
  backup?: { url: string; secret: string }
  /** The home's town, for the Open-Meteo comparison (chosen by name). */
  location?: Place
  /** Towns kept in « Ailleurs », in the order they were added. */
  favoritePlaces?: Place[]
  /** Open-Meteo estimates on the history charts; absent = shown. */
  showEstimates?: boolean
  /** The mascot's daily anecdote on the home screen; absent = shown. */
  showAnecdotes?: boolean
  /** The mascot of the home screen; absent = the drop. */
  mascot?: MascotKind
}

/** `drop`: Perle, the rain drop; `frog`: Rainette, the frog. */
export type MascotKind = 'drop' | 'frog'

/** A town found with the Open-Meteo geocoding search. */
export type Place = {
  /** Town name, e.g. `Brest`; absent for an old location saved as bare coordinates. */
  name?: string
  /** Where it is, to tell namesakes apart, e.g. `Finistère, Bretagne`. */
  region?: string
  latitude: number
  longitude: number
}

/** Default rainy-day threshold, in millimetres. */
export const DEFAULT_RAINY_DAY_THRESHOLD_MM = 1

/** A local calendar day, formatted `YYYY-MM-DD`. */
export type DayKey = string

/** A local calendar month, formatted `YYYY-MM`. */
export type MonthKey = string

/**
 * Status of a calendar day:
 * - `rainy`: known total at or above the threshold;
 * - `dry`: known, below the threshold;
 * - `unknown`: no reading, or covered by a multi-day reading with rain (see `dayStatus`).
 */
export type DayStatus = 'rainy' | 'dry' | 'unknown'
