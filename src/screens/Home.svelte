<script lang="ts">
  import { app, notify, recordReading } from '../lib/app-store.svelte'
  import { clock } from '../lib/clock.svelte'
  import {
    activeReadings,
    coveredDays,
    isEvening,
    isMultiDay,
    latestReading,
    monthKey,
    summarizeMonth,
    toLocalIso,
    toMs,
  } from '../lib/domain'
  import { formatAmount, formatDateTime, formatDayCount, formatLongDate } from '../lib/format'
  import { describeValidationErrors } from '../lib/messages'
  import { hrefs } from '../lib/router'
  import BackupStatus from '../lib/backup/BackupStatus.svelte'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import Icon from '../lib/ui/Icon.svelte'
  import IconButton from '../lib/ui/IconButton.svelte'
  import Mascot from '../lib/ui/Mascot.svelte'
  import AnecdoteBubble from '../lib/ui/AnecdoteBubble.svelte'
  import { DailyAnecdote } from '../lib/anecdotes/daily-anecdote.svelte'

  /** A second tap within this delay is ignored (it would record an empty interval). */
  const REPEAT_GUARD_MS = 2 * 60_000

  let now = $derived(clock.now)
  let today = $derived(formatLongDate(now))
  let monthName = $derived(new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(now))

  let hello = $derived(isEvening(now) ? 'Bonsoir' : 'Bonjour')
  let greeting = $derived(app.settings.firstName ? `${hello} ${app.settings.firstName}` : hello)
  let last = $derived(latestReading(app.readings))
  let month = $derived(
    summarizeMonth(
      app.readings,
      monthKey(now.getFullYear(), now.getMonth() + 1),
      app.settings.rainyDayThresholdMm,
    ),
  )
  let hasReadings = $derived(activeReadings(app.readings).length > 0)
  const anecdote = new DailyAnecdote()
  let saving = $state(false)

  async function noRain() {
    if (saving) return
    if (!last) {
      // The first reading needs a start date: the form asks for it.
      location.hash = hrefs.newReading
      return
    }
    if (Date.now() - toMs(last.end) < REPEAT_GUARD_MS) {
      notify('Ce relevé vient déjà d’être enregistré')
      return
    }
    saving = true
    try {
      const plan = await recordReading({
        draft: {
          start: last.end,
          end: toLocalIso(new Date()),
          amountMm: 0,
          kind: 'measured',
          snow: false,
        },
        gaugeEmptied: true,
      })
      if (plan.ok) notify('Pas de pluie : c’est noté', plan.undo)
      else notify(describeValidationErrors(plan.errors).join(' '))
    } finally {
      saving = false
    }
  }
</script>

<div class="top">
  {#if app.settings.backup && !app.demo}
    <a class="backup-link" href={hrefs.backup}><BackupStatus compact /></a>
  {:else}
    <span></span>
  {/if}
  <IconButton label="Réglages" icon="gear" href={hrefs.settings} />
</div>

<div class="hello">
  <div class="greeting">
    <Mascot kind={app.settings.mascot} onclick={() => anecdote.next()} />
    <div class="greeting-text">
      <h1 tabindex="-1">{greeting}</h1>
      <p class="date" data-testid="today">{today}</p>
    </div>
  </div>
  {#if anecdote.current}
    <AnecdoteBubble anecdote={anecdote.current} />
  {:else if anecdote.pending}
    <!-- The bubble's room while the sources answer: the buttons below do not jump. -->
    <div class="bubble-room" aria-hidden="true"></div>
  {/if}
</div>

<Card href={last ? hrefs.readings : undefined} as="section" labelledby="last-reading-title">
  <div class="card-head">
    <span class="badge"><Icon name="drop" size={1} strokeWidth={2.5} /></span>
    <h2 id="last-reading-title" class="card-label">Dernier relevé</h2>
  </div>
  {#if last}
    <p class="figure" data-testid="last-amount">
      {formatAmount(last.amountMm)}<span class="unit">mm</span>
    </p>
    <p class="detail">
      {formatDateTime(new Date(last.end))}{#if isMultiDay(last)}, sur {formatDayCount(
          coveredDays(last).length,
        )}{/if}
    </p>
  {:else}
    <p class="empty">Aucun relevé pour l’instant</p>
  {/if}
</Card>

{#if app.backup.missingLocally > 0}
  <Card as="section" labelledby="restore-title">
    <h2 id="restore-title" class="restore-title">Des relevés manquent sur ce téléphone</h2>
    <p class="detail">
      La sauvegarde en ligne en contient {app.backup.missingLocally === 1
        ? '1'
        : app.backup.missingLocally} de plus.
    </p>
    <div class="restore-action">
      <BigButton variant="secondary" href={hrefs.backup}>Récupérer les relevés</BigButton>
    </div>
  </Card>
{/if}

{#if hasReadings}
  <Card href={hrefs.historyMonth} as="section" labelledby="month-title">
    <h2 id="month-title" class="visually-hidden">Ce mois-ci</h2>
    <div class="month">
      <div>
        <p class="card-label">{monthName.charAt(0).toUpperCase() + monthName.slice(1)}</p>
        <p class="stat" data-testid="month-total">
          {month.totalMm === null ? '—' : `${formatAmount(month.totalMm)} mm`}
        </p>
      </div>
      <span class="divider" aria-hidden="true"></span>
      <div>
        <p class="card-label">Jours de pluie</p>
        <p class="stat" data-testid="month-rainy-days">{month.rainyDays}</p>
      </div>
    </div>
  </Card>
{/if}

<div class="actions">
  <BigButton href={hrefs.newReading} icon="drop">Nouveau relevé</BigButton>
  <BigButton variant="secondary" onclick={noRain} disabled={saving}>Pas de pluie</BigButton>
</div>

<style>
  .bubble-room {
    /* About a two-line bubble at the chosen text size. */
    min-height: calc(2 * 1.35em + 28px);
  }

  p {
    margin: 0;
  }

  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .backup-link {
    display: flex;
    align-items: center;
    min-height: var(--touch-min);
    color: inherit;
    text-decoration: none;
  }

  .restore-title {
    margin: 0;
    font-size: var(--text-lead);
  }

  .restore-action {
    margin-top: 12px;
  }

  .hello {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .greeting {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .greeting-text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title-lg);
    line-height: 1.15;
    overflow-wrap: anywhere;
  }

  .date {
    font-size: var(--text-lead);
    color: var(--color-text-muted);
  }

  .card-label {
    margin: 0;
    font-size: var(--text-base);
    font-weight: 400;
    color: var(--color-text-muted);
  }

  .card-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .badge {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.8rem;
    height: 1.8rem;
    border-radius: 12px;
    background: var(--color-primary-tint);
    color: var(--color-primary);
  }

  .figure {
    letter-spacing: -0.02em;
    font-size: var(--text-figure);
    font-weight: 700;
    line-height: 1.05;
    color: var(--color-primary);
  }

  .unit {
    font-size: 0.5em;
    margin-left: 0.15em;
  }

  .detail {
    color: var(--color-text-muted);
  }

  .empty {
    font-size: var(--text-title-sm);
    font-weight: 700;
  }

  .month {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: 16px;
  }

  .divider {
    width: 1px;
    margin: 4px 0;
    background: var(--color-border);
  }

  .stat {
    font-size: 1.8rem;
    font-weight: 700;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: auto;
    padding-top: 8px;
  }
</style>
