/** How the app is being displayed, as far as the browser tells us. */
export type DisplayMode = 'standalone' | 'browser'

/** The one navigator property we read: iOS Safari's non-standard flag. */
type StandaloneFlag = { standalone?: boolean }

/**
 * Detects whether the app runs installed (home screen) or in a browser tab.
 * iOS Safari exposes `navigator.standalone`; other browsers the media query.
 */
export function detectDisplayMode(
  nav: StandaloneFlag,
  matchMedia: (query: string) => { matches: boolean },
): DisplayMode {
  if (nav.standalone === true) return 'standalone'
  return matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser'
}
