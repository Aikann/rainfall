<script lang="ts">
  import Icon from './Icon.svelte'

  type Props = {
    title: string
    /** Where the back / cancel link goes. No link when omitted. */
    backHref?: string
    /** "Retour" (with a chevron) or e.g. "Annuler" for a form. */
    backLabel?: string
    /**
     * `stacked`: link on its own line, large title below (settings).
     * `inline`: link left, smaller centred title (forms such as a new reading).
     */
    layout?: 'stacked' | 'inline'
  }

  let { title, backHref, backLabel = 'Retour', layout = 'stacked' }: Props = $props()
  let chevron = $derived(backLabel === 'Retour')
</script>

<header class="page-header {layout}">
  {#if backHref}
    <a class="back" href={backHref}>
      {#if chevron}<Icon name="chevronLeft" size={1.1} strokeWidth={2.8} />{/if}
      {backLabel}
    </a>
  {/if}
  <h1 tabindex="-1">{title}</h1>
  {#if layout === 'inline' && backHref}
    <!-- Balances the link so the title stays centred. -->
    <span class="spacer" aria-hidden="true"></span>
  {/if}
</header>

<style>
  .page-header {
    display: flex;
  }

  .stacked {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.3rem;
  }

  .inline {
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    min-height: var(--touch-min);
    padding: 0.3rem 0.2rem 0.3rem 0;
    font-size: var(--text-base);
    font-weight: 700;
    text-decoration: none;
  }

  .inline .back,
  .spacer {
    flex: 1 1 0;
    min-width: 0;
  }

  h1 {
    margin: 0;
    line-height: 1.15;
  }

  .stacked h1 {
    font-size: var(--text-title);
  }

  .inline h1 {
    flex: none;
    font-size: var(--text-title-sm);
    text-align: center;
  }
</style>
