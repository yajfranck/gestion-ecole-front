import { PaymentOperation } from './payment-operation';
describe('PaymentOperation',()=>{
  it('réutilise la même clé après une erreur et en change après un succès ou une nouvelle saisie',()=>{
    const operation=new PaymentOperation();const first=operation.forRequest({amount:100});
    expect(operation.forRequest({amount:100})).toBe(first);expect(operation.forRequest({amount:50})).not.toBe(first);
    const second=operation.forRequest({amount:50});operation.complete();expect(operation.forRequest({amount:50})).not.toBe(second);
  });
});
