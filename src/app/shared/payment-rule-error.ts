import { HttpErrorResponse } from '@angular/common/http';
import { formatMoney } from './tuition';

export type PaymentRuleCode = 'PARTIAL_PAYMENT_REFUSED' | 'PAYMENT_DEROGATION_REQUIRED' | 'DISCOUNT_DEROGATION_REQUIRED' | 'INSTALLMENT_ORDER_DEROGATION_REQUIRED' | 'ENROLLMENT_REQUIRED' | 'FEE_DESCRIPTION_REQUIRED';

export function paymentRuleCode(error: unknown): PaymentRuleCode | null {
  const code: unknown = error instanceof HttpErrorResponse ? error.error?.code : null;
  return code === 'PARTIAL_PAYMENT_REFUSED' || code === 'PAYMENT_DEROGATION_REQUIRED' || code === 'DISCOUNT_DEROGATION_REQUIRED'
    || code === 'INSTALLMENT_ORDER_DEROGATION_REQUIRED' || code === 'ENROLLMENT_REQUIRED' || code === 'FEE_DESCRIPTION_REQUIRED' ? code : null;
}

/** Traduit les refus liés au modèle de paiement ; `null` pour toute autre erreur. */
export function paymentRuleError(error: unknown): string | null {
  const code = paymentRuleCode(error);
  if (!code) return null;
  const body = (error as HttpErrorResponse).error as { expectedAmount?: unknown; currency?: unknown };
  const expected = typeof body.expectedAmount === 'number' && typeof body.currency === 'string'
    ? ` Montant attendu : ${formatMoney(body.expectedAmount, body.currency)}.` : '';
  switch (code) {
    case 'PARTIAL_PAYMENT_REFUSED': return `Le modèle de paiement de ce frais n’accepte pas un versement inférieur au montant attendu.${expected}`;
    case 'PAYMENT_DEROGATION_REQUIRED': return `Ce versement est inférieur au montant attendu : une dérogation motivée est nécessaire.${expected}`;
    case 'DISCOUNT_DEROGATION_REQUIRED': return 'La remise de ce modèle exige une dérogation motivée.';
    case 'INSTALLMENT_ORDER_DEROGATION_REQUIRED': return 'Une tranche précédente n’est pas soldée : une dérogation motivée est nécessaire pour régler celle-ci.';
    case 'ENROLLMENT_REQUIRED': return 'Cet élève n’est pas encore inscrit pour cette année. Inscrivez-le avant d’encaisser ce type de frais.';
    case 'FEE_DESCRIPTION_REQUIRED': return 'Décrivez l’objet du paiement (tenue, APE…) pour un frais de type Autres.';
  }
}

/** Report soumis à approbation : le serveur ne fournit pas de code, seulement ce détail. */
export function deferralApprovalNeeded(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 400
    && typeof error.error?.detail === 'string' && error.error.detail.startsWith('This deferral requires approval');
}

export const DEFERRAL_APPROVAL_MESSAGE = 'Le modèle de paiement soumet ce report à approbation : un motif saisi par une personne habilitée est nécessaire.';
