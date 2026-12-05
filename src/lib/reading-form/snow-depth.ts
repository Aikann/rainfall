import { parseAmount } from '../format'

/** The optional snow depth field: empty → no depth; otherwise a number of cm. */
export function parseSnowDepth(text: string): { ok: true; cm?: number } | { ok: false } {
  if (text.trim() === '') return { ok: true }
  const cm = parseAmount(text)
  return cm === null ? { ok: false } : { ok: true, cm }
}
