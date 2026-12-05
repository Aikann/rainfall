<script lang="ts">
  import { hrefs, type Tab } from '../router'
  import Icon from './Icon.svelte'
  import type { IconName } from './icons'

  type Props = {
    /** The highlighted tab. */
    active: Tab
  }

  let { active }: Props = $props()

  const tabs: { id: Tab; label: string; href: string; icon: IconName }[] = [
    { id: 'home', label: 'Accueil', href: hrefs.home, icon: 'home' },
    { id: 'history', label: 'Historique', href: hrefs.historyMonth, icon: 'chart' },
    { id: 'readings', label: 'Relevés', href: hrefs.readings, icon: 'list' },
  ]
</script>

<nav class="tab-bar" aria-label="Navigation principale">
  <ul>
    {#each tabs as tab (tab.id)}
      <li>
        <a
          href={tab.href}
          class:active={tab.id === active}
          aria-current={tab.id === active ? 'page' : undefined}
        >
          <Icon name={tab.icon} size={1.75} />
          <span>{tab.label}</span>
        </a>
      </li>
    {/each}
  </ul>
</nav>

<style>
  .tab-bar {
    position: sticky;
    bottom: 0;
    z-index: 10;
    background: var(--color-surface);
    border-top: 1px solid var(--color-border);
    padding: 6px env(safe-area-inset-right) calc(6px + env(safe-area-inset-bottom))
      env(safe-area-inset-left);
  }

  ul {
    display: flex;
    list-style: none;
    margin: 0 auto;
    padding: 0;
    max-width: var(--page-max-width);
  }

  li {
    flex: 1 1 0;
    min-width: 0;
  }

  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 3.2rem;
    padding: 4px 2px;
    border-radius: 12px;
    font-size: var(--text-small);
    line-height: 1.15;
    color: var(--color-text-muted);
    text-decoration: none;
    touch-action: manipulation;
  }

  a.active {
    color: var(--color-primary);
    font-weight: 700;
  }

  a:focus-visible {
    outline-offset: -3px;
  }
</style>
