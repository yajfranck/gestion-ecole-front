import { HttpErrorResponse } from '@angular/common/http';

export const EMPLOYEE_INVITATION_NOT_SENT = 'Employé enregistré, mais l’e-mail n’a pas pu être envoyé. Renvoyez l’invitation.';
export const GUARDIAN_INVITATION_NOT_SENT = 'Tuteur enregistré, mais l’e-mail n’a pas pu être envoyé. Renvoyez l’invitation.';
export const TECHNICAL_ADMIN_INVITATION_NOT_SENT = 'Administrateur technique enregistré, mais l’e-mail n’a pas pu être envoyé. Renvoyez l’invitation.';

/** 503 particulier : la fiche est enregistrée, seul l'e-mail a échoué. Ne pas proposer de recommencer la saisie. */
export function invitationNotSent(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 503 && error.error?.code === 'INVITATION_NOT_SENT';
}
