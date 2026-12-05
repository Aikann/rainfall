<script lang="ts">
  import { fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { app, dismissNotice, notify } from '../app-store.svelte'
  import Icon from './Icon.svelte'

  let busy = $state(false)
  // Svelte transitions bypass the CSS reduced-motion rule.
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240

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
    <div class="toast" transition:fly={{ y: -24, duration, easing: cubicOut }}>
      {#if app.notice.success}
        <span class="check"><Icon name="check" size={1.1} strokeWidth={3} /></span>
      {/if}
      <span class="text">{app.notice.text}</span>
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
    gap: 12px;
    padding: 12px 12px 12px 18px;
    border-radius: 20px;
    background: var(--color-text);
    color: #ffffff;
    font-size: var(--text-base);
    font-weight: 700;
    box-shadow: 0 10px 30px rgba(15, 27, 45, 0.28);
  }

  .check {
    flex: none;
    display: flex;
    color: #7fd49b;
  }

  .text {
    flex: 1;
    min-width: 0;
  }

  button {
    flex: none;
    min-height: 44px;
    padding: 0 16px;
    border-radius: 14px;
    border: none;
    background: rgba(255, 255, 255, 0.14);
    transition: background-color var(--duration-press) var(--ease-out);
    color: #ffffff;
    font: inherit;
    cursor: pointer;
  }

  button:active {
    background: rgba(255, 255, 255, 0.28);
  }
</style>
