<script lang="ts">
  import { tick } from 'svelte'
  import { app, initApp } from './lib/app-store.svelte'
  import { detectDisplayMode } from './lib/display-mode'
  import { hrefs, parseRoute, tabOf } from './lib/router'
  import TabBar from './lib/ui/TabBar.svelte'
  import Toast from './lib/ui/Toast.svelte'
  import EditReading from './screens/EditReading.svelte'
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

  void initApp()

  // The root font size follows the text-size setting (see app.css).
  $effect(() => {
    document.documentElement.dataset.textSize = app.settings.textSize
  })

  // First launch: nobody has said their first name yet.
  $effect(() => {
    if (app.ready && !app.storageError && !app.settings.firstName && route.name !== 'welcome') {
      location.replace(hrefs.welcome)
    }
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
  {#if app.demo}
    <p class="demo-banner">
      Mode démonstration : données fictives.
      <a href={location.pathname}>Quitter</a>
    </p>
  {/if}
  <main bind:this={main} class:with-tabs={tab !== null}>
    {#if !app.ready}
      <!-- Local data loads in a few milliseconds: nothing to show meanwhile. -->
    {:else if app.storageError}
      <h1 tabindex="-1">Stockage indisponible</h1>
      <p>
        L’application ne peut pas enregistrer de données sur cet appareil. Si vous êtes en
        navigation privée, ouvrez-la dans une fenêtre normale.
      </p>
    {:else if route.name === 'welcome'}
      <Welcome />
    {:else if route.name === 'new'}
      <NewReading />
    {:else if route.name === 'history'}
      <History view={route.view} period={route.period} />
    {:else if route.name === 'readings'}
      <Readings />
    {:else if route.name === 'edit'}
      {#key route.id}<EditReading id={route.id} />{/key}
    {:else if route.name === 'settings'}
      <Settings {displayMode} {online} />
    {:else}
      <Home />
    {/if}
  </main>

  {#if app.ready && tab !== null}
    <TabBar active={tab} />
  {/if}
  <Toast />
</div>

<style>
  .demo-banner {
    margin: 0;
    padding: 8px var(--page-padding);
    background: var(--color-warning-tint);
    color: var(--color-text);
    font-size: var(--text-secondary);
    font-weight: 700;
    text-align: center;
  }

  .demo-banner a {
    color: var(--color-primary);
    margin-left: 0.4em;
  }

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
