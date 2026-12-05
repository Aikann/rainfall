<!-- Start and end of a reading's interval, as two large date-time fields. -->
<script lang="ts">
  type Props = {
    start: string
    end: string
    /** The start field is required and empty: say why it is asked. */
    askStart?: boolean
    /** Shown instead of `start`, read-only (gauge not emptied: the start is imposed). */
    lockedStart?: string
  }

  let { start = $bindable(), end = $bindable(), askStart = false, lockedStart }: Props = $props()
</script>

<div class="field">
  <label for="interval-start">
    {askStart ? 'Depuis quand le pluviomètre recueille-t-il la pluie ?' : 'Début'}
  </label>
  {#if lockedStart !== undefined}
    <input id="interval-start" type="datetime-local" value={lockedStart} readonly />
    <p class="note">Le pluviomètre n’a pas été vidé : la période reprend au relevé précédent.</p>
  {:else}
    <input id="interval-start" type="datetime-local" bind:value={start} required />
  {/if}
</div>
<div class="field">
  <label for="interval-end">Relevé le</label>
  <input id="interval-end" type="datetime-local" bind:value={end} required />
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label {
    font-size: var(--text-secondary);
    font-weight: 700;
  }

  .note {
    margin: 0;
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  input[readonly] {
    background: var(--color-bg);
  }

  input {
    width: 100%;
    min-height: 3.2rem;
    padding: 8px 12px;
    border: 2px solid var(--color-border-strong);
    border-radius: 14px;
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
  }
</style>
