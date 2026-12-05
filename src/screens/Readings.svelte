<script lang="ts">
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
</script>

<h1 tabindex="-1">Relevés</h1>

<Card>
  <p class="empty">Aucun relevé pour l’instant</p>
  <p class="hint">Chaque relevé enregistré apparaîtra ici. Touchez-le pour le corriger.</p>
</Card>

<div class="actions">
  <BigButton href={hrefs.newReading} icon="drop">Nouveau relevé</BigButton>
</div>

<style>
  h1 {
    margin: 0;
    font-size: var(--text-title);
    line-height: 1.15;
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

  .actions {
    margin-top: auto;
    padding-top: 8px;
  }
</style>
