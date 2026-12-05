<!--
  Maintainer tool (not linked from the app): builds the setup code from the
  Apps Script address and secret, to send to the phone. Everything stays in
  this page; nothing is stored or sent. See docs/BACKUP_SETUP.md.
-->
<script lang="ts">
  import { encodeSetupCode, isBackupUrl } from '../lib/backup'
  import { hrefs } from '../lib/router'
  import Card from '../lib/ui/Card.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'

  let url = $state('')
  let secret = $state('')
  let copied = $state(false)

  let urlOk = $derived(isBackupUrl(url.trim()))
  let secretOk = $derived(secret.trim().length >= 8)
  let code = $derived(
    urlOk && secretOk ? encodeSetupCode({ url: url.trim(), secret: secret.trim() }) : '',
  )

  async function copy() {
    await navigator.clipboard.writeText(code)
    copied = true
    setTimeout(() => (copied = false), 2000)
  }
</script>

<PageHeader title="Créer un code de configuration" backHref={hrefs.settings} />

<p class="muted">
  Outil pour la personne qui installe la sauvegarde. Le code est calculé sur cette page : rien n’est
  enregistré ni envoyé.
</p>

<label>
  Adresse de l’application Web Apps Script
  <input
    type="url"
    placeholder="https://script.google.com/macros/s/…/exec"
    bind:value={url}
    aria-invalid={url !== '' && !urlOk}
  />
</label>
{#if url !== '' && !urlOk}
  <p class="error">L’adresse doit commencer par https://script.google.com/ et finir par /exec.</p>
{/if}

<label>
  Secret (affiché par la fonction setup)
  <input type="text" autocomplete="off" spellcheck="false" bind:value={secret} />
</label>

{#if code}
  <Card padding="compact">
    <p class="label">Code à envoyer au téléphone</p>
    <p class="code" data-testid="setup-code">{code}</p>
    <button type="button" class="copy" onclick={copy}>{copied ? 'Copié ✓' : 'Copier'}</button>
  </Card>
{/if}

<style>
  p {
    margin: 0;
  }

  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 700;
  }

  input {
    min-height: 3.2rem;
    border: 2px solid var(--color-border-strong);
    border-radius: 16px;
    background: var(--color-surface);
    padding: 0 14px;
    font: inherit;
    font-weight: 400;
    font-size: var(--text-secondary);
    color: var(--color-text);
  }

  .error {
    color: var(--color-error-text);
    font-weight: 700;
  }

  .label {
    font-weight: 700;
  }

  .code {
    margin: 8px 0 12px;
    font-family: ui-monospace, monospace;
    font-size: var(--text-small);
    overflow-wrap: anywhere;
  }

  .copy {
    min-height: var(--touch-min);
    padding: 0 18px;
    border: 2px solid var(--color-primary);
    border-radius: 14px;
    background: var(--color-surface);
    color: var(--color-primary);
    font: inherit;
    font-weight: 700;
  }
</style>
