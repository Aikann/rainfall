<script lang="ts">
  import {
    app,
    configureBackup,
    notify,
    restoreFromBackup,
    syncBackup,
  } from '../lib/app-store.svelte'
  import { decodeSetupCode } from '../lib/backup'
  import BackupStatus from '../lib/backup/BackupStatus.svelte'
  import SetupCodeField from '../lib/backup/SetupCodeField.svelte'
  import { describeBackupError } from '../lib/messages'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'

  let configured = $derived(!!app.settings.backup && !app.demo)
  let code = $state('')
  let codeError = $state<string>()
  let busy = $state<'code' | 'sync' | 'restore'>()
  let confirmRestore = $state(false)
  let restoreError = $state<string>()

  const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

  async function saveCode(event: SubmitEvent) {
    event.preventDefault()
    codeError = undefined
    const config = decodeSetupCode(code)
    if (!config) {
      codeError = 'Ce code n’est pas valide. Vérifiez qu’il a été copié en entier.'
      return
    }
    busy = 'code'
    const result = await configureBackup(config)
    busy = undefined
    if (!result.ok) {
      codeError = describeBackupError(result.error)
      return
    }
    code = ''
    notify(
      result.waiting
        ? 'Code enregistré : la sauvegarde commencera dès que le téléphone sera connecté'
        : result.restored > 0
          ? `Sauvegarde configurée, ${plural(result.restored, '1 relevé récupéré', 'relevés récupérés')}`
          : 'Sauvegarde configurée',
      undefined,
      true,
    )
  }

  async function syncNow() {
    busy = 'sync'
    await syncBackup()
    busy = undefined
  }

  async function restore() {
    restoreError = undefined
    busy = 'restore'
    const result = await restoreFromBackup()
    busy = undefined
    confirmRestore = false
    if (!result.ok) {
      restoreError = describeBackupError(result.error)
      return
    }
    notify(
      result.restored > 0
        ? plural(result.restored, '1 relevé récupéré', 'relevés récupérés')
        : 'Rien à récupérer : ce téléphone a déjà tous les relevés',
      undefined,
      result.restored > 0,
    )
  }
</script>

<PageHeader title="Sauvegarde en ligne" backHref={hrefs.settings} />

<Card padding="compact">
  <BackupStatus />
</Card>

{#if app.demo}
  <!-- Nothing to configure in demo mode. -->
{:else if configured}
  <BigButton variant="secondary" onclick={syncNow} disabled={!!busy}>
    {busy === 'sync' ? 'Sauvegarde en cours…' : 'Sauvegarder maintenant'}
  </BigButton>

  <section aria-labelledby="restore-title">
    <h2 id="restore-title">Récupérer les relevés</h2>
    <Card padding="compact">
      {#if app.backup.missingLocally > 0}
        <p class="strong">
          La sauvegarde contient {plural(
            app.backup.missingLocally,
            '1 relevé absent',
            'relevés absents',
          )} de ce téléphone.
        </p>
      {/if}
      <p class="muted">
        Les relevés de la sauvegarde sont ajoutés à ceux de ce téléphone. Si deux relevés se
        chevauchent, celui de la sauvegarde est gardé.
      </p>
      {#if restoreError}<p class="error" role="alert">{restoreError}</p>{/if}
    </Card>
    {#if confirmRestore}
      <BigButton onclick={restore} disabled={!!busy}>
        {busy === 'restore' ? 'Récupération…' : 'Confirmer la récupération'}
      </BigButton>
      <BigButton variant="secondary" onclick={() => (confirmRestore = false)}>Annuler</BigButton>
    {:else}
      <BigButton variant="secondary" onclick={() => (confirmRestore = true)} disabled={!!busy}>
        Récupérer depuis la sauvegarde
      </BigButton>
    {/if}
  </section>
{/if}

{#if !app.demo}
  <section aria-labelledby="code-title">
    <h2 id="code-title">{configured ? 'Changer de code' : 'Configurer'}</h2>
    <form class="code" onsubmit={saveCode}>
      <SetupCodeField bind:value={code} error={codeError} />
      <BigButton type="submit" variant={configured ? 'secondary' : 'primary'} disabled={!!busy}>
        {busy === 'code' ? 'Connexion…' : 'Enregistrer le code'}
      </BigButton>
    </form>
  </section>
{/if}

<style>
  section,
  .code {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  h2 {
    margin: 0.4rem 0 0;
    font-size: var(--text-secondary);
    font-weight: 700;
    color: var(--color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  p {
    margin: 0;
  }

  .strong {
    font-weight: 700;
    margin-bottom: 6px;
  }

  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .error {
    margin-top: 8px;
    color: var(--color-error-text);
    font-weight: 700;
  }
</style>
