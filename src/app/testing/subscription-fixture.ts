import type { SaasInvoice, SaasPayment, Subscription } from '../models/subscription/subscription.model';

export function subscriptionFixture(changes: Partial<Subscription> = {}): Subscription {
  return { id: 'sub', establishmentId: 'school', establishmentName: 'École Exemple', offerId: 'offer', offerCode: 'ECO', offerName: 'Essentiel', status: 'ACTIVE', price: 50000, currency: 'XAF', billingPeriod: 'MONTHLY',
    startsOn: '2026-12-01', trialEndsOn: null, currentPeriodStart: '2026-12-01', currentPeriodEnd: '2026-12-31', graceDays: 7, maxActiveStudents: 100, maxStaff: null, maxCampuses: 1,
    usage: { activeStudents: 40, staff: 12, campuses: 1 }, balanceDue: 0, createdBy: 'plateforme', createdAt: '2026-12-01T08:00:00Z', ...changes };
}

export function saasPaymentFixture(changes: Partial<SaasPayment> = {}): SaasPayment {
  return { id: 'pay', amount: 20000, method: 'MOBILE_MONEY', reference: 'TX-1', paidOn: '2026-12-10', recordedBy: 'plateforme', recordedAt: '2026-12-10T08:00:00Z', reversedAt: null, reversalReason: null, ...changes };
}

export function saasInvoiceFixture(changes: Partial<SaasInvoice> = {}): SaasInvoice {
  return { id: 'inv', number: 'SAAS-2026-000001', subscriptionId: 'sub', periodStart: '2026-12-01', periodEnd: '2026-12-31', amount: 50000, currency: 'XAF', issuedOn: '2026-12-01', dueOn: '2026-12-15',
    paidAmount: 0, balance: 50000, status: 'ISSUED', payments: [], ...changes };
}
