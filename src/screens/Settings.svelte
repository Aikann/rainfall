<script lang="ts">
  import { app, updateSettings } from '../lib/app-store.svelte'
  import type { DisplayMode } from '../lib/display-mode'
  import { hrefs } from '../lib/router'
  import { TEXT_SIZE_OPTIONS } from '../lib/text-size'
  import Card from '../lib/ui/Card.svelte'
  import ListRow from '../lib/ui/ListRow.svelte'
  import PageHeader from '../lib/ui/PageHeader.svelte'
  import SegmentedControl from '../lib/ui/SegmentedControl.svelte'
  import Tag from '../lib/ui/Tag.svelte'

  type Props = {
    displayMode: DisplayMode
    online: boolean
  }

  let { displayMode, online }: Props = $props()
</script>

<PageHeader title="Réglages" backHref={hrefs.home} />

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
  </Card>
</section>

<section aria-labelledby="backup-title">
  <h2 id="backup-title">Sauvegarde en ligne</h2>
  <Card padding="compact">
    <p class="strong">Pas encore configurée</p>
    <p class="muted">La sauvegarde en ligne arrivera dans une prochaine version.</p>
  </Card>
</section>

<section aria-labelledby="advanced-title">
  <h2 id="advanced-title">Avancé</h2>
  <Card padding="none">
    <!-- Placeholders: these rows become editable in later steps. -->
    <ListRow label="Seuil d’un jour de pluie" value="1 mm" />
    <ListRow label="Code de configuration">
      <Tag tone="neutral">Bientôt</Tag>
    </ListRow>
    <ListRow label="Restaurer depuis la sauvegarde">
      <Tag tone="neutral">Bientôt</Tag>
    </ListRow>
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

  .strong {
    font-weight: 700;
  }

  .muted {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .footer {
    margin-top: auto;
    padding-top: 1rem;
    text-align: center;
    font-size: var(--text-small);
    color: var(--color-text-muted);
  }
</style>
