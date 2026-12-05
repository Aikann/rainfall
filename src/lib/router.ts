/**
 * Tiny hash-based router. Hash URLs (`#/history`) work on GitHub Pages
 * without any server rewrite and survive the service worker cache.
 */

export type HistoryView = 'month' | 'year'

export type Route =
  | { name: 'welcome' }
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'history'; view: HistoryView }
  | { name: 'readings' }
  | { name: 'edit'; id: string }
  | { name: 'settings' }

export type RouteName = Route['name']

const HOME: Route = { name: 'home' }

/** Parses `location.hash` (with or without the leading `#`). Unknown → home. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '')
  const [first = '', second, ...rest] = path.split('/').filter((part) => part !== '')

  if (first === '') return HOME
  if (first === 'history') {
    if (rest.length > 0) return HOME
    if (second === undefined || second === 'month') return { name: 'history', view: 'month' }
    if (second === 'year') return { name: 'history', view: 'year' }
    return HOME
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
      return `#/history/${route.view}`
    case 'edit':
      return `#/readings/${encodeURIComponent(route.id)}`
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
  edit: (id: string) => routeHref({ name: 'edit', id }),
} as const

/** Screens that show the bottom tab bar, and which tab they highlight. */
export type Tab = 'home' | 'history' | 'readings'

export function tabOf(route: Route): Tab | null {
  switch (route.name) {
    case 'home':
    case 'history':
    case 'readings':
      return route.name
    default:
      return null
  }
}

/** Two routes point to the same screen and view. */
export function sameRoute(a: Route, b: Route): boolean {
  return routeHref(a) === routeHref(b)
}
