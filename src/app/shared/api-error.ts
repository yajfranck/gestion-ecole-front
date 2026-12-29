import { paymentOrderError } from './payment-order-error';
import { DEFERRAL_APPROVAL_MESSAGE, deferralApprovalNeeded, paymentRuleError } from './payment-rule-error';
import { permissionNotHeld } from './permission-error';
import { subscriptionError, subscriptionOperationError } from './subscription-error';
import { HttpErrorResponse } from '@angular/common/http';
import { LicenseBlockedError } from '../core/license.interceptor';

export const STUDENT_REINTEGRATION_MESSAGE = 'Cet élève est transféré ou sorti. Dans Élèves, utilisez « Changer le statut » pour le réintégrer, puis inscrivez-le.';

export function clientMessageIdReused(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409 && error.error?.code === 'CLIENT_MESSAGE_ID_REUSED';
}

/** Code métier du serveur, quand la réponse en porte un. */
export function apiErrorCode(error: unknown): string | null {
  const code: unknown = error instanceof HttpErrorResponse ? error.error?.code : null;
  return typeof code === 'string' ? code : null;
}

export function apiError(error: unknown, licenseBlocked = false): string {
  const blocked = paymentOrderError(error) ?? paymentRuleError(error) ?? permissionNotHeld(error) ?? subscriptionError(error) ?? subscriptionOperationError(error); if (blocked) return blocked;
  if (error instanceof LicenseBlockedError) return error.message;
  if (!(error instanceof HttpErrorResponse)) return 'Une erreur est survenue. Réessayez.';
  if (error.error?.code === 'PAYMENT_DESCRIPTION_REQUIRED') return 'Renseignez une description de 1 à 500 caractères pour le moyen de paiement Autre.';
  if (error.error?.code === 'IDEMPOTENCY_KEY_REUSED') return 'Une opération différente a déjà été enregistrée avec cette saisie. Vérifiez l’historique, puis rouvrez le formulaire.';
  if (error.error?.code === 'PAYMENT_CHANGE_PENDING') return 'Une demande est déjà en attente de validation pour cette opération. Consultez l’onglet « Validations ».';
  if (error.error?.code === 'PAYMENT_CHANGE_SELF_APPROVAL') return 'Une autre personne doit valider votre demande.';
  if (error.error?.code === 'CLIENT_MESSAGE_ID_REUSED') return 'Ce message n’a pas pu être vérifié. Actualisez la conversation, puis renvoyez-le s’il n’y figure pas.';
  if (error.error?.code === 'STUDENT_REINTEGRATION_REQUIRED') return STUDENT_REINTEGRATION_MESSAGE;
  if (deferralApprovalNeeded(error)) return DEFERRAL_APPROVAL_MESSAGE;
  if (error.status === 403) return licenseBlocked
    ? 'Opération bloquée par la licence de l’établissement.'
    : 'Accès refusé. Vos droits ou la licence ne permettent pas cette opération.';
  if (error.status === 404) return 'Données indisponibles ou hors de votre périmètre autorisé.';
  if (error.status === 409) return 'Conflit avec l’état actuel. Votre saisie est conservée ; rechargez les données avant de réessayer.';
  if (error.status === 400 || error.status === 413 || error.status === 415) return 'Données invalides. Vérifiez les champs, les dates et les fichiers envoyés.';
  return 'Impossible de joindre le service. Réessayez.';
}

/**
 * Avec `responseType: 'blob'`, le corps d'une erreur arrive aussi en Blob : le lire avant
 * d'en extraire `detail`. Les en-têtes de la réponse ne sont pas lisibles entre origines.
 */
export async function blobApiError(error: unknown, fallback?: string): Promise<string> {
  if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
    try {
      const text = await error.error.text();
      const body = text ? JSON.parse(text) as { detail?: string; title?: string } : null;
      if (body?.detail) return body.detail;
      if (body?.title) return body.title;
    } catch {
      // Corps absent ou non JSON : on retombe sur le message générique.
    }
  }
  return fallback ?? apiError(error);
}
