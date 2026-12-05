<script lang="ts">
  import { app } from '../lib/app-store.svelte'
  import { formatLongDate } from '../lib/format'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import IconButton from '../lib/ui/IconButton.svelte'

  const today = formatLongDate(new Date())
  let greeting = $derived(app.settings.firstName ? `Bonjour ${app.settings.firstName}` : 'Bonjour')
</script>

<div class="top">
  <!-- The backup status ("Sauvegardé en ligne") will sit here (step 6). -->
  <span></span>
  <IconButton label="Réglages" icon="gear" href={hrefs.settings} />
</div>

<div class="greeting">
  <h1 tabindex="-1">{greeting}</h1>
  <p class="date" data-testid="today">{today}</p>
</div>

<Card as="section" labelledby="last-reading-title">
  <h2 id="last-reading-title" class="card-label">Dernier relevé</h2>
  <p class="empty">Aucun relevé pour l’instant</p>
</Card>

<div class="actions">
  <BigButton href={hrefs.newReading} icon="drop">Nouveau relevé</BigButton>
  <!-- Records 0 mm in one tap once storage exists (step 4). -->
  <BigButton variant="secondary">Pas de pluie</BigButton>
</div>

<style>
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .greeting {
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
    margin: 0;
    font-size: var(--text-lead);
    color: var(--color-text-muted);
  }

  .card-label {
    margin: 0;
    font-size: var(--text-base);
    font-weight: 400;
    color: var(--color-text-muted);
  }

  .empty {
    margin: 0;
    font-size: var(--text-title-sm);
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
