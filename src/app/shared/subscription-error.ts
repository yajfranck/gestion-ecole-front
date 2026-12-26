import { HttpErrorResponse } from '@angular/common/http';

export const SUBSCRIPTION_READ_ONLY_MESSAGE = 'L’abonnement de l’établissement n’est plus actif : les données restent consultables, mais aucune modification n’est possible. Contactez l’administration de la plateforme.';
/** Retour court près de l'action : le bandeau de l'école porte déjà l'explication complète. */
export const SUBSCRIPTION_READ_ONLY_REFUSAL = 'Modification refusée : l’abonnement de l’école est en lecture seule.';
export const SUBSCRIPTION_QUOTA_MESSAGE = 'La limite prévue par l’abonnement de l’établissement est atteinte. Demandez à la plateforme de l’augmenter avant de réessayer.';

/** Refus liés à l'abonnement de l'école au logiciel ; `null` pour toute autre erreur. */
export function subscriptionError(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  const code = (error.error as { code?: unknown } | null)?.code;
  if (code === 'SUBSCRIPTION_READ_ONLY') return SUBSCRIPTION_READ_ONLY_REFUSAL;
  if (code !== 'SUBSCRIPTION_QUOTA_EXCEEDED') return null;
  const { resource, limit } = error.error as { resource?: string; limit?: number };
  const label = QUOTA_RESOURCES[resource ?? ''];
  return label && typeof limit === 'number' ? `${SUBSCRIPTION_QUOTA_MESSAGE} Limite actuelle : ${limit} ${label}.` : SUBSCRIPTION_QUOTA_MESSAGE;
}

const QUOTA_RESOURCES: Readonly<Record<string, string>> = { ACTIVE_STUDENTS: 'élèves inscrits', STAFF: 'employés', CAMPUSES: 'campus' };

const OPERATION_MESSAGES: Readonly<Record<string, string>> = {
  SUBSCRIPTION_ALREADY_EXISTS: 'Cette école a déjà un abonnement en cours. Résiliez-le avant d’en créer un autre.',
  SUBSCRIPTION_STATE_CONFLICT: 'L’état de l’abonnement ou de la facture ne permet plus cette opération. Actualisez puis vérifiez.',
  SUBSCRIPTION_PAYMENT_REQUIRED: 'Des factures sont en retard : enregistrez leur paiement avant de réactiver l’abonnement.',
  SUBSCRIPTION_INVOICE_ALREADY_ISSUED: 'La facture de la période suivante est déjà émise et reste à payer.',
  SUBSCRIPTION_INVOICE_PAID: 'Cette facture a reçu un paiement. Annulez d’abord ses paiements.',
  SUBSCRIPTION_OVERPAYMENT: 'Le montant dépasse le reste à payer de la facture. Actualisez puis vérifiez.',
  SUBSCRIPTION_LICENSE_CONFLICT: 'La licence actuelle de l’école empêche cette opération. Vérifiez-la dans la fiche de l’établissement.'
};

/** Conflits propres à la gestion des abonnements par la plateforme. */
export function subscriptionOperationError(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  return OPERATION_MESSAGES[String((error.error as { code?: unknown } | null)?.code)] ?? null;
}
