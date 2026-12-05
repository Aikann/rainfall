/**
 * Bridges stored instants (ISO with seconds) and `<input type="datetime-local">`
 * values (minutes). An unchanged field keeps the exact stored instant, so a
 * new reading starting at the previous reading's end touches it exactly
 * instead of overlapping it by a few seconds.
 */
import { toLocalIso } from '../domain'
import { fromDatetimeLocal, toDatetimeLocal } from '../format'

/** The input value showing `iso` (empty when there is none). */
export function inputValueOf(iso: string | undefined): string {
  return iso ? toDatetimeLocal(new Date(iso)) : ''
}

/**
 * The instant to store for an input value: `original` when the field still
 * shows it, else the typed local time; `null` when empty or invalid.
 */
export function instantFromInput(value: string, original?: string): string | null {
  if (original && inputValueOf(original) === value) return original
  const date = fromDatetimeLocal(value)
  return date ? toLocalIso(date) : null
}
