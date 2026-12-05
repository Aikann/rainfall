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
