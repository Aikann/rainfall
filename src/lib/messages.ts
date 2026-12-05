/** French messages for errors shown to the user. */
import type { ValidationError } from './domain'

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
