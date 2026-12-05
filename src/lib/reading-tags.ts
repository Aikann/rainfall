/** Short French labels describing what is special about a reading (list rows, edit screen). */
import { coveredDays, isMultiDay, type Reading } from './domain'
import { formatDayCount } from './format'

export type ReadingTag = { label: string; tone: 'primary' | 'neutral' | 'success' }

export function readingTags(reading: Reading): ReadingTag[] {
  const tags: ReadingTag[] = []
  if (reading.kind === 'declared-dry') {
    tags.push({ label: 'Jours secs déclarés', tone: 'neutral' })
  } else if (reading.amountMm === 0) {
    tags.push({ label: 'Pas de pluie', tone: 'neutral' })
  }
  if (isMultiDay(reading)) {
    tags.push({ label: formatDayCount(coveredDays(reading).length), tone: 'primary' })
  }
  if (reading.snow) tags.push({ label: 'Neige', tone: 'primary' })
  if (reading.comment) tags.push({ label: 'Commentaire', tone: 'primary' })
  return tags
}
