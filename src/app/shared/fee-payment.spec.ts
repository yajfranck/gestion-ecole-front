import type { FeePaymentDraft } from '../models/payment-schedule/fee-payment.model';
import { newFeePayment, previewFeePayment } from './fee-payment';

const START = '2026-09-01';
const END = '2027-06-30';
const full = (): FeePaymentDraft => ({ ...newFeePayment(), dueDate: '2027-06-30' });
const item = (id: number, value: number | null, dueDate = '2027-06-30') => ({ id, label: `Versement ${id}`, value, dueDate, percentage: false, requiredAtEnrollment: false });
const preview = (draft: FeePaymentDraft, amount = 100) => previewFeePayment(draft, amount, START, END);

describe('Aperçu du règlement d’un frais', () => {
  it('exige une date dans l’année et un montant valide', () => {
    expect(preview(newFeePayment()).error).toContain('date limite');
    expect(preview({ ...full(), dueDate: '2027-07-01' }).terms).toBeNull();
    expect(preview({ ...full(), dueDate: '2027-02-30' }).terms).toBeNull();
    for (const amount of [0, -1, 1.234, NaN, Infinity]) expect(preview(full(), amount).terms).toBeNull();
  });

  it('distingue le minimum du règlement intégral et du paiement différé', () => {
    expect(preview(full()).minimum).toBe(100);
    expect(preview({ ...full(), mode: 'DEFERRED' }).minimum).toBe(0);
    expect(preview({ ...full(), mode: 'DEFERRED', minimum: 25 }).minimum).toBe(25);
    expect(preview({ ...full(), minimum: 101 }).error).toContain('minimum');
  });

  it('inclut l’acompte et applique les pourcentages au solde restant', () => {
    const result = preview({ ...full(), mode: 'INSTALLMENTS', deposit: 25, depositRequired: true,
      items: [{ ...item(1, 50, '2027-01-15'), percentage: true }, { ...item(2, 50), percentage: true }] });
    expect(result.error).toBeNull();
    expect(result.installments.map(part => part.amount)).toEqual([25, 37.5, 37.5]);
    expect(result.total).toBe(100);
    expect(result.minimum).toBe(25);
    expect(result.dueDate).toBe('2027-06-30');
    expect(result.terms?.installments?.[0].value).toEqual({ percentage: 50, basis: 'BALANCE_AFTER_DEPOSIT' });
  });

  it('refuse les tranches incomplètes et les acomptes incohérents', () => {
    expect(preview({ ...full(), mode: 'INSTALLMENTS', items: [item(1, 60)] }).error).toContain('exactement');
    expect(preview({ ...full(), mode: 'INSTALLMENTS', items: [item(1, null)] }).terms).toBeNull();
    expect(preview({ ...full(), depositRequired: true }).terms).toBeNull();
    expect(preview({ ...full(), deposit: 101 }).terms).toBeNull();
    expect(preview({ ...full(), deposit: 100.00001, depositPercentage: true }).terms).toBeNull();
    expect(preview({ ...full(), deposit: 25, depositPercentage: true }).installments.map(part => part.amount)).toEqual([25, 75]);
  });

  it('respecte les bornes et les entiers du délai de grâce', () => {
    for (const graceDays of [null, -1, 366, 1.5]) expect(preview({ ...full(), graceDays }).terms).toBeNull();
    expect(preview({ ...full(), graceDays: 0 }).error).toBeNull();
    expect(preview({ ...full(), graceDays: 365 }).error).toBeNull();
  });

  it('conserve le jour d’origine après un mois plus court et répartit les centimes', () => {
    const result = preview({ ...full(), mode: 'PERIODIC', startsOn: '2027-01-31', endsOn: '2027-03-31' });
    expect(result.error).toBeNull();
    expect(result.installments.map(part => part.dueDate)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(result.installments.map(part => part.amount)).toEqual([33.33, 33.33, 33.34]);
    expect(result.total).toBe(100);
  });

  it('respecte le jour choisi et omet une occurrence antérieure au début', () => {
    const result = preview({ ...full(), mode: 'PERIODIC', startsOn: '2027-01-15', endsOn: '2027-03-15', paymentDay: 1 });
    expect(result.installments.map(part => part.dueDate)).toEqual(['2027-02-01', '2027-03-01']);
  });

  it('distingue le tarif total du prix par période', () => {
    const result = preview({ ...full(), mode: 'PERIODIC', startsOn: '2027-01-01', endsOn: '2027-03-01', recurring: true });
    expect(result.total).toBe(300);
    expect(result.installments.map(part => part.amount)).toEqual([100, 100, 100]);
    expect(result.terms?.chargeMode).toBe('RECURRING');
  });

  it('valide la période, le nombre de versements et le jour', () => {
    const periodic = { ...full(), mode: 'PERIODIC' as const, startsOn: '2027-01-01', endsOn: '2027-03-01' };
    for (const draft of [
      { ...periodic, endsOn: '2026-12-01' }, { ...periodic, installmentCount: 4 },
      { ...periodic, installmentCount: 1.5 }, { ...periodic, paymentDay: 32 },
      { ...periodic, paymentDay: 0 },
    ]) expect(preview(draft).terms).toBeNull();
  });

  it('autorise les valeurs personnalisées toutes vides et bloque une saisie partielle', () => {
    const custom: FeePaymentDraft = { ...full(), mode: 'PERIODIC', periodicity: 'CUSTOM', startsOn: START, endsOn: END,
      items: [item(1, null, '2027-01-15'), item(2, null)] };
    expect(preview(custom).installments.map(part => part.amount)).toEqual([50, 50]);
    expect(preview({ ...custom, items: [item(1, 50, '2027-01-15'), item(2, null)] }).terms).toBeNull();
    expect(preview({ ...custom, items: [item(1, 50), item(2, 50)] }).terms).toBeNull();
  });

  it('ignore les valeurs masquées après un changement de mode', () => {
    const result = preview({ ...full(), items: [item(1, null)], startsOn: '', endsOn: '', installmentCount: 0 });
    expect(result.error).toBeNull();
    expect(result.terms?.installments).toEqual([{ label: 'Solde', due: { anchor: 'FIXED', date: END }, graceDays: 0 }]);
  });
});
