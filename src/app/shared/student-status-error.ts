import { HttpErrorResponse } from '@angular/common/http';
import { apiError } from './api-error';

/** Refus d'un changement de statut ou d'un archivage : le `code` du serveur indique la marche à suivre. */
export function studentStatusError(error: unknown, studentName: string): string {
  switch (error instanceof HttpErrorResponse ? error.error?.code : null) {
    case 'STUDENT_ACTIVE_ENROLLMENT':
      return `${studentName} a une inscription active dans une année scolaire non terminée. Annulez-la d’abord depuis Finances › Historique, dans le dossier de l’élève, puis recommencez.`;
    case 'STUDENT_ACTIVATION_BY_ENROLLMENT_ONLY':
      return 'Un dossier devient actif par une inscription. Inscrivez l’élève dans une classe depuis Élèves › Inscrire un élève.';
    case 'STUDENT_STATUS_UNCHANGED':
      return 'Ce dossier a déjà ce statut : il a été modifié entre-temps. Fermez cette fenêtre et actualisez la liste.';
    case 'STUDENT_REINTEGRATION_REQUIRED':
      return 'Ce dossier est fermé. Choisissez d’abord « Réintégrer », puis changez de nouveau le statut.';
    default:
      return apiError(error);
  }
}
