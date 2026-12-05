<!-- Optional details of a reading: snow (with depth) and a free comment. -->
<script lang="ts">
  import Icon from '../ui/Icon.svelte'

  type Props = {
    snow: boolean
    /** Text of the optional snow depth field, in cm. */
    snowDepth: string
    comment: string
  }

  let { snow = $bindable(), snowDepth = $bindable(), comment = $bindable() }: Props = $props()
  let showComment = $state(comment !== '')
</script>

<div class="toggles">
  <button type="button" class="toggle" aria-pressed={snow} onclick={() => (snow = !snow)}>
    <Icon name="snow" size={1.1} strokeWidth={2} />
    Neige
  </button>
  <button
    type="button"
    class="toggle"
    aria-expanded={showComment}
    aria-controls="comment-field"
    onclick={() => (showComment = !showComment)}
  >
    <Icon name="comment" size={1.1} strokeWidth={2} />
    Commentaire
  </button>
</div>

{#if snow}
  <div class="field">
    <label for="snow-depth">Hauteur de neige (cm), si vous la connaissez</label>
    <input id="snow-depth" type="text" inputmode="decimal" bind:value={snowDepth} />
  </div>
{/if}

{#if showComment}
  <div class="field" id="comment-field">
    <label for="comment">Commentaire</label>
    <textarea id="comment" rows="3" bind:value={comment}></textarea>
  </div>
{/if}

<style>
  .toggles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .toggle {
    min-height: 3.2rem;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: 14px;
    border: 2px solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-secondary);
    cursor: pointer;
  }

  .toggle[aria-pressed='true'] {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: #ffffff;
    font-weight: 700;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label {
    font-size: var(--text-secondary);
    font-weight: 700;
  }

  input,
  textarea {
    width: 100%;
    min-height: 3.2rem;
    padding: 10px 14px;
    border: 2px solid var(--color-border-strong);
    border-radius: 14px;
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
  }
</style>
