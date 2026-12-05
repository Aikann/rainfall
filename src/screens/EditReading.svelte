<script lang="ts">
  import { app, deleteReading, editReading, notify, undoPlan } from '../lib/app-store.svelte'
  import type { ReadingDraft } from '../lib/domain'
  import { formatAmount } from '../lib/format'
  import { describeValidationErrors } from '../lib/messages'
  import IntervalFields from '../lib/reading-form/IntervalFields.svelte'
  import { inputValueOf, instantFromInput } from '../lib/reading-form/interval-input'
  import ReadingDetails from '../lib/reading-form/ReadingDetails.svelte'
  import { parseSnowDepth } from '../lib/reading-form/snow-depth'
  import { readingTags } from '../lib/reading-tags'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'
  import Stepper from '../lib/ui/Stepper.svelte'
  import Tag from '../lib/ui/Tag.svelte'

  let { id }: { id: string } = $props()

  // The reading as it was when the screen opened (the form edits a copy).
  const original = app.readings.find((r) => r.id === id && !r.deleted)

  let startValue = $state(inputValueOf(original?.start))
  let endValue = $state(inputValueOf(original?.end))
  let amount = $state(original?.amountMm ?? 0)
  let snow = $state(original?.snow ?? false)
  let snowDepth = $state(
    original?.snowDepthCm !== undefined ? formatAmount(original.snowDepthCm) : '',
  )
  let comment = $state(original?.comment ?? '')
  let errors = $state<string[]>([])
  let saving = $state(false)
  let confirmingDelete = $state(false)

  const isDeclaredDry = original?.kind === 'declared-dry'

  async function save(event: SubmitEvent) {
    event.preventDefault()
    if (!original || saving) return
    const start = instantFromInput(startValue, original.start)
    const end = instantFromInput(endValue, original.end)
    const depth = parseSnowDepth(snowDepth)
    const problems: string[] = []
    if (!start || !end) problems.push('Indiquez le début et la date du relevé.')
    if (snow && !depth.ok) problems.push('La hauteur de neige n’est pas un nombre.')
    errors = problems
    if (!start || !end || problems.length > 0) return

    const changes: Partial<ReadingDraft> = {
      start,
      end,
      amountMm: isDeclaredDry ? 0 : amount,
      snow,
      snowDepthCm: snow && depth.ok ? depth.cm : undefined,
      comment: comment.trim() || undefined,
    }
    saving = true
    try {
      const plan = await editReading(original.id, changes)
      if (!plan.ok) {
        errors = describeValidationErrors(plan.errors)
        return
      }
      location.hash = hrefs.readings
      notify('Relevé corrigé', () => undoPlan({ ok: true, writes: [original] }))
    } finally {
      saving = false
    }
  }

  async function remove() {
    if (!original || saving) return
    if (!confirmingDelete) {
      confirmingDelete = true
      return
    }
    saving = true
    try {
      const plan = await deleteReading(original.id)
      if (plan.ok) {
        location.hash = hrefs.readings
        notify('Relevé supprimé', () => undoPlan(plan))
      }
    } finally {
      saving = false
    }
  }
</script>

<PageHeader
  title="Corriger le relevé"
  backHref={hrefs.readings}
  backLabel="Annuler"
  layout="inline"
/>

{#if !original}
  <Card>
    <p class="strong">Ce relevé n’existe plus.</p>
  </Card>
  <BigButton href={hrefs.readings} variant="secondary">Retour aux relevés</BigButton>
{:else}
  <form class="form" onsubmit={save} novalidate>
    {#if readingTags(original).length > 0}
      <p class="tags">
        {#each readingTags(original) as tag (tag.label)}<Tag tone={tag.tone}>
            {tag.label}
          </Tag>{/each}
      </p>
    {/if}

    <Card padding="compact">
      <IntervalFields bind:start={startValue} bind:end={endValue} />
    </Card>

    {#if isDeclaredDry}
      <Card padding="compact">
        <p>Période déclarée sans pluie (0 mm).</p>
      </Card>
    {:else}
      <Card>
        <Stepper id="amount" label="Quantité relevée" bind:value={amount} />
      </Card>
      <ReadingDetails bind:snow bind:snowDepth bind:comment />
    {/if}

    {#if errors.length > 0}
      <div class="errors" role="alert">
        {#each errors as error (error)}<p>{error}</p>{/each}
      </div>
    {/if}

    <div class="actions">
      <BigButton type="submit" disabled={saving}>Enregistrer</BigButton>
      <button
        type="button"
        class="delete"
        class:confirm={confirmingDelete}
        onclick={remove}
        disabled={saving}
      >
        {confirmingDelete ? 'Confirmer la suppression' : 'Supprimer ce relevé'}
      </button>
    </div>
  </form>
{/if}

<style>
  p {
    margin: 0;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 16px;
    flex: 1;
  }

  .strong {
    font-weight: 700;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .errors {
    padding: 14px 16px;
    border-radius: 16px;
    border: 2px solid var(--color-error);
    background: var(--color-error-tint);
    color: var(--color-error-text);
    font-weight: 700;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: auto;
    padding-top: 8px;
  }

  .delete {
    min-height: 3.2rem;
    border-radius: 16px;
    border: 2px solid var(--color-error);
    background: var(--color-surface);
    color: var(--color-error);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .delete.confirm {
    background: var(--color-error);
    color: #ffffff;
  }
</style>
