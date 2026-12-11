import { paymentDescriptionError } from './payment-description';
describe('paymentDescriptionError',()=>{
  it('requires a meaningful description only for OTHER',()=>{expect(paymentDescriptionError('OTHER','  ')).toBeTruthy();expect(paymentDescriptionError('OTHER','x'.repeat(501))).toBeTruthy();expect(paymentDescriptionError('OTHER','Chèque')).toBeNull();expect(paymentDescriptionError('CASH','')).toBeNull();});
});
