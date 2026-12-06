/**
 * Anecdote sentences as segments, so the key figure or place is shown in
 * bold without building HTML.
 */
import { parseDayKey, type DayKey } from '../domain'

export type Segment = { text: string; strong?: boolean }

/** A segment shown in bold. */
export function strong(text: string): Segment {
  return { text, strong: true }
}

/** Joins plain strings and bold segments, merging neighbouring plain text. */
export function sentence(...parts: (string | Segment)[]): Segment[] {
  const segments: Segment[] = []
  for (const part of parts) {
    const segment = typeof part === 'string' ? { text: part } : part
    if (segment.text === '') continue
    const last = segments[segments.length - 1]
    if (last && !last.strong && !segment.strong) last.text += segment.text
    else segments.push({ ...segment })
  }
  return segments
}

export function plainText(segments: readonly Segment[]): string {
  return segments.map((s) => s.text).join('')
}

function dateOf(day: DayKey): Date {
  const { year, month, day: d } = parseDayKey(day)
  return new Date(year, month - 1, d)
}

/** `14 octobre`, `1er mars`. */
export function dayAndMonth(day: DayKey): string {
  const text = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(
    dateOf(day),
  )
  return text.replace(/^1 /, '1er ')
}

/** `samedi`. */
export function weekday(day: DayKey): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(dateOf(day))
}

/** `décembre 2025`. */
export function monthAndYear(day: DayKey): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(dateOf(day))
}
