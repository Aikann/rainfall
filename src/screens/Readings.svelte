<script lang="ts">
  import { app } from '../lib/app-store.svelte'
  import { clock } from '../lib/clock.svelte'
  import { activeReadings, toMs, type Reading } from '../lib/domain'
  import { formatAmount, formatMoment, formatMonthYear, formatWeekdayAndDay } from '../lib/format'
  import { readingTags } from '../lib/reading-tags'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import ListRow from '../lib/ui/ListRow.svelte'
  import Tag from '../lib/ui/Tag.svelte'

  /** Newest first, grouped by the month of the reading. */
  let groups = $derived.by(() => {
    const sorted = activeReadings(app.readings).sort((a, b) => toMs(b.end) - toMs(a.end))
    const byMonth: { title: string; readings: Reading[] }[] = []
    for (const reading of sorted) {
      const title = formatMonthYear(new Date(reading.end))
      const group = byMonth.at(-1)
      if (group?.title === title) group.readings.push(reading)
      else byMonth.push({ title, readings: [reading] })
    }
    return byMonth
  })
</script>

<h1 tabindex="-1">Relevés</h1>

{#if groups.length === 0}
  <Card>
    <p class="empty">Aucun relevé pour l’instant</p>
    <p class="hint">Chaque relevé enregistré apparaîtra ici. Touchez-le pour le corriger.</p>
  </Card>
  <div class="actions">
    <BigButton href={hrefs.newReading} icon="drop">Nouveau relevé</BigButton>
  </div>
{:else}
  {#each groups as group (group.title)}
    <section aria-label={group.title}>
      <h2>{group.title}</h2>
      <Card padding="none">
        {#each group.readings as reading (reading.id)}
          <ListRow
            label={formatWeekdayAndDay(new Date(reading.end))}
            detail={`depuis ${formatMoment(new Date(reading.start), clock.now)}`}
            value={`${formatAmount(reading.amountMm)} mm`}
            strongValue
            href={hrefs.edit(reading.id)}
          >
            {@const tags = readingTags(reading)}
            {#if tags.length > 0}
              <span class="tags">
                {#each tags as tag (tag.label)}<Tag tone={tag.tone}>{tag.label}</Tag>{/each}
              </span>
            {/if}
          </ListRow>
        {/each}
      </Card>
    </section>
  {/each}
{/if}

<style>
  h1 {
    margin: 0;
    font-size: var(--text-title);
    line-height: 1.15;
  }

  h2 {
    margin: 8px 0 8px;
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  p {
    margin: 0;
  }

  .empty {
    font-size: var(--text-title-sm);
    font-weight: 700;
  }

  .hint {
    color: var(--color-text-muted);
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 4px;
  }

  .actions {
    margin-top: auto;
    padding-top: 8px;
  }
</style>
