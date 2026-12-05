<script lang="ts">
  import Card from '../../lib/ui/Card.svelte'

  let { label, value, detail }: { label: string; value: string; detail?: string } = $props()
</script>

<Card padding="compact">
  <p class="label">{label}</p>
  <p class="value">{value}</p>
  {#if detail}<p class="detail">{detail}</p>{/if}
</Card>

<style>
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .label {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .value {
    font-size: var(--text-title-sm);
    font-weight: 700;
    line-height: 1.2;
  }

  .detail {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }
</style>
