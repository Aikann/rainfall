<script lang="ts">
  import { app, notify, updateSettings } from '../lib/app-store.svelte'
  import type { DisplayMode } from '../lib/display-mode'
  import { hrefs } from '../lib/router'
  import { TEXT_SIZE_OPTIONS } from '../lib/text-size'
  import BigButton from '../lib/ui/BigButton.svelte'
  import Card from '../lib/ui/Card.svelte'
  import MascotDrawing from '../lib/ui/MascotDrawing.svelte'
  import ListRow from '../lib/ui/ListRow.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte'
  import Switch from '../lib/ui/Switch.svelte'
  import BackupStatus from '../lib/backup/BackupStatus.svelte'
  import Icon from '../lib/ui/Icon.svelte'
  import { placeName } from '../lib/elsewhere'

  type Props = {
    displayMode: DisplayMode
    online: boolean
  }

  let { displayMode, online }: Props = $props()

  // The first name of « Bonjour … », editable here as on the welcome screen.
  let firstName = $state(app.settings.firstName)
  let missingName = $state(false)
  let nameChanged = $derived(firstName.trim() !== app.settings.firstName)

  async function saveName(event: SubmitEvent) {
    event.preventDefault()
    const name = firstName.trim()
    missingName = name === ''
    if (missingName || !nameChanged) return
    await updateSettings({ firstName: name })
    firstName = name
    ;(document.activeElement as HTMLElement | null)?.blur()
    notify('Prénom enregistré', undefined, true)
  }

  const MASCOT_OPTIONS = [
    { value: 'drop', label: 'Perle' },
    { value: 'frog', label: 'Rainette' },
  ] as const

  const THRESHOLD_OPTIONS = [
    { value: '0.2', label: '0,2 mm' },
    { value: '0.5', label: '0,5 mm' },
    { value: '1', label: '1 mm' },
    { value: '2', label: '2 mm' },
  ] as const
</script>

<PageHeader title="Réglages" backHref={hrefs.home} />

<section aria-labelledby="name-title">
  <h2 id="name-title">Vous</h2>
  <Card padding="compact">
    <form class="name-form" onsubmit={saveName}>
      <label for="settings-first-name">Prénom</label>
      <input
        id="settings-first-name"
        type="text"
        autocomplete="given-name"
        autocapitalize="words"
        enterkeyhint="done"
        aria-invalid={missingName}
        aria-describedby={missingName ? 'settings-name-error' : 'settings-name-hint'}
        bind:value={firstName}
        oninput={() => (missingName = false)}
      />
      {#if missingName}
        <p id="settings-name-error" class="error" role="alert">Indiquez un prénom.</p>
      {:else}
        <p id="settings-name-hint" class="muted">
          Affiché sur l’accueil : « Bonjour {firstName.trim() || '…'} ».
        </p>
      {/if}
      {#if nameChanged}
        <BigButton type="submit" variant="secondary">Enregistrer le prénom</BigButton>
      {/if}
    </form>
  </Card>
</section>

<section aria-labelledby="display-title">
  <h2 id="display-title">Affichage</h2>
  <Card padding="compact">
    <SegmentedControl
      name="text-size"
      label="Taille du texte"
      options={TEXT_SIZE_OPTIONS}
      value={app.settings.textSize}
      onchange={(textSize) => updateSettings({ textSize })}
    />
    <div class="mascot-choice">
      <!-- On a track: the selected option stays white, where both drawings show well. -->
      <SegmentedControl
        name="mascot"
        label="Mascotte"
        variant="track"
        options={MASCOT_OPTIONS}
        value={app.settings.mascot ?? 'drop'}
        onchange={(mascot) => void updateSettings({ mascot })}
      >
        {#snippet picture(kind)}
          <span class="mascot-picture"><MascotDrawing {kind} /></span>
        {/snippet}
      </SegmentedControl>
    </div>
    <div class="switch-row">
      <Switch
        label="Anecdotes de la mascotte"
        checked={app.settings.showAnecdotes !== false}
        testid="anecdotes-toggle"
        onchange={(showAnecdotes) => void updateSettings({ showAnecdotes })}
      />
    </div>
  </Card>
</section>

<section aria-labelledby="backup-title">
  <h2 id="backup-title">Sauvegarde en ligne</h2>
  <Card padding="none">
    <a class="backup-row" href={hrefs.backup}>
      <BackupStatus />
      <Icon name="chevronRight" size={1.2} strokeWidth={2} />
    </a>
  </Card>
</section>

<section aria-labelledby="weather-title">
  <h2 id="weather-title">Météo</h2>
  <Card padding="none">
    <ListRow
      label="Commune de la maison"
      detail={app.settings.location
        ? [placeName(app.settings.location), app.settings.location.region]
            .filter(Boolean)
            .join(', ')
        : 'Pas encore choisie'}
      href={hrefs.homePlace()}
    />
  </Card>
  <p class="muted">Elle sert à comparer vos relevés avec les estimations d’Open-Meteo.</p>
</section>

<section aria-labelledby="advanced-title">
  <h2 id="advanced-title">Avancé</h2>
  <Card padding="compact">
    <SegmentedControl
      name="rainy-threshold"
      label="Un jour compte comme « jour de pluie » à partir de"
      options={THRESHOLD_OPTIONS}
      value={String(app.settings.rainyDayThresholdMm)}
      onchange={(mm) => updateSettings({ rainyDayThresholdMm: Number(mm) })}
    />
    <p class="muted threshold-note">1 mm est la convention de Météo-France.</p>
  </Card>
</section>

<section aria-labelledby="app-title">
  <h2 id="app-title">Application</h2>
  <Card padding="none">
    <ListRow
      label="Affichage"
      value={displayMode === 'standalone' ? 'Écran d’accueil' : 'Navigateur'}
    />
    <ListRow label="Réseau" value={online ? 'Connectée' : 'Hors connexion'} />
  </Card>
</section>

<p class="footer">Pluviomètre · version {__APP_VERSION__}</p>

<style>
  .name-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .name-form label {
    font-weight: 700;
  }

  .name-form input {
    min-height: 3.2rem;
    border: 2px solid var(--color-border-strong);
    border-radius: 16px;
    background: var(--color-surface);
    padding: 0 18px;
    font-size: var(--text-button);
    color: var(--color-text);
  }

  .name-form input[aria-invalid='true'] {
    border-color: var(--color-error-text);
  }

  .error {
    margin: 0;
    color: var(--color-error-text);
    font-weight: 700;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  h2 {
    margin: 0.2rem 0 0;
    font-size: var(--text-secondary);
    font-weight: 700;
    color: var(--color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  p {
    margin: 0;
  }

  .backup-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: var(--touch-min);
    padding: 16px 18px;
    color: inherit;
    text-decoration: none;
  }

  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .mascot-choice {
    margin-top: 16px;
  }

  .mascot-picture {
    width: 2.8rem;
    margin-top: 0.3rem;
  }

  .switch-row {
    margin-top: 12px;
    padding-top: 4px;
    border-top: 1px solid var(--color-track);
  }

  .threshold-note {
    margin-top: 8px;
  }

  .footer {
    margin-top: auto;
    padding-top: 1rem;
    text-align: center;
    font-size: var(--text-small);
    color: var(--color-text-muted);
  }
</style>
