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
    { id: 'elsewhere', label: 'Ailleurs', href: hrefs.elsewhere, icon: 'globe' },
  ]
</script>

<nav class="tab-bar" aria-label="Navigation principale">
  <ul>
    {#each tabs as tab (tab.id)}
      <li>
        <a
          class="pressable"
          href={tab.href}
          class:active={tab.id === active}
          aria-current={tab.id === active ? 'page' : undefined}
        >
          <span class="pill"><Icon name={tab.icon} size={1.4} /></span>
          <span class="label">{tab.label}</span>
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
    /* Frosted glass, like iOS tab bars; plain white where blur is missing. */
    background: rgba(255, 255, 255, 0.86);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
    border-top: 1px solid rgba(201, 212, 227, 0.7);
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
    padding: 4px 1px;
    border-radius: 12px;
    /*
     * Four tabs share the width: at the largest text size on a narrow phone
     * the labels shrink a little (« Historique » must fit a quarter of 320px).
     */
    font-size: min(var(--text-small), 4.3vw);
    line-height: 1.15;
    color: var(--color-text-muted);
    text-decoration: none;
    touch-action: manipulation;
  }

  .label {
    max-width: 100%;
    text-align: center;
    /* Last resort on very narrow screens: wrap rather than overflow. */
    overflow-wrap: anywhere;
  }

  .pill {
    display: flex;
    align-items: center;
    justify-content: center;
    width: min(3.2rem, 100%);
    height: 1.7rem;
    border-radius: 999px;
    transition: background-color var(--duration-enter) var(--ease-out);
  }

  a.active {
    color: var(--color-primary);
    font-weight: 700;
  }

  a.active .pill {
    background: var(--color-primary-tint);
  }

  a:active {
    transform: scale(0.94);
  }

  @media (hover: hover) {
    a:not(.active):hover .pill {
      background: rgba(220, 232, 248, 0.5);
    }
  }

  a:focus-visible {
    outline-offset: -3px;
  }
</style>
