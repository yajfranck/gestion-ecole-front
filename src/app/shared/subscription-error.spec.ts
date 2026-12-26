import { HttpErrorResponse } from '@angular/common/http';
import { apiError } from './api-error';
import { subscriptionError } from './subscription-error';

describe('subscriptionError', () => {
  const refusal = (status: number, code: string) => new HttpErrorResponse({ status, error: { code } });

  it('explique la lecture seule et la limite atteinte, y compris via apiError', () => {
    expect(apiError(refusal(403, 'SUBSCRIPTION_READ_ONLY'))).toContain('en lecture seule');
    expect(apiError(refusal(409, 'SUBSCRIPTION_QUOTA_EXCEEDED'))).toContain('limite prévue par l’abonnement');
  });

  it('précise la limite atteinte et traduit les conflits de gestion', () => {
    const quota = new HttpErrorResponse({ status: 409, error: { code: 'SUBSCRIPTION_QUOTA_EXCEEDED', resource: 'STAFF', limit: 12, used: 12 } });
    expect(apiError(quota)).toContain('12 employés');
    expect(apiError(refusal(409, 'SUBSCRIPTION_PAYMENT_REQUIRED'))).toContain('avant de réactiver');
    expect(subscriptionError(refusal(409, 'SUBSCRIPTION_OVERPAYMENT'))).toBeNull();
  });

  it('ignore les autres erreurs', () => {
    expect(subscriptionError(refusal(409, 'AUTRE'))).toBeNull();
    expect(subscriptionError(new HttpErrorResponse({ status: 0, error: null }))).toBeNull();
    expect(subscriptionError(new Error('réseau'))).toBeNull();
  });
});
