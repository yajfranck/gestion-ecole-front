import { defaultPaymentMethod, paymentDescriptionError } from './payment-description';
describe('paymentDescriptionError',()=>{
  it('requires a meaningful description only for OTHER',()=>{expect(paymentDescriptionError('OTHER','  ')).toBeTruthy();expect(paymentDescriptionError('OTHER','x'.repeat(501))).toBeTruthy();expect(paymentDescriptionError('OTHER','Chèque')).toBeNull();expect(paymentDescriptionError('CASH','')).toBeNull();});
  it('ne présélectionne pas « Autre » lorsqu’un autre moyen existe', () => {
    expect(defaultPaymentMethod([{ code: 'OTHER' }, { code: 'BANK_TRANSFER' }, { code: 'CASH' }])).toBe('CASH');
    expect(defaultPaymentMethod([{ code: 'OTHER' }, { code: 'BANK_TRANSFER' }])).toBe('BANK_TRANSFER');
    expect(defaultPaymentMethod([])).toBe('');
  });
});
