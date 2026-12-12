import { HttpErrorResponse } from '@angular/common/http';
import { apiError } from './api-error';
import { paymentRuleCode, paymentRuleError } from './payment-rule-error';

describe('paymentRuleError', () => {
  const refusal = (body: unknown, status = 409) => new HttpErrorResponse({ status, error: body });

  it('annonce le montant attendu lorsque le modèle refuse un versement partiel', () => {
    const error = refusal({ code: 'PARTIAL_PAYMENT_REFUSED', expectedAmount: 50000, currency: 'XOF' });
    expect(paymentRuleError(error)).toContain('n’accepte pas un versement inférieur');
    expect(paymentRuleError(error)).toContain('50');
    expect(apiError(error)).toBe(paymentRuleError(error)!);
  });

  it('ignore les autres erreurs', () => {
    expect(paymentRuleError(refusal({ code: 'AUTRE' }))).toBeNull();
    expect(paymentRuleCode(new Error())).toBeNull();
  });
});
