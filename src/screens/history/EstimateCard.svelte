<!--
  The Open-Meteo estimate of a month at home, and how the gauge compares on
  the days read; without a home town, a discreet link to choose it.
-->
<script lang="ts">
  import type { EstimateStatus } from '../../lib/history-estimate'
  import { ESTIMATE_LABEL } from '../../lib/history-estimate'
  import { formatAmount } from '../../lib/format'
  import { hrefs } from '../../lib/router'
  import Card from '../../lib/ui/Card.svelte'

  type Props = {
    /** `none`: no home town chosen yet. */
    status: EstimateStatus | 'none'
    totalMm?: number | null
    /** The month is in progress: the total is to date. */
    toDate?: boolean
    /** Gauge against estimate, on the days read. */
    comparison?: string | null
    /** Why the estimate is missing (`unavailable`). */
    unavailable?: string
    /** Shown when there is no figure (`totalMm` null). */
    empty?: string
  }

  let {
    status,
    totalMm = null,
    toDate = false,
    comparison = null,
    unavailable,
    empty = 'Pas d’estimation pour ce mois',
  }: Props = $props()

  // The history screen showing this card, to come back to it (month or year, and its period).
  let back = $state(location.hash)
</script>

<svelte:window onhashchange={() => (back = location.hash)} />

{#snippet globe()}
  <span class="icon" aria-hidden="true">
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"
      />
    </svg>
  </span>
{/snippet}

{#if status === 'none'}
  <Card href={hrefs.homePlace(back)} padding="compact">
    <span class="row" data-testid="estimate-invite">
      {@render globe()}
      <span class="invite">Comparer avec Open-Meteo : choisissez votre commune</span>
    </span>
  </Card>
{:else if status === 'unavailable'}
  <p class="quiet" data-testid="estimate-unavailable">{unavailable}</p>
{:else}
  <Card padding="compact">
    <div class="row" data-testid="estimate-card">
      {@render globe()}
      <div class="text">
        <p class="label">{ESTIMATE_LABEL} chez vous</p>
        {#if status === 'loading'}
          <p class="quiet">Chargement…</p>
        {:else if totalMm === null}
          <p class="quiet" data-testid="estimate-empty">{empty}</p>
        {:else}
          <p class="figure">
            {formatAmount(totalMm)} mm{#if toDate}<span class="to-date">&nbsp;à ce jour</span>{/if}
          </p>
          {#if comparison}<p class="comparison">{comparison}</p>{/if}
        {/if}
      </div>
    </div>
  </Card>
{/if}

<style>
  p {
    margin: 0;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .icon {
    flex: none;
    width: 2.2rem;
    height: 2.2rem;
    border-radius: 12px;
    background: var(--color-track);
    color: var(--color-text-muted);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .label,
  .comparison,
  .to-date,
  .quiet {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .to-date {
    font-weight: 400;
  }

  .figure {
    font-size: var(--text-title-sm);
    font-weight: 700;
  }

  .invite {
    flex: 1;
    font-size: var(--text-secondary);
    color: var(--color-primary);
    font-weight: 700;
  }
</style>
