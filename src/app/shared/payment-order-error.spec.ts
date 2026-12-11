import { HttpErrorResponse } from '@angular/common/http';
import { paymentOrderError } from './payment-order-error';
import { apiError } from './api-error';

describe('paymentOrderError', () => {
  it('shows explicit prerequisite amounts through the shared error handler', () => {
    const error=new HttpErrorResponse({status:409,error:{code:'PAYMENT_ORDER_BLOCKED',blockingFees:[{name:'Inscription',remainingDue:50,currency:'USD'}]}});
    expect(apiError(error)).toContain('Inscription'); expect(apiError(error)).toContain('50'); expect(apiError(error)).toContain('$US');
  });
  it('leaves other failures to existing handlers', () => { expect(paymentOrderError(new HttpErrorResponse({status:409}))).toBeNull(); });
});
