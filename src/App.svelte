<script lang="ts">
  import { detectDisplayMode } from './lib/display-mode'

  const displayMode = detectDisplayMode(navigator as { standalone?: boolean }, (q) =>
    window.matchMedia(q),
  )
  let online = $state(navigator.onLine)
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

<main>
  <h1>Pluviomètre</h1>
  <p>L'application est en cours de construction.</p>

  <ul class="status" aria-label="État de l'application">
    <li data-testid="display-mode">
      {displayMode === 'standalone'
        ? 'Installée sur l’écran d’accueil'
        : 'Ouverte dans le navigateur'}
    </li>
    <li data-testid="network">{online ? 'Connectée' : 'Hors connexion'}</li>
    <li>Version {__APP_VERSION__}</li>
  </ul>
</main>

<style>
  main {
    max-width: 480px;
    margin: 0 auto;
    padding: 32px 20px;
  }

  h1 {
    font-size: 36px;
    margin: 0 0 12px;
    color: var(--color-primary);
  }

  .status {
    list-style: none;
    padding: 20px;
    margin: 24px 0 0;
    background: var(--color-surface);
    border-radius: var(--radius-card);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
