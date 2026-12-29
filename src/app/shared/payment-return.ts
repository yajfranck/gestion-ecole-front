import { InjectionToken } from '@angular/core';

const KEY = 'gestion-ecole.payment-return';

/** Quitte l'application pour la page de paiement, en retenant où revenir. */
export const OPEN_PAYMENT_PAGE = new InjectionToken<(url: string, returnTo: string) => void>('OPEN_PAYMENT_PAGE', {
  providedIn: 'root',
  factory: () => (url, returnTo) => { sessionStorage.setItem(KEY, returnTo); window.location.assign(url); }
});

/** Chemin interne retenu avant le paiement ; `null` dans un autre navigateur, par exemple depuis l'application mobile. */
export function takePaymentReturn(): string | null {
  const path = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return path?.startsWith('/parent/') ? path : null;
}
