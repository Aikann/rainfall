<script lang="ts">
  import { app, dismissNotice, notify } from '../app-store.svelte'

  let busy = $state(false)

  async function undo() {
    const action = app.notice?.undo
    if (!action || busy) return
    busy = true
    try {
      await action()
      dismissNotice()
    } catch {
      notify('Impossible d’annuler : un autre relevé occupe déjà cette période.')
    } finally {
      busy = false
    }
  }
</script>

<!-- Always in the DOM so screen readers announce changes (aria-live). -->
<!-- At the top, so it never covers the big buttons at the bottom of the screen. -->
<div class="region" role="status" aria-live="polite">
  {#if app.notice}
    <div class="toast">
      <span>{app.notice.text}</span>
      {#if app.notice.undo}
        <button type="button" onclick={undo} disabled={busy}>Annuler</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .region {
    position: fixed;
    left: 0;
    right: 0;
    top: calc(env(safe-area-inset-top) + 12px);
    display: flex;
    justify-content: center;
    padding: 0 var(--page-padding);
    pointer-events: none;
    z-index: 10;
  }

  .toast {
    pointer-events: auto;
    max-width: var(--page-max-width);
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 18px;
    border-radius: 16px;
    background: var(--color-text);
    color: #ffffff;
    font-size: var(--text-base);
    font-weight: 700;
    box-shadow: 0 4px 16px rgba(15, 27, 45, 0.25);
  }

  button {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 12px;
    border: 2px solid #ffffff;
    background: transparent;
    color: #ffffff;
    font: inherit;
    cursor: pointer;
  }
</style>
