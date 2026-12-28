import type { PaymentChange } from '../models/payment-change/payment-change.model';

export function paymentChange(changes: Partial<PaymentChange> = {}): PaymentChange {
  return { id: 'change', kind: 'PAYMENT_PLAN', status: 'PENDING', title: 'Modifier le modèle « Scolarité »', details: [{ label: 'Versement partiel', before: 'refusé', after: 'accepté' }],
    reason: 'Demande des parents', requestedBy: 'caisse@example.test', requestedAt: '2026-12-01T10:00:00Z', reviewedBy: null, reviewedAt: null, reviewComment: null, resultId: null, ownRequest: false, ...changes };
}
