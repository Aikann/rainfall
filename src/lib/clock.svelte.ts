/* eslint-disable svelte/prefer-svelte-reactivity -- `clock.now` is replaced, never mutated */
/**
 * A reactive "now" for screens showing today's date or the current month.
 * An installed PWA can stay open in the background for days: the clock
 * refreshes every minute and whenever the app comes back to the foreground.
 */
export const clock = $state({ now: new Date() })

function tick(): void {
  clock.now = new Date()
}

if (typeof window !== 'undefined') {
  setInterval(tick, 60_000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick()
  })
}
