<script lang="ts">
  import { tick } from 'svelte'
  import { app, notify, recordReading } from '../lib/app-store.svelte'
  import { clock } from '../lib/clock.svelte'
  import {
    asksRainSinceYesterday,
    coveredDays,
    effectiveDraft,
    latestReading,
    type NewReadingInput,
    type ReadingDraft,
    toLocalIso,
  } from '../lib/domain'
  import { formatAmount, formatDayCount, formatMoment, formatMomentAfterDe } from '../lib/format'
  import { describeValidationErrors } from '../lib/messages'
  import IntervalFields from '../lib/reading-form/IntervalFields.svelte'
  import { inputValueOf, instantFromInput } from '../lib/reading-form/interval-input'
  import ReadingDetails from '../lib/reading-form/ReadingDetails.svelte'
  import { parseSnowDepth } from '../lib/reading-form/snow-depth'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import Icon from '../lib/ui/Icon.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte'
  import Stepper from '../lib/ui/Stepper.svelte'

  // Rule 2: the reading runs from the end of the latest reading until it is
  // saved. Derived, so an undo made meanwhile is taken into account.
  let previous = $derived(latestReading(app.readings))
  let amount = $state(0)
  let emptied = $state<'yes' | 'no'>('yes')
  /** The interval fields are shown: always for the very first reading. */
  let editingInterval = $state(false)
  let showFields = $derived(editingInterval || previous === undefined)
  /** The instants the fields were filled with, kept exact while unchanged (seconds). */
  let fieldStart = $state<string>()
  const openedAt = toLocalIso(new Date())
  let fieldEnd = $state<string>(openedAt)
  let startValue = $state('')
  let endValue = $state(inputValueOf(openedAt))
  let snow = $state(false)
  let snowDepth = $state('')
  let comment = $state('')
  let errors = $state<string[]>([])
  let step = $state<'form' | 'question'>('form')
  let saving = $state(false)
  /** The input waiting for the multi-day answer. */
  let pending = $state<Omit<NewReadingInput, 'rainOnlySinceYesterday'>>()

  const emptiedOptions = [
    { value: 'yes', label: 'Oui' },
    { value: 'no', label: 'Non' },
  ] as const

  let notEmptied = $derived(emptied === 'no' && previous !== undefined)

  function editInterval() {
    fieldStart = previous?.end
    fieldEnd = toLocalIso(new Date())
    startValue = inputValueOf(fieldStart)
    endValue = inputValueOf(fieldEnd)
    editingInterval = true
  }

  // With "Non" the reading starts where the previous one started (rule 3).
  let lockedStartValue = $derived(notEmptied && previous ? inputValueOf(previous.start) : undefined)

  function buildInput(): Omit<NewReadingInput, 'rainOnlySinceYesterday'> | null {
    const start = showFields ? instantFromInput(startValue, fieldStart) : (previous?.end ?? null)
    const end = showFields ? instantFromInput(endValue, fieldEnd) : toLocalIso(new Date())
    const depth = parseSnowDepth(snowDepth)
    const problems: string[] = []
    if (!start) problems.push('Indiquez le début de la période.')
    if (!end) problems.push('Indiquez la date du relevé.')
    if (snow && !depth.ok) problems.push('La hauteur de neige n’est pas un nombre.')
    errors = problems
    if (!start || !end || problems.length > 0) return null
    const draft: ReadingDraft = {
      start,
      end,
      amountMm: amount,
      kind: 'measured',
      snow,
      ...(snow && depth.ok && depth.cm !== undefined ? { snowDepthCm: depth.cm } : {}),
      ...(comment.trim() ? { comment: comment.trim() } : {}),
    }
    return { draft, gaugeEmptied: emptied === 'yes' || !previous }
  }

  async function save(input: NewReadingInput) {
    saving = true
    try {
      const plan = await recordReading(input)
      if (!plan.ok) {
        errors = describeValidationErrors(plan.errors)
        await showStep('form')
        return
      }
      location.hash = hrefs.home
      notify('Relevé enregistré', plan.undo)
    } finally {
      saving = false
    }
  }

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (saving) return
    const input = buildInput()
    if (!input) return
    if (asksRainSinceYesterday(app.readings, input, new Date())) {
      pending = input
      void showStep('question')
      return
    }
    void save(input)
  }

  /** Switches between the form and the question, moving focus to the new title. */
  async function showStep(next: 'form' | 'question') {
    step = next
    await tick()
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
  }

  function answer(rainOnlySinceYesterday: boolean) {
    if (pending && !saving) void save({ ...pending, rainOnlySinceYesterday })
  }

  // Facts shown by the multi-day question.
  let questionDraft = $derived(
    pending ? effectiveDraft(app.readings, pending, new Date()).draft : undefined,
  )
</script>

{#if step === 'question' && questionDraft}
  <section class="question" aria-labelledby="question-title">
    <div class="badge"><Icon name="calendar" size={1.9} strokeWidth={2} /></div>
    <h1 id="question-title" tabindex="-1">
      Ce relevé couvre {formatDayCount(coveredDays(questionDraft).length)}
    </h1>
    <p class="lead">
      <strong>{formatAmount(questionDraft.amountMm)} mm</strong> recueillis depuis
      {formatMoment(new Date(questionDraft.start), clock.now)}.
    </p>
    <Card>
      <p class="ask">La pluie est-elle tombée depuis hier à la même heure ?</p>
    </Card>
    <div class="answers">
      <button type="button" class="answer primary" onclick={() => answer(true)} disabled={saving}>
        Oui
        <span class="sub">les jours d’avant étaient secs</span>
      </button>
      <button type="button" class="answer" onclick={() => answer(false)} disabled={saving}>
        Non, ou je ne sais pas
      </button>
    </div>
    <button type="button" class="back" onclick={() => showStep('form')}>Revenir au relevé</button>
  </section>
{:else}
  <PageHeader title="Nouveau relevé" backHref={hrefs.home} backLabel="Annuler" layout="inline" />

  <form class="form" onsubmit={submit} novalidate>
    <Card padding="compact">
      {#if showFields}
        <IntervalFields
          bind:start={startValue}
          bind:end={endValue}
          askStart={previous === undefined}
          lockedStart={lockedStartValue}
        />
      {:else}
        <div class="interval">
          <div>
            <p class="muted">Pluie tombée</p>
            <p class="strong" data-testid="interval-start">
              depuis {formatMoment(
                new Date(notEmptied && previous ? previous.start : (previous?.end ?? clock.now)),
                clock.now,
              )}
            </p>
            <p class="strong">jusqu’à maintenant</p>
          </div>
          <button type="button" class="edit" onclick={editInterval}> Modifier </button>
        </div>
      {/if}
    </Card>

    <Card>
      <Stepper
        id="amount"
        label={emptied === 'no' ? 'Quantité totale dans le pluviomètre' : 'Quantité relevée'}
        bind:value={amount}
      />
    </Card>

    {#if previous}
      <Card padding="compact">
        <SegmentedControl
          name="emptied"
          label="Avez-vous vidé le pluviomètre depuis le dernier relevé ?"
          options={emptiedOptions}
          bind:value={emptied}
        />
        {#if emptied === 'no'}
          <p class="hint" data-testid="replace-hint">
            Ce relevé remplacera celui {formatMomentAfterDe(new Date(previous.end), clock.now)}
            ({formatAmount(previous.amountMm)} mm).
          </p>
        {/if}
      </Card>
    {/if}

    <ReadingDetails bind:snow bind:snowDepth bind:comment />

    {#if errors.length > 0}
      <div class="errors" role="alert">
        {#each errors as error (error)}<p>{error}</p>{/each}
      </div>
    {/if}

    <div class="actions">
      <BigButton type="submit" disabled={saving}>Enregistrer</BigButton>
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

  .interval {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .strong {
    font-weight: 700;
    font-size: var(--text-base);
  }

  .edit {
    min-height: 2.6rem;
    padding: 0 14px;
    border-radius: 14px;
    border: 2px solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-primary);
    font: inherit;
    font-size: var(--text-secondary);
    font-weight: 700;
    cursor: pointer;
  }

  .hint {
    margin-top: 10px;
    color: var(--color-text-muted);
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
    margin-top: auto;
    padding-top: 8px;
  }

  .question {
    display: flex;
    flex-direction: column;
    gap: 20px;
    flex: 1;
  }

  .badge {
    width: 3.6rem;
    height: 3.6rem;
    border-radius: 50%;
    background: var(--color-primary-tint);
    color: var(--color-primary);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title);
    line-height: 1.2;
  }

  .lead {
    font-size: var(--text-lead);
    color: var(--color-text-muted);
  }

  .lead strong {
    color: var(--color-text);
  }

  .ask {
    font-size: 1.3rem;
    font-weight: 700;
    line-height: 1.3;
  }

  .answers {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: auto;
  }

  .answer {
    min-height: 4rem;
    padding: 10px;
    border-radius: 20px;
    border: 2px solid var(--color-primary);
    background: var(--color-surface);
    color: var(--color-primary);
    font: inherit;
    font-size: 1.3rem;
    font-weight: 700;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }

  .answer.primary {
    background: var(--color-primary);
    color: #ffffff;
  }

  .sub {
    font-size: var(--text-secondary);
    font-weight: 400;
  }

  .back {
    align-self: center;
    min-height: 2.6rem;
    border: none;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
