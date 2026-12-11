import { HttpErrorResponse } from '@angular/common/http';
import { formatMoney } from './tuition';

export function paymentOrderError(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse) || error.error?.code !== 'PAYMENT_ORDER_BLOCKED') return null;
  const fees: unknown = error.error.blockingFees;
  if (!Array.isArray(fees)) return 'Paiement bloqué par des frais précédents à régler.';
  const details = fees.filter((fee): fee is {name: string; remainingDue: number; currency: string} =>
    typeof fee?.name === 'string' && typeof fee?.remainingDue === 'number' && typeof fee?.currency === 'string')
    .map(fee => `${fee.name} : ${formatMoney(fee.remainingDue, fee.currency)}`).join(' ; ');
  return `Paiement bloqué. Frais précédents à régler : ${details}`;
}
