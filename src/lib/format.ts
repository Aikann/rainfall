/**
 * French display helpers for amounts and dates, plus the stepper arithmetic.
 * Pure functions: no DOM, no Svelte.
 */

/** Rounds to the 0.1 mm precision of readings, avoiding float noise. */
export function roundAmount(value: number): number {
  return Math.round(value * 10) / 10
}

/** `6.5` → `"6,5"`, `14` → `"14"`, `1234.5` → `"1 234,5"` (French style, one decimal at most). */
export function formatAmount(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  })
    .format(roundAmount(value))
    .replace(/\s/g, '\u202f')
}

/**
 * Parses what the user typed: accepts a comma or a dot as decimal separator
 * and surrounding spaces. Returns `null` when it is not a non-negative number.
 * The result is rounded to 0.1 mm.
 */
export function parseAmount(text: string): number | null {
  const normalised = text.replace(/\s/g, '').replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalised)) return null
  const value = Number(normalised)
  return Number.isFinite(value) ? roundAmount(value) : null
}

/** Applies a − / + step, clamped to `[min, max]` and rounded to 0.1 mm. */
export function stepAmount(value: number, delta: number, min = 0, max = Infinity): number {
  return clampAmount(value + delta, min, max)
}

export function clampAmount(value: number, min = 0, max = Infinity): number {
  return roundAmount(Math.min(max, Math.max(min, value)))
}

/** `"jeudi 5 décembre"` → `"Jeudi 5 décembre"`, in the device's time zone. */
export function formatLongDate(date: Date, timeZone?: string): string {
  const text = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(date)
  return capitalize(text)
}

/** `"Décembre 2026"`. */
export function formatMonthYear(date: Date, timeZone?: string): string {
  const text = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(date)
  return capitalize(text)
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1)
}

/** `8 h 10`, `14 h` (French spoken style, easier to read than `08:10`). */
export function formatTime(date: Date): string {
  const minutes = date.getMinutes()
  return minutes === 0
    ? `${date.getHours()} h`
    : `${date.getHours()} h ${String(minutes).padStart(2, '0')}`
}

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Whole calendar days between two instants' local dates (`b` − `a`). */
function calendarDaysBetween(a: Date, b: Date): number {
  return Math.round((startOfLocalDay(b) - startOfLocalDay(a)) / 86_400_000)
}

/**
 * A moment relative to `now`, for sentences such as "depuis …":
 * `aujourd’hui à 8 h`, `hier à 18 h 30`, `mardi à 8 h 10` (within the last
 * week), else `le 3 décembre à 8 h` (with the year when it differs).
 */
export function formatMoment(date: Date, now: Date): string {
  const days = calendarDaysBetween(date, now)
  const time = formatTime(date)
  if (days === 0) return `aujourd’hui à ${time}`
  if (days === 1) return `hier à ${time}`
  if (days > 1 && days < 7) {
    const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(date)
    return `${weekday} à ${time}`
  }
  const sameYear = date.getFullYear() === now.getFullYear()
  const day = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric',
  }).format(date)
  return `le ${day} à ${time}`
}

/**
 * A moment after "de" with French elision: `d’hier à 8 h`, `d’aujourd’hui à 8 h`,
 * `de mardi à 8 h`, `du 3 décembre à 8 h`.
 */
export function formatMomentAfterDe(date: Date, now: Date): string {
  const moment = formatMoment(date, now)
  if (moment.startsWith('le ')) return `du ${moment.slice(3)}`
  if (/^[aeiouh]/.test(moment)) return `d’${moment}`
  return `de ${moment}`
}

/** `Mardi 3 décembre à 8 h 10`. */
export function formatDateTime(date: Date): string {
  return `${formatLongDate(date)} à ${formatTime(date)}`
}

/** `Mardi 3` (list rows, grouped by month). */
export function formatWeekdayAndDay(date: Date): string {
  return capitalize(
    new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric' }).format(date),
  )
}

/** An instant as the value of an `<input type="datetime-local">` (local time, minutes). */
export function toDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

/** Parses an `<input type="datetime-local">` value (local time); `null` if empty or invalid. */
export function fromDatetimeLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** `1 jour`, `3 jours`. */
export function formatDayCount(days: number): string {
  return days === 1 ? '1 jour' : `${days} jours`
}

/**
 * A reading's interval in full, for lists: `du lundi 2 à 7 h 45 au mardi 3 à 8 h 10`,
 * `du samedi 30 novembre à 8 h au mardi 3 décembre à 8 h` (months shown when they
 * differ), or `le mardi 3, de 7 h 45 à 18 h` within one day.
 */
export function formatInterval(start: Date, end: Date): string {
  const sameMonth = start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()
  const day = (date: Date) =>
    new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: sameMonth ? undefined : 'long',
    }).format(date)
  if (sameMonth && start.getDate() === end.getDate()) {
    return `le ${day(end)}, de ${formatTime(start)} à ${formatTime(end)}`
  }
  return `du ${day(start)} à ${formatTime(start)} au ${day(end)} à ${formatTime(end)}`
}
