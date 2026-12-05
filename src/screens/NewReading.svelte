<script lang="ts">
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte'
  import Stepper from '../lib/ui/Stepper.svelte'

  // In memory only until readings are stored (step 4).
  let amount = $state(0)
  let emptied = $state<'yes' | 'no'>('yes')

  const emptiedOptions = [
    { value: 'yes', label: 'Oui' },
    { value: 'no', label: 'Non' },
  ] as const
</script>

<PageHeader title="Nouveau relevé" backHref={hrefs.home} backLabel="Annuler" layout="inline" />

<Card padding="compact">
  <p class="muted">Pluie tombée</p>
  <p class="interval">depuis le dernier relevé jusqu’à maintenant</p>
</Card>

<Card>
  <Stepper id="amount" label="Quantité relevée" bind:value={amount} />
</Card>

<Card padding="compact">
  <SegmentedControl
    name="emptied"
    label="Avez-vous vidé le pluviomètre depuis le dernier relevé ?"
    options={emptiedOptions}
    bind:value={emptied}
  />
</Card>

<div class="actions">
  <!-- Saving arrives with storage (step 4). -->
  <BigButton>Enregistrer</BigButton>
</div>

<style>
  p {
    margin: 0;
  }

  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .interval {
    font-size: var(--text-base);
    font-weight: 700;
  }

  .actions {
    margin-top: auto;
    padding-top: 8px;
  }
</style>
