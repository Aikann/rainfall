<!--
  Field for the setup code, with a big "Coller" button: the code arrives by
  text message, and typing it would be hopeless.
-->
<script lang="ts">
  type Props = {
    value: string
    error?: string
    id?: string
    /** Shows "(facultatif)" after the label. */
    optional?: boolean
  }

  let { value = $bindable(), error, id = 'setup-code', optional = false }: Props = $props()

  let canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText

  async function paste() {
    try {
      value = (await navigator.clipboard.readText()).trim()
    } catch {
      // Refused by the user or the browser: the field still accepts a long press → Coller.
    }
  }
</script>

<div class="field">
  <label for={id}>
    Code de configuration{#if optional}<span class="optional"> (facultatif)</span>{/if}
  </label>
  <div class="row">
    <input
      {id}
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder="RAIN1-…"
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-error` : `${id}-hint`}
      bind:value
    />
    {#if canPaste}
      <button type="button" class="paste" onclick={paste}>Coller</button>
    {/if}
  </div>
  {#if error}
    <p id="{id}-error" class="error" role="alert">{error}</p>
  {:else}
    <p id="{id}-hint" class="hint">
      Le code reçu par message, pour sauvegarder les relevés en ligne.
    </p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  label {
    font-size: var(--text-lead);
    font-weight: 700;
  }

  .optional {
    font-weight: 400;
    color: var(--color-text-muted);
  }

  .row {
    display: flex;
    gap: 10px;
  }

  input {
    flex: 1;
    min-width: 0;
    min-height: 3.2rem;
    border: 2px solid var(--color-border-strong);
    border-radius: 16px;
    background: var(--color-surface);
    padding: 0 14px;
    font-size: var(--text-base);
    color: var(--color-text);
  }

  .paste {
    flex: none;
    min-height: 3.2rem;
    min-width: var(--touch-min);
    padding: 0 18px;
    border: 2px solid var(--color-primary);
    border-radius: 16px;
    background: var(--color-surface);
    color: var(--color-primary);
    font: inherit;
    font-size: var(--text-lead);
    font-weight: 700;
  }

  p {
    margin: 0;
    font-size: var(--text-secondary);
  }

  .hint {
    color: var(--color-text-muted);
  }

  .error {
    color: var(--color-error-text);
    font-weight: 700;
  }
</style>
