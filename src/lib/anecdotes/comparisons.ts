/**
 * Concrete comparisons for an amount of rain read at home (1 mm = 1 litre
 * per square metre): glasses, watering cans, bathtubs, and the height the
 * year's rain would reach. Only round, sensible counts are said (at least
 * 2 of the object, never hundreds of glasses).
 */

/** Litres held by each object. */
export const GLASS_L = 0.25
export const WATERING_CAN_L = 10
export const BATHTUB_L = 150
/** The roof the bathtubs are filled from, in square metres. */
export const ROOF_M2 = 100

/** Fewer than this many objects is not worth a comparison (no « 0,3 baignoire »). */
export const MIN_COUNT = 2
/** More than this many objects means nothing to anyone. */
export const MAX_COUNT = 200

export type FriendlyCount = { count: number; about: boolean }

/**
 * A friendly whole number of objects: exact below 50, then to the nearest
 * 5 (below 200) or 10. `about` (« environ ») when rounding changed it a lot:
 * by 10 % or more, or at all once rounded to 5 or 10. `null` outside
 * `MIN_COUNT`–`MAX_COUNT`.
 */
export function friendlyCount(exact: number): FriendlyCount | null {
  if (!(exact >= MIN_COUNT) || exact > MAX_COUNT) return null
  const step = exact < 50 ? 1 : exact < 200 ? 5 : 10
  const count = Math.round(exact / step) * step
  const off = Math.abs(count - exact)
  const about = off > 1e-9 && (step > 1 || off / exact >= 0.1)
  return { count, about }
}

export type CountedObject = { one: string; many: string }

export const GLASSES: CountedObject = { one: 'verre d’eau', many: 'verres d’eau' }
export const WATERING_CANS: CountedObject = { one: 'arrosoir', many: 'arrosoirs' }
export const BATHTUBS: CountedObject = { one: 'baignoire', many: 'baignoires' }

/** `48 verres d’eau`, `environ 170 verres d’eau`, `1 arrosoir`. */
export function countText({ count, about }: FriendlyCount, object: CountedObject): string {
  return `${about ? 'environ ' : ''}${count} ${count === 1 ? object.one : object.many}`
}

/** Glasses on each square metre. */
export const glassesPerM2 = (mm: number) => friendlyCount(mm / GLASS_L)
/** Watering cans on each square metre. */
export const cansPerM2 = (mm: number) => friendlyCount(mm / WATERING_CAN_L)
/** Bathtubs from the roof. */
export const bathtubsOnRoof = (mm: number) => friendlyCount((mm * ROOF_M2) / BATHTUB_L)

/** Heights on a standing person, in centimetres, highest last. */
export const LANDMARKS = [
  { cm: 10, words: 'jusqu’à la cheville' },
  { cm: 30, words: 'à mi-mollet' },
  { cm: 50, words: 'jusqu’aux genoux' },
  { cm: 100, words: 'jusqu’à la taille' },
] as const

/** The highest landmark the water reaches; `null` below the ankle. */
export function landmarkOf(mm: number): string | null {
  const cm = mm / 10
  return LANDMARKS.filter((l) => cm >= l.cm).at(-1)?.words ?? null
}
