<script lang="ts">
  import { tick } from 'svelte'
  import { appState } from './lib/app-state.svelte'
  import { detectDisplayMode } from './lib/display-mode'
  import { parseRoute, tabOf } from './lib/router'
  import TabBar from './lib/ui/TabBar.svelte'
  import History from './screens/History.svelte'
  import Home from './screens/Home.svelte'
  import NewReading from './screens/NewReading.svelte'
  import Readings from './screens/Readings.svelte'
  import Settings from './screens/Settings.svelte'
  import Welcome from './screens/Welcome.svelte'

  const displayMode = detectDisplayMode(navigator as { standalone?: boolean }, (q) =>
    window.matchMedia(q),
  )
  let online = $state(navigator.onLine)
  let route = $state(parseRoute(location.hash))
  let tab = $derived(tabOf(route))
  let main: HTMLElement

  // The root font size follows the text-size setting (see app.css).
  $effect(() => {
    document.documentElement.dataset.textSize = appState.textSize
  })

  async function onhashchange() {
    route = parseRoute(location.hash)
    await tick()
    // A new screen starts at the top, and screen readers announce its title.
    window.scrollTo(0, 0)
    main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
</script>

<svelte:window {onhashchange} ononline={() => (online = true)} onoffline={() => (online = false)} />

<div class="app">
  <main bind:this={main} class:with-tabs={tab !== null}>
    {#if route.name === 'welcome'}
      <Welcome />
    {:else if route.name === 'new'}
      <NewReading />
    {:else if route.name === 'history'}
      <History view={route.view} />
    {:else if route.name === 'readings'}
      <Readings />
    {:else if route.name === 'settings'}
      <Settings {displayMode} {online} />
    {:else}
      <Home />
    {/if}
  </main>

  {#if tab !== null}
    <TabBar active={tab} />
  {/if}
</div>

<style>
  .app {
    min-height: calc(100dvh - env(safe-area-inset-top));
    display: flex;
    flex-direction: column;
  }

  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: 100%;
    max-width: var(--page-max-width);
    margin: 0 auto;
    padding: var(--page-padding) var(--page-padding)
      calc(var(--page-padding) + env(safe-area-inset-bottom));
  }

  main.with-tabs {
    /* The tab bar handles the bottom safe area. */
    padding-bottom: var(--page-padding);
  }
</style>
