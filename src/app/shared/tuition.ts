export const CURRENCY_OPTIONS = [
  { code: 'XAF', label: 'Franc CFA d’Afrique centrale' },
  { code: 'XOF', label: 'Franc CFA d’Afrique de l’Ouest' }
] as const;

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export function feeRequiresEnrollmentPayment(fee: { requiredForEnrollment?: boolean }): boolean {
  return fee.requiredForEnrollment !== false;
}

export function validTuitionAmount(amount: number, allowZero = false): boolean {
  return (
    Number.isFinite(amount) &&
    (allowZero ? amount >= 0 : amount > 0) &&
    /^\d{1,10}(?:\.\d{1,2})?$/.test(String(amount))
  );
}
