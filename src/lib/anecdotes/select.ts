/**
 * Which anecdote the mascot tells: one a day, the same all day, chosen
 * from the day (no randomness); never the same kind two days in a row and
 * never one already seen in the last 7 days. A tap on the mascot asks for
 * another one. The history of what was shown is kept by the caller.
 */
import { addDays, type DayKey } from '../domain'
import type { Anecdote, AnecdoteKind } from './candidates'

/** One anecdote shown; `daily` for the anecdote of the day (not a tap). */
export type HistoryEntry = { day: DayKey; kind: AnecdoteKind; id: string; daily?: boolean }

/** An anecdote seen within this many days is not the anecdote of the day again. */
export const HISTORY_DAYS = 7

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
  candidates: readonly Anecdote[],
  history: readonly HistoryEntry[],
  today: DayKey,
): Selection {
  const kept = pruneHistory(history, today)
  const shown = kept.filter((e) => e.day === today).at(-1)
  if (shown) {
    const same = candidates.find((c) => c.id === shown.id)
    if (same) return { anecdote: same, history: kept, changed: false }
    // Its figures changed during the day (a new reading…): the same kind, updated.
    const updated = candidates.filter((c) => c.kind === shown.kind)
    if (updated.length > 0) {
      const anecdote = choose(updated, today)
      const entry = { ...shown, id: anecdote.id }
      return {
        anecdote,
        history: kept.map((e) => (e === shown ? entry : e)),
        changed: true,
      }
    }
  }
  const yesterday = addDays(today, -1)
  const yesterdayKind = kept.filter((e) => e.day === yesterday && e.daily).at(-1)?.kind
  const seen = new Set(kept.map((e) => e.id))
  const eligible = candidates.filter((c) => !seen.has(c.id) && c.kind !== yesterdayKind)
  if (eligible.length === 0) return { anecdote: null, history: kept, changed: false }
  const anecdote = choose(eligible, today)
  return {
    anecdote,
    history: [...kept, { day: today, kind: anecdote.kind, id: anecdote.id, daily: true }],
    changed: true,
  }
}

/**
 * Another anecdote, after a tap on the mascot: preferably one not seen in
 * the last days and of another kind; otherwise the one seen longest ago.
 * With nothing else to tell, the current one stays.
 */
export function nextAnecdote(
  candidates: readonly Anecdote[],
  history: readonly HistoryEntry[],
  today: DayKey,
  current: Anecdote,
): Selection {
  const kept = pruneHistory(history, today)
  const others = candidates.filter((c) => c.id !== current.id)
  if (others.length === 0) return { anecdote: current, history: kept, changed: false }
  const lastSeen = new Map(kept.map((e, i) => [e.id, i]))
  const fresh = others.filter((c) => !lastSeen.has(c.id))
  const freshOtherKind = fresh.filter((c) => c.kind !== current.kind)
  const seed = `${today}#${kept.filter((e) => e.day === today).length}`
  let anecdote: Anecdote
  if (freshOtherKind.length > 0) anecdote = choose(freshOtherKind, seed)
  else if (fresh.length > 0) anecdote = choose(fresh, seed)
  else {
    // Everything was seen lately: another kind first, then the one seen longest ago.
    const order = (c: Anecdote) => (c.kind === current.kind ? 1e6 : 0) + (lastSeen.get(c.id) ?? -1)
    anecdote = [...others].sort((a, b) => order(a) - order(b))[0]
  }
  return {
    anecdote,
    history: [...kept, { day: today, kind: anecdote.kind, id: anecdote.id }],
    changed: true,
  }
}
