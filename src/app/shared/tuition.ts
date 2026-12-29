import { INTL_LOCALE } from '../i18n/language';
export const CURRENCY_OPTIONS = [
  { code: 'XAF', label: 'Franc CFA d’Afrique centrale' },
  { code: 'XOF', label: 'Franc CFA d’Afrique de l’Ouest' }
] as const;

const CFA_CURRENCIES: readonly string[] = CURRENCY_OPTIONS.map(option => option.code);

/**
 * Seul affichage d'un montant : « 50 000 FCFA » pour XAF et XOF. Les décimales ne paraissent
 * que si le montant en porte. L'API continue de recevoir le code ISO.
 */
export function formatMoney(amount: number, currency: string): string {
  const digits = { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 };
  if (CFA_CURRENCIES.includes(currency)) return `${new Intl.NumberFormat(INTL_LOCALE, digits).format(amount)}\u00a0FCFA`;
  try {
    return new Intl.NumberFormat(INTL_LOCALE, { style: 'currency', currency, ...digits }).format(amount);
  } catch {
    return `${new Intl.NumberFormat(INTL_LOCALE, digits).format(amount)}\u00a0${currency}`;
  }
}

/** Unité affichée à côté d'un champ de saisie : « FCFA » pour les deux francs CFA. */
export function currencyUnit(currency: string): string {
  return CFA_CURRENCIES.includes(currency) ? 'FCFA' : currency;
}

/** Nom complet, pour distinguer les deux francs CFA dans une liste de choix ou un regroupement par devise. */
export function currencyName(currency: string): string {
  const cfa = CURRENCY_OPTIONS.find(option => option.code === currency)?.label;
  if (cfa) return cfa;
  try {
    return new Intl.DisplayNames(INTL_LOCALE, { type: 'currency' }).of(currency) ?? currency;
  } catch {
    return currency;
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
