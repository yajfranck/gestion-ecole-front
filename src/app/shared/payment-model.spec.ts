import type { PaymentPlan, PaymentPlanTerms } from '../models/payment-schedule/payment-schedule.model';
import { editPaymentModel, equalPercentages, installmentRows, newPaymentModel, paymentModelError, paymentModelRequest } from './payment-model';

describe('modèle de paiement', () => {
  const plan = (terms: PaymentPlanTerms, changes: Partial<PaymentPlan> = {}): PaymentPlan => ({
    id: 'plan', establishmentId: 'school', version: 1, enabled: true, createdAt: '', createdBy: '', feeTypeId: 'type', name: 'Modèle', defaultPlan: true, terms, ...changes
  });

  it('répartit toujours exactement 100 %', () => {
    for (let count = 2; count <= 24; count++) {
      expect(equalPercentages(count).reduce((sum, value) => sum + Math.round(value * 10000), 0)).toBe(1000000);
    }
    expect(equalPercentages(3)).toEqual([33.3333, 33.3333, 33.3334]);
  });

  it('produit les tranches, la dérogation, la remise et la portée demandées', () => {
    const draft = {
      ...newPaymentModel(), name: ' Trois tranches ', feeTypeId: 'type', inInstallments: true, due: 'ENROLLMENT' as const, rows: installmentRows(3, 'percentage'), graceDays: 5,
      partialDerogation: true, discount: true, discountLabel: 'Fratrie', discountValue: 10, discountDerogation: true, schoolClassIds: ['c1'], studentIds: ['s1']
    };
    expect(paymentModelError(draft)).toBeNull();
    const request = paymentModelRequest(draft, null);
    expect(request.name).toBe('Trois tranches');
    expect(request.schoolClassIds).toEqual(['c1']);
    expect(request.studentIds).toEqual(['s1']);
    expect(request.terms.mode).toBe('INSTALLMENTS');
    expect(request.terms.installments!.map(item => item.due)).toEqual([0, 30, 60].map(offsetDays => ({ anchor: 'ENROLLMENT', offsetDays })));
    expect(request.terms.partialPaymentPolicy).toBe('DEROGATION_REQUIRED');
    expect(request.terms.discountOffer).toEqual({ label: 'Fratrie', value: { percentage: 10 }, validUntil: null, derogationRequired: true });
  });

  it('laisse la date du frais s’appliquer à un règlement en une fois', () => {
    const request = paymentModelRequest({ ...newPaymentModel(), name: 'Simple', feeTypeId: 'type', acceptPartial: false }, null);
    expect(request.terms).toEqual(jasmine.objectContaining({ mode: 'FULL', installments: [], fullPaymentBeforeConfirmation: true, partialPaymentPolicy: 'REFUSED', discountOffer: null }));
  });

  it('refuse des tranches incomplètes ou désordonnées', () => {
    const draft = { ...newPaymentModel(), name: 'M', feeTypeId: 'type', inInstallments: true, due: 'ENROLLMENT' as const, rows: installmentRows(2, 'percentage') };
    expect(paymentModelError({ ...draft, rows: draft.rows.map((row, index) => index ? { ...row, value: 40 } : row) })).toContain('100 %');
    expect(paymentModelError({ ...draft, rows: [{ ...draft.rows[0], days: 60 }, draft.rows[1]] })).toContain('chronologique');
    expect(paymentModelError({ ...draft, name: '' })).toContain('nom');
  });

  it('retrouve la saisie d’un modèle et l’enregistre à l’identique', () => {
    const draft = { ...newPaymentModel(), name: 'M', feeTypeId: 'type', inInstallments: true, due: 'FIXED' as const, rows: installmentRows(2, 'percentage').map((row, index) => ({ ...row, days: 0, date: `2026-1${index}-01` })) };
    const request = paymentModelRequest(draft, null);
    const edited = editPaymentModel(plan(request.terms));
    expect(edited.keptTerms).toBeNull();
    expect(paymentModelRequest(edited, null).terms).toEqual(request.terms);
  });

  it('conserve les règles avancées qu’il ne sait pas modifier', () => {
    const terms: PaymentPlanTerms = { mode: 'PERIODIC', chargeMode: 'RECURRING', periodicity: 'MONTHLY', startsOn: '2026-09-01', endsOn: '2027-06-30' };
    const draft = editPaymentModel(plan(terms));
    expect(draft.keptTerms).toBe(terms);
    expect(paymentModelRequest({ ...draft, acceptPartial: false }, 'plan').terms).toEqual({ ...terms, partialPaymentPolicy: 'REFUSED', discountOffer: null });
  });
});
