<script lang="ts">
  import { app, notify, recordReading, undoPlan } from '../lib/app-store.svelte'
  import {
    asksRainSinceYesterday,
    defaultInterval,
    durationMs,
    effectiveDraft,
    latestReading,
    type NewReadingInput,
    type ReadingDraft,
  } from '../lib/domain'
  import { formatAmount, formatDayCount, formatMoment } from '../lib/format'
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

  // The proposed interval (rule 2) is fixed when the screen opens.
  const opened = new Date()
  const previous = latestReading(app.readings)
  const proposed = defaultInterval(app.readings, opened)

  let amount = $state(0)
  let emptied = $state<'yes' | 'no'>('yes')
  let editingInterval = $state(proposed.start === undefined)
  let startValue = $state(inputValueOf(proposed.start))
  let endValue = $state(inputValueOf(proposed.end))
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

  // What the interval card says, following the "emptied?" answer (rule 3).
  let shownStart = $derived(
    emptied === 'no' && previous ? previous.start : instantFromInput(startValue, proposed.start),
  )

  function buildInput(): Omit<NewReadingInput, 'rainOnlySinceYesterday'> | null {
    const start = instantFromInput(startValue, proposed.start)
    const end = instantFromInput(endValue, proposed.end)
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
        step = 'form'
        return
      }
      location.hash = hrefs.home
      notify('Relevé enregistré', () => undoPlan(plan))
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
      step = 'question'
      window.scrollTo(0, 0)
      return
    }
    void save(input)
  }

  function answer(rainOnlySinceYesterday: boolean) {
    if (pending && !saving) void save({ ...pending, rainOnlySinceYesterday })
  }

  /** "de mardi à 8 h", "du 3 décembre à 8 h": the previous reading, for the hint. */
  let previousMoment = $derived.by(() => {
    if (!previous) return ''
    const moment = formatMoment(new Date(previous.end), opened)
    return moment.startsWith('le ') ? `du ${moment.slice(3)}` : `de ${moment}`
  })

  // Facts shown by the multi-day question.
  let questionDraft = $derived(
    pending ? effectiveDraft(app.readings, pending, new Date()).draft : undefined,
  )
</script>

{#if step === 'question' && questionDraft}
  <section class="question" aria-labelledby="question-title">
    <div class="badge"><Icon name="calendar" size={1.9} strokeWidth={2} /></div>
    <h1 id="question-title" tabindex="-1">
      Ce relevé couvre {formatDayCount(Math.round(durationMs(questionDraft) / 86_400_000))}
    </h1>
    <p class="lead">
      <strong>{formatAmount(questionDraft.amountMm)} mm</strong> recueillis depuis
      {formatMoment(new Date(questionDraft.start), new Date())}.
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
    <button type="button" class="back" onclick={() => (step = 'form')}>Revenir au relevé</button>
  </section>
{:else}
  <PageHeader title="Nouveau relevé" backHref={hrefs.home} backLabel="Annuler" layout="inline" />

  <form class="form" onsubmit={submit} novalidate>
    <Card padding="compact">
      {#if editingInterval}
        <IntervalFields
          bind:start={startValue}
          bind:end={endValue}
          askStart={proposed.start === undefined}
        />
      {:else}
        <div class="interval">
          <div>
            <p class="muted">Pluie tombée</p>
            <p class="strong" data-testid="interval-start">
              depuis {shownStart ? formatMoment(new Date(shownStart), opened) : '…'}
            </p>
            <p class="strong">jusqu’à maintenant</p>
          </div>
          <button type="button" class="edit" onclick={() => (editingInterval = true)}>
            Modifier
          </button>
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
            Ce relevé remplacera celui {previousMoment}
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
