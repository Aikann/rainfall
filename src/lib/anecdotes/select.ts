/**
 * Which anecdote the mascot tells: one a day, the same all day, chosen
 * from the day (no randomness). Preferably one not seen in the last 7 days
 * and not of yesterday's kind; with nothing new, one seen more than 3 days
 * ago (the one seen longest ago); never one seen in the last 3 days. A tap
 * on the mascot asks for another one. The history of what was shown is
 * kept by the caller.
 */
import { addDays, type DayKey } from '../domain'
import type { Anecdote, AnecdoteKind } from './candidates'

/** One anecdote shown; `daily` for the anecdote of the day (not a tap). */
export type HistoryEntry = {
  day: DayKey
  kind: AnecdoteKind
  id: string
  daily?: boolean
  /** Said as a concrete comparison (glasses, bathtubs…). */
  comparison?: boolean
}

/** An anecdote seen within this many days is told again only when nothing new is left. */
export const HISTORY_DAYS = 7
/** An anecdote seen within this many days is never told again (seen on day −4: allowed). */
export const NO_REPEAT_DAYS = 3

export type Selection = {
  anecdote: Anecdote | null
  /** The history to keep (pruned); `changed` when something was added or replaced. */
  history: HistoryEntry[]
  changed: boolean
}

/** 32-bit FNV-1a: a stable number from a text, to choose without randomness. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function pick<T>(items: readonly T[], seed: string): T {
  return items[hash(seed) % items.length]
}

/**
 * Chooses a kind first, then an anecdote of that kind, so a kind with many
 * sentences (one per town) is not told more often than the others.
 */
function choose(candidates: readonly Anecdote[], seed: string): Anecdote {
  const kinds = [...new Set(candidates.map((c) => c.kind))].sort()
  const kind = pick(kinds, seed)
  const ofKind = candidates.filter((c) => c.kind === kind).sort((a, b) => (a.id < b.id ? -1 : 1))
  return pick(ofKind, `${seed}|${kind}`)
}

/**
 * What can be told today: every plain sentence, and for each kind at most
 * one comparison (chosen by the day), only next to a plain sentence of its
 * kind, so a comparison is never forced and never outnumbers them.
 */
export function todaysCandidates(candidates: readonly Anecdote[], today: DayKey): Anecdote[] {
  const plain = candidates.filter((c) => !c.comparison)
  const kinds = [...new Set(plain.map((c) => c.kind))].sort()
  const comparisons = kinds.flatMap((kind) => {
    const ofKind = candidates
      .filter((c) => c.comparison && c.kind === kind)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
    return ofKind.length > 0 ? [pick(ofKind, `${today}|${kind}|comparison`)] : []
  })
  return [...plain, ...comparisons]
}

/**
 * Picks among `candidates` by preference: those not seen lately and not of
 * the `avoid` kind; then those seen more than `NO_REPEAT_DAYS` days ago
 * (longest ago first); then the same two of the `avoid` kind. `null` when
 * everything left was seen in the last `NO_REPEAT_DAYS` days.
 */
function prefer(
  candidates: readonly Anecdote[],
  history: readonly HistoryEntry[],
  today: DayKey,
  seed: string,
  avoid: AnecdoteKind | undefined,
): Anecdote | null {
  const lastSeen = new Map<string, DayKey>()
  for (const e of history) if (e.day > (lastSeen.get(e.id) ?? '')) lastSeen.set(e.id, e.day)
  const repeatBefore = addDays(today, -NO_REPEAT_DAYS)
  for (const kindOk of [(c: Anecdote) => c.kind !== avoid, (c: Anecdote) => c.kind === avoid]) {
    const pool = candidates.filter(kindOk)
    const fresh = pool.filter((c) => !lastSeen.has(c.id))
    if (fresh.length > 0) return choose(fresh, seed)
    const old = pool.filter((c) => lastSeen.get(c.id)! < repeatBefore)
    if (old.length > 0) {
      const oldest = old.map((c) => lastSeen.get(c.id)!).sort()[0]
      return choose(
        old.filter((c) => lastSeen.get(c.id) === oldest),
        seed,
      )
    }
  }
  return null
}

/** Entries of the last `HISTORY_DAYS` days and today; older ones are forgotten. */
export function pruneHistory(history: readonly HistoryEntry[], today: DayKey): HistoryEntry[] {
  const oldest = addDays(today, -HISTORY_DAYS)
  return history.filter((e) => e.day >= oldest && e.day <= today)
}

/**
 * The anecdote shown now: the last one shown today if it still holds,
 * otherwise the anecdote of the day (added to the history).
 */
export function currentAnecdote(
  all: readonly Anecdote[],
  history: readonly HistoryEntry[],
  today: DayKey,
): Selection {
  const kept = pruneHistory(history, today)
  const candidates = todaysCandidates(all, today)
  const shown = kept.filter((e) => e.day === today).at(-1)
  if (shown) {
    const same = all.find((c) => c.id === shown.id)
    if (same) return { anecdote: same, history: kept, changed: false }
    // Its figures changed during the day (a new reading…): the same kind, updated,
    // said the same way (a plain sentence does not turn into a comparison).
    const sameKind = candidates.filter((c) => c.kind === shown.kind)
    const sameWay = sameKind.filter((c) => !!c.comparison === !!shown.comparison)
    const updated = sameWay.length > 0 ? sameWay : sameKind
    if (updated.length > 0) {
      const anecdote = choose(updated, today)
      const entry = { ...shown, id: anecdote.id, comparison: anecdote.comparison }
      return {
        anecdote,
        history: kept.map((e) => (e === shown ? entry : e)),
        changed: true,
      }
    }
  }
  const yesterday = addDays(today, -1)
  const yesterdayKind = kept.filter((e) => e.day === yesterday && e.daily).at(-1)?.kind
  const anecdote = prefer(candidates, kept, today, today, yesterdayKind)
  if (!anecdote) return { anecdote: null, history: kept, changed: false }
  return {
    anecdote,
    history: [
      ...kept,
      {
        day: today,
        kind: anecdote.kind,
        id: anecdote.id,
        daily: true,
        comparison: anecdote.comparison,
      },
    ],
    changed: true,
  }
}

/**
 * Another anecdote, after a tap on the mascot, by the same rules as the
 * anecdote of the day, avoiding the current kind rather than yesterday's.
 * A tap must always show something else when there is anything else: when
 * all was seen lately, the one seen longest ago comes back (the 3-day rule
 * is for the anecdote of the day, not for a tap). Only with no other
 * sentence at all does the current one stay.
 */
export function nextAnecdote(
  all: readonly Anecdote[],
  history: readonly HistoryEntry[],
  today: DayKey,
  current: Anecdote,
): Selection {
  const kept = pruneHistory(history, today)
  const others = todaysCandidates(all, today).filter((c) => c.id !== current.id)
  const seed = `${today}#${kept.filter((e) => e.day === today).length}`
  const anecdote = prefer(others, kept, today, seed, current.kind) ?? seenLongestAgo(others, kept)
  if (!anecdote) return { anecdote: current, history: kept, changed: false }
  return {
    anecdote,
    history: [
      ...kept,
      { day: today, kind: anecdote.kind, id: anecdote.id, comparison: anecdote.comparison },
    ],
    changed: true,
  }
}

/** The candidate whose last showing is the oldest (history is in order); never seen first. */
function seenLongestAgo(
  candidates: readonly Anecdote[],
  history: readonly HistoryEntry[],
): Anecdote | null {
  let best: Anecdote | null = null
  let bestAt = Infinity
  for (const c of candidates) {
    const at = history.findLastIndex((e) => e.id === c.id)
    if (at < bestAt) {
      best = c
      bestAt = at
    }
  }
  return best
}
