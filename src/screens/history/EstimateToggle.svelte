<!-- Shows or hides the Open-Meteo estimates on the history charts (shown by default). -->
<script lang="ts">
  import { app, updateSettings } from '../../lib/app-store.svelte'

  let shown = $derived(app.settings.showEstimates !== false)
</script>

<button
  type="button"
  class="toggle pressable"
  role="switch"
  aria-checked={shown}
  data-testid="estimate-toggle"
  onclick={() => void updateSettings({ showEstimates: !shown })}
>
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
  <span class="label">Open-Meteo sur le graphique</span>
  <!-- Also said in words: colour and position alone are hard to read up close. -->
  <span class="state" aria-hidden="true">{shown ? 'Oui' : 'Non'}</span>
</button>

<style>
  .toggle {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: var(--touch-min);
    margin-top: 8px;
    padding: 6px 4px;
    border: none;
    border-top: 1px solid var(--color-track);
    background: none;
    color: var(--color-text);
    font-size: var(--text-secondary);
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
  }

  .label {
    flex: 1;
  }

  .state {
    flex: none;
    font-weight: 700;
  }

  .track {
    flex: none;
    position: relative;
    width: 52px;
    height: 32px;
    border-radius: 999px;
    background: var(--color-border-strong);
    transition: background-color var(--duration-press) var(--ease-out);
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(15, 27, 45, 0.3);
    transition: transform var(--duration-enter) var(--ease-out);
  }

  [aria-checked='true'] .track {
    background: var(--color-primary);
  }

  [aria-checked='true'] .thumb {
    transform: translateX(20px);
  }
</style>
