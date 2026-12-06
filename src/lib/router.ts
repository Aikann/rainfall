/**
 * Tiny hash-based router. Hash URLs (`#/history`) work on GitHub Pages
 * without any server rewrite and survive the service worker cache.
 */

import type { Place } from './domain'

export type HistoryView = 'month' | 'year'

export type Route =
  | { name: 'welcome' }
  | { name: 'home' }
  | { name: 'new' }
  /** `period`: `YYYY-MM` (month view) or `YYYY` (year view); absent = the current one. */
  | { name: 'history'; view: HistoryView; period?: string }
  | { name: 'readings' }
  | { name: 'edit'; id: string }
  | { name: 'settings' }
  /** Online backup: status, setup code, restore. */
  | { name: 'backup' }
  /** Maintainer tool: builds a setup code from the script address and secret. Not linked. */
  | { name: 'setup-code' }
  /** Open-Meteo: home and favourite towns. */
  | { name: 'elsewhere' }
  /** One town; its name travels in the address so towns found by search work too. */
  | { name: 'place'; place: Place }
  /** Search a town to add to the favourites. */
  | { name: 'add-place' }
  /** Search the home's town; `back`: the address to return to (the settings if absent). */
  | { name: 'home-place'; back?: string }

export type RouteName = Route['name']

const HOME: Route = { name: 'home' }

/** Parses `location.hash` (with or without the leading `#`). Unknown → home. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '')
  const [first = '', second, ...rest] = path.split('/').filter((part) => part !== '')

  if (first === '') return HOME
  if (first === 'history') {
    const [period, ...extra] = rest
    if (extra.length > 0) return HOME
    if (second === undefined) return { name: 'history', view: 'month' }
    if (second !== 'month' && second !== 'year') return HOME
    if (period === undefined) return { name: 'history', view: second }
    const valid = second === 'month' ? /^\d{4}-(0[1-9]|1[0-2])$/ : /^\d{4}$/
    return valid.test(period) ? { name: 'history', view: second, period } : HOME
  }
  if (first === 'elsewhere' && second !== undefined) {
    if (second === 'add') return rest.length === 0 ? { name: 'add-place' } : HOME
    const place = parsePlaceSegments(second, rest)
    return place ? { name: 'place', place } : HOME
  }
  if (first === 'settings' && second === 'home') {
    if (rest.length === 0) return { name: 'home-place' }
    if (rest.length > 1) return HOME
    const back = safeDecode(rest[0]!)
    // Only an address of the app itself, and never this search again.
    return back?.startsWith('#/') && parseRoute(back).name !== 'home-place'
      ? { name: 'home-place', back }
      : { name: 'home-place' }
  }
  if (first === 'readings' && second !== undefined) {
    return rest.length === 0 ? { name: 'edit', id: decodeURIComponent(second) } : HOME
  }
  if (second !== undefined) return HOME
  switch (first) {
    case 'welcome':
    case 'new':
    case 'readings':
    case 'settings':
    case 'backup':
    case 'setup-code':
    case 'elsewhere':
      return { name: first }
    default:
      return HOME
  }
}

/** Builds the `href` of a route, e.g. `#/history/year`. */
export function routeHref(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/'
    case 'history':
      return `#/history/${route.view}${route.period ? `/${route.period}` : ''}`
    case 'edit':
      return `#/readings/${encodeURIComponent(route.id)}`
    case 'place': {
      const { latitude, longitude, name, region } = route.place
      const parts = [`${latitude},${longitude}`]
      if (name) parts.push(encodeURIComponent(name))
      if (name && region) parts.push(encodeURIComponent(region))
      return `#/elsewhere/${parts.join('/')}`
    }
    case 'add-place':
      return '#/elsewhere/add'
    case 'home-place':
      return route.back ? `#/settings/home/${encodeURIComponent(route.back)}` : '#/settings/home'
    default:
      return `#/${route.name}`
  }
}

/** Shortcuts for links used across screens. */
export const hrefs = {
  welcome: routeHref({ name: 'welcome' }),
  home: routeHref(HOME),
  newReading: routeHref({ name: 'new' }),
  historyMonth: routeHref({ name: 'history', view: 'month' }),
  historyYear: routeHref({ name: 'history', view: 'year' }),
  readings: routeHref({ name: 'readings' }),
  settings: routeHref({ name: 'settings' }),
  backup: routeHref({ name: 'backup' }),
  edit: (id: string) => routeHref({ name: 'edit', id }),
  elsewhere: routeHref({ name: 'elsewhere' }),
  addPlace: routeHref({ name: 'add-place' }),
  /** The home town's search, coming back to `back` (an address of the app) once chosen. */
  homePlace: (back?: string) => routeHref({ name: 'home-place', back }),
  place: (place: Place) => routeHref({ name: 'place', place }),
} as const

function safeDecode(part: string): string | undefined {
  try {
    return decodeURIComponent(part)
  } catch {
    return undefined
  }
}

/** `48.39,-4.49` [/ name [/ region]] → a place; `undefined` when malformed. */
function parsePlaceSegments(coordinates: string, rest: string[]): Place | undefined {
  if (rest.length > 2) return undefined
  const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(coordinates)
  if (!match) return undefined
  const latitude = Number(match[1])
  const longitude = Number(match[2])
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined
  const place: Place = { latitude, longitude }
  try {
    if (rest[0]) place.name = decodeURIComponent(rest[0])
    if (rest[1]) place.region = decodeURIComponent(rest[1])
  } catch {
    return undefined
  }
  return place
}

/** Screens that show the bottom tab bar, and which tab they highlight. */
export type Tab = 'home' | 'history' | 'readings' | 'elsewhere'

export function tabOf(route: Route): Tab | null {
  switch (route.name) {
    case 'home':
    case 'history':
    case 'readings':
    case 'elsewhere':
      return route.name
    case 'place':
    case 'add-place':
      return 'elsewhere'
    default:
      return null
  }
}

/** Two routes point to the same screen and view. */
export function sameRoute(a: Route, b: Route): boolean {
  return routeHref(a) === routeHref(b)
}
