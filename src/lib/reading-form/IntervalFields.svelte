<!-- Start and end of a reading's interval, as two large date-time fields. -->
<script lang="ts">
  type Props = {
    start: string
    end: string
    /** The start field is required and empty: say why it is asked. */
    askStart?: boolean
  }

  let { start = $bindable(), end = $bindable(), askStart = false }: Props = $props()
</script>

<div class="field">
  <label for="interval-start">
    {askStart ? 'Depuis quand le pluviomètre recueille-t-il la pluie ?' : 'Début'}
  </label>
  <input id="interval-start" type="datetime-local" bind:value={start} required />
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
