import { HttpErrorResponse } from '@angular/common/http';
import { apiError } from './api-error';

const MESSAGES: Readonly<Record<string, string>> = {
  SCHOOL_CLOSED: 'Cette école ne reçoit plus de demandes pour le moment.',
  TOO_MANY_REQUESTS: 'Vous avez trop de demandes en cours. Retirez-en une avant d’en créer une autre.',
  DUPLICATE_REQUEST: 'Une demande est déjà en cours pour cet enfant dans cette école.',
  STATUS_CHANGED: 'La demande a changé d’état. Rechargez la page.',
  TOO_MANY_DOCUMENTS: 'Cinq fichiers au maximum par pièce.',
  DOCUMENTS_MISSING: 'Ajoutez toutes les pièces obligatoires avant l’envoi.',
  INVALID_DOCUMENT: 'Fichier refusé : envoyez un PDF ou une image PNG, JPEG ou WebP valide.',
  DOCUMENT_TYPE_UNKNOWN: 'L’école a modifié son dossier. Rechargez la page.',
  CLASS_UNAVAILABLE: 'Cette classe n’est plus proposée par l’école. Choisissez-en une autre.',
  FIRST_FEE_UNPAID: 'Le premier frais n’est pas encore réglé. L’invitation partira après son paiement.',
  CLASS_REQUIRED: 'Créez au moins une classe avant d’ouvrir les demandes.',
  STORAGE_LIMIT: 'Vos pièces dépassent la limite de votre compte. Retirez des fichiers ou un ancien dossier.',
  INVITATION_NOT_SENT: 'Enregistré, mais l’e-mail n’a pas pu être envoyé. Renvoyez l’invitation.',
  FILE_REQUIRED: 'Ajoutez au moins une pièce avant d’ouvrir les demandes.'
};

export function admissionError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const message = MESSAGES[error.error?.code];
    if (message) return message;
    if (error.status === 503) return 'L’e-mail n’a pas pu être envoyé : rien n’a été modifié. Réessayez.';
  }
  return apiError(error);
}

export const ADMISSION_FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp';
const MAX_BYTES = 10 * 1024 * 1024;

export function admissionFileError(file: File): string | null {
  if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) return 'Choisissez un PDF ou une image PNG, JPEG ou WebP.';
  if (!file.size) return 'Ce fichier est vide.';
  return file.size > MAX_BYTES ? 'Ce fichier dépasse 10 Mo.' : null;
}
