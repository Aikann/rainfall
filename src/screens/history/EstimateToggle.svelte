<!-- Shows or hides the Open-Meteo estimates on the history charts (shown by default). -->
<script lang="ts">
  import { app, updateSettings } from '../../lib/app-store.svelte'
  import Switch from '../../lib/ui/Switch.svelte'

  let shown = $derived(app.settings.showEstimates !== false)
</script>

<div class="row">
  <Switch
    label="Open-Meteo sur le graphique"
    checked={shown}
    testid="estimate-toggle"
    onchange={(showEstimates) => void updateSettings({ showEstimates })}
  />
</div>

<style>
  .row {
    margin-top: 8px;
    border-top: 1px solid var(--color-track);
  }
</style>
