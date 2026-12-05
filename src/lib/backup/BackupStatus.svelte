<!-- The backup status: a line with an icon, and its explanation unless `compact`. -->
<script lang="ts">
  import { app } from '../app-store.svelte'
  import { clock } from '../clock.svelte'
  import Icon from '../ui/Icon.svelte'
  import type { IconName } from '../ui/icons'
  import { backupStatusText } from './backup-status'

  let { compact = false }: { compact?: boolean } = $props()

  let status = $derived(
    backupStatusText(app.backup, app.pendingBackup, !!app.settings.backup, app.demo, clock.now),
  )
  const ICONS: Record<string, IconName> = {
    ok: 'check',
    pending: 'cloud',
    error: 'alert',
    off: 'cloud',
  }
</script>

<div class="status {status.tone}" class:compact data-testid="backup-status">
  <span class="icon"><Icon name={ICONS[status.tone]} size={1.1} strokeWidth={2.5} /></span>
  <div>
    <p class="title">{status.title}</p>
    {#if status.detail && !compact}<p class="detail">{status.detail}</p>{/if}
  </div>
</div>

<style>
  .status {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .icon {
    flex: none;
    display: flex;
    padding-top: 0.15em;
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 700;
  }

  .detail {
    font-size: var(--text-secondary);
    color: var(--color-text-muted);
  }

  .ok .icon {
    color: var(--color-success);
  }

  .pending .icon,
  .off .icon {
    color: var(--color-text-muted);
  }

  .error .icon,
  .error .title {
    color: var(--color-error-text);
  }

  .compact {
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 10px;
    border-radius: 999px;
    font-size: var(--text-secondary);
    background: var(--color-track);
    color: var(--color-text);
  }

  .compact .icon {
    padding-top: 0;
  }

  .compact.ok {
    background: var(--color-success-tint);
    color: var(--color-success);
  }

  .compact.ok .icon {
    color: inherit;
  }

  .compact.error {
    background: var(--color-warning-tint);
  }
</style>
