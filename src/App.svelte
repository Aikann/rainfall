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
  import Backup from './screens/Backup.svelte'
  import SetupCode from './screens/SetupCode.svelte'
  import Welcome from './screens/Welcome.svelte'
  import Elsewhere from './screens/elsewhere/Elsewhere.svelte'
  import PlaceDetail from './screens/elsewhere/PlaceDetail.svelte'
  import PlaceHistory from './screens/elsewhere/PlaceHistory.svelte'
  import PlaceSearch from './screens/elsewhere/PlaceSearch.svelte'
  import { placeKey } from './lib/domain'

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
    if (
      app.ready &&
      !app.storageError &&
      !app.settings.firstName &&
      route.name !== 'welcome' &&
      route.name !== 'setup-code'
    ) {
      location.replace(hrefs.welcome)
    }
  })

  async function onhashchange() {
    const previous = route.name
    route = parseRoute(location.hash)
    await tick()
    // A short fade and rise when the screen changes (not between months).
    if (route.name !== previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      main.animate?.(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      )
    }
    // A new screen starts at the top, and screen readers announce its title.
    window.scrollTo(0, 0)
    main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
</script>

<svelte:window {onhashchange} ononline={() => (online = true)} onoffline={() => (online = false)} />

<div class="app">
  {#if app.demo}
    <div class="demo-banner">
      <p>Mode démonstration : données fictives</p>
      <a href={location.pathname}>Revenir à mes relevés</a>
    </div>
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
    {:else if route.name === 'backup'}
      <Backup />
    {:else if route.name === 'setup-code'}
      <SetupCode />
    {:else if route.name === 'elsewhere'}
      <Elsewhere />
    {:else if route.name === 'place'}
      {#key placeKey(route.place)}<PlaceDetail place={route.place} />{/key}
    {:else if route.name === 'place-history'}
      {#key placeKey(route.place)}
        <PlaceHistory place={route.place} view={route.view} period={route.period} />
      {/key}
    {:else if route.name === 'add-place'}
      <PlaceSearch mode="add" />
    {:else if route.name === 'home-place'}
      <PlaceSearch mode="home" back={route.back} />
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
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px 16px;
    padding: 6px var(--page-padding);
    background: var(--color-warning-tint);
    font-size: var(--text-secondary);
    font-weight: 700;
    text-align: center;
  }

  .demo-banner p {
    margin: 0;
  }

  .demo-banner a {
    display: inline-flex;
    align-items: center;
    min-height: var(--touch-min);
    padding: 0 12px;
    color: var(--color-primary);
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
