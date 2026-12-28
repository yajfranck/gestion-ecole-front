import type { CreatePaymentPlan } from '../payment-schedule/payment-schedule.model';

export type PaymentChangeKind = 'PAYMENT_PLAN' | 'COLLECTION' | 'ADJUSTMENT' | 'REVERSAL' | 'CREDIT_REFUND';
export type PaymentChangeStatus = 'PENDING' | 'APPLIED' | 'REJECTED';

/** Opération financière demandée par la caisse, exécutée après l'accord d'une autre personne. */
export interface PaymentChange {
  readonly id: string;
  readonly kind: PaymentChangeKind;
  readonly status: PaymentChangeStatus;
  readonly title: string;
  readonly details: readonly { readonly label: string; readonly before: string | null; readonly after: string }[];
  readonly reason: string;
  readonly requestedBy: string;
  readonly requestedAt: string;
  /** `null` tant que la demande attend, ou si la double validation était désactivée. */
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly reviewComment: string | null;
  readonly resultId: string | null;
  /** L'utilisateur connecté est l'auteur : il ne peut pas valider. */
  readonly ownRequest: boolean;
}

export interface PaymentPlanChangeRequest { readonly plan: CreatePaymentPlan; readonly reason: string }

export interface PaymentChangeSettingsRequest { readonly approvalRequired: boolean; readonly delegateEmployeeId: string | null }

export interface PaymentChangeSettings extends PaymentChangeSettingsRequest { readonly delegateName: string | null }

export const PAYMENT_CHANGE_STATUS_LABELS: Record<PaymentChangeStatus, string> = { PENDING: 'En attente', APPLIED: 'Appliquée', REJECTED: 'Refusée' };

/** Issue d'une demande : appliquée aussitôt si l'école a désactivé la double validation. */
export function paymentChangeMessage(change: PaymentChange): string {
  return change.status === 'APPLIED' ? 'Opération appliquée et enregistrée.' : 'Demande envoyée. Rien n’est modifié avant sa validation : suivez-la dans l’onglet « Validations ».';
}
