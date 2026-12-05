<script lang="ts">
  import { app, updateSettings } from '../lib/app-store.svelte'
  import { hrefs } from '../lib/router'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Icon from '../lib/ui/Icon.svelte'

  let firstName = $state(app.settings.firstName)

  async function start(event: SubmitEvent) {
    event.preventDefault()
    await updateSettings({ firstName: firstName.trim() })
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
      bind:value={firstName}
    />
  </div>

  <div class="field">
    <h2>Code de configuration</h2>
    <p class="muted">Collez le code reçu par message, pour sauvegarder vos relevés en ligne.</p>
    <p class="code-box">Le code apparaîtra ici</p>
  </div>

  <div class="actions">
    <!-- Reading the clipboard arrives with the online backup (step 6). -->
    <BigButton icon="clipboard">Coller le code</BigButton>
    <BigButton variant="secondary" type="submit">Continuer sans code</BigButton>
    <p class="muted center">
      Si des relevés existent déjà en ligne, ils seront récupérés automatiquement.
    </p>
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

  label,
  h2 {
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

  .muted {
    font-size: var(--text-secondary);
    line-height: 1.35;
    color: var(--color-text-muted);
  }

  .center {
    text-align: center;
  }

  .code-box {
    min-height: 3.2rem;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    border: 2px dashed var(--color-border-strong);
    border-radius: 16px;
    background: var(--color-surface);
    color: var(--color-text-muted);
    text-align: center;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: auto;
  }
</style>
