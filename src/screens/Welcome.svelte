<script lang="ts">
  import { app, configureBackup, notify, updateSettings } from '../lib/app-store.svelte'
  import { decodeSetupCode } from '../lib/backup'
  import SetupCodeField from '../lib/backup/SetupCodeField.svelte'
  import { describeBackupError } from '../lib/messages'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Icon from '../lib/ui/Icon.svelte'

  let firstName = $state(app.settings.firstName)
  let missingName = $state(false)
  let nameField: HTMLInputElement
  let code = $state('')
  let codeError = $state<string>()
  let busy = $state(false)

  async function start(event: SubmitEvent) {
    event.preventDefault()
    const name = firstName.trim()
    if (!name) {
      missingName = true
      nameField.focus()
      return
    }
    codeError = undefined
    const config = code.trim() ? decodeSetupCode(code) : null
    if (code.trim() && !config) {
      codeError = 'Ce code n’est pas valide. Vérifiez qu’il a été copié en entier.'
      return
    }
    await updateSettings({ firstName: name })
    if (config) {
      busy = true
      const result = await configureBackup(config)
      busy = false
      if (!result.ok) {
        codeError = describeBackupError(result.error)
        return
      }
      if (result.waiting) {
        notify('Code enregistré : la sauvegarde commencera dès que le téléphone sera connecté')
      } else if (result.restored > 0) {
        notify(
          result.restored === 1
            ? '1 relevé récupéré depuis la sauvegarde'
            : `${result.restored} relevés récupérés depuis la sauvegarde`,
          undefined,
          true,
        )
      }
    }
    location.hash = hrefs.home
  }
</script>

<form class="welcome" onsubmit={start}>
  <div class="logo"><Icon name="drop" size={2.2} strokeWidth={2} /></div>
  <h1 tabindex="-1">Bienvenue</h1>

  <div class="field">
    <label for="first-name">Votre prénom</label>
    <input
      id="first-name"
      type="text"
      autocomplete="given-name"
      autocapitalize="words"
      enterkeyhint="done"
      placeholder="Prénom"
      aria-invalid={missingName}
      aria-describedby={missingName ? 'first-name-error' : undefined}
      bind:value={firstName}
      bind:this={nameField}
    />
    {#if missingName}
      <p id="first-name-error" class="error" role="alert">Indiquez votre prénom pour commencer.</p>
    {/if}
  </div>

  <SetupCodeField bind:value={code} error={codeError} optional />

  <div class="actions">
    {#if busy}<p class="busy" role="status">Connexion à la sauvegarde…</p>{/if}
    <BigButton type="submit" disabled={busy}>Commencer</BigButton>
  </div>
</form>

<style>
  .welcome {
    display: flex;
    flex-direction: column;
    gap: 22px;
    flex: 1;
    padding-top: 28px;
  }

  .error {
    margin: 0;
    color: var(--color-error-text);
    font-weight: 700;
  }

  .logo {
    width: 4rem;
    height: 4rem;
    border-radius: 24px;
    background: var(--color-primary);
    color: var(--color-on-primary);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title-lg);
    line-height: 1.15;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  label {
    margin: 0;
    font-size: var(--text-lead);
    font-weight: 700;
  }

  input {
    min-height: 3.2rem;
    border: 2px solid var(--color-border-strong);
    border-radius: 16px;
    background: var(--color-surface);
    padding: 0 18px;
    font-size: var(--text-button);
    color: var(--color-text);
  }

  input::placeholder {
    color: var(--color-text-muted);
  }

  p {
    margin: 0;
  }

  .busy {
    text-align: center;
    font-weight: 700;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: auto;
  }
</style>
