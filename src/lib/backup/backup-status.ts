/** The backup status in words, shared by the home, settings and backup screens. */
import type { BackupState } from '../app-store.svelte'
import { formatMoment } from '../format'
import { describeBackupError } from '../messages'

export type BackupStatusText = {
  tone: 'ok' | 'pending' | 'error' | 'off'
  /** Short line: "Sauvegardé en ligne". */
  title: string
  /** Optional explanation. */
  detail?: string
}

export function backupStatusText(
  backup: BackupState,
  pending: number,
  configured: boolean,
  demo: boolean,
  now: Date,
): BackupStatusText {
  if (demo) {
    return {
      tone: 'off',
      title: 'Pas de sauvegarde',
      detail: 'Mode démonstration : rien n’est envoyé.',
    }
  }
  if (!configured) {
    return {
      tone: 'off',
      title: 'Sauvegarde non configurée',
      detail: 'Les relevés restent seulement sur ce téléphone.',
    }
  }
  if (backup.status === 'error' && backup.error) {
    const waiting =
      pending === 0
        ? undefined
        : pending === 1
          ? '1 modification en attente. '
          : `${pending} modifications en attente. `
    return {
      tone: backup.error === 'offline' ? 'pending' : 'error',
      title: backup.error === 'offline' ? 'Sauvegarde en attente' : 'Sauvegarde impossible',
      detail: (waiting ?? '') + describeBackupError(backup.error),
    }
  }
  if (backup.status === 'syncing') return { tone: 'pending', title: 'Sauvegarde en cours…' }
  if (pending > 0) {
    return {
      tone: 'pending',
      title: 'Sauvegarde en attente',
      detail: pending === 1 ? '1 modification à envoyer.' : `${pending} modifications à envoyer.`,
    }
  }
  return {
    tone: 'ok',
    title: 'Sauvegardé en ligne',
    detail: backup.lastSyncAt
      ? `Dernière vérification ${formatMoment(backup.lastSyncAt, now)}.`
      : undefined,
  }
}
