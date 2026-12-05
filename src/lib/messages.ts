/** French messages for errors shown to the user. */
import type { BackupErrorKind } from './backup'
import type { ValidationError } from './domain'
import type { WeatherErrorKind } from './weather/open-meteo'

export function describeValidationError(error: ValidationError): string {
  switch (error.code) {
    case 'invalid-date':
      return 'Une date n’est pas valide.'
    case 'end-not-after-start':
      return 'La fin de la période doit être après son début.'
    case 'invalid-amount':
      return 'La quantité n’est pas valide.'
    case 'overlap':
      return 'Cette période chevauche un relevé déjà enregistré. Modifiez les dates ou corrigez l’autre relevé.'
  }
}

/** One message per distinct problem. */
export function describeValidationErrors(errors: readonly ValidationError[]): string[] {
  return [...new Set(errors.map(describeValidationError))]
}

/** Why the online backup did not work, in words for the user. */
export function describeBackupError(kind: BackupErrorKind): string {
  switch (kind) {
    case 'offline':
      return 'Pas de connexion à Internet pour le moment. La sauvegarde se fera plus tard, automatiquement.'
    case 'unauthorized':
      return 'Le code de configuration n’est plus accepté par la sauvegarde. Demandez un nouveau code.'
    case 'not-set-up':
      return 'La sauvegarde en ligne ne répond pas correctement. Vérifiez sa mise en place.'
    case 'server':
      return 'La sauvegarde en ligne a rencontré un problème. Nouvel essai plus tard.'
    case 'conflict':
      return 'Des relevés de la sauvegarde se chevauchent avec ceux du téléphone : rien n’a été modifié.'
  }
}

/** Why Open-Meteo estimates cannot be shown. */
export function describeWeatherError(kind: WeatherErrorKind): string {
  return kind === 'offline'
    ? 'Pas de connexion : les estimations s’afficheront au retour du réseau.'
    : 'Open-Meteo ne répond pas pour le moment. Nouvel essai plus tard.'
}

/** Why the town search did not work. */
export function describeSearchError(kind: WeatherErrorKind): string {
  return kind === 'offline'
    ? 'Pas de connexion : la recherche reprendra au retour du réseau.'
    : 'La recherche ne répond pas pour le moment. Réessayez un peu plus tard.'
}
