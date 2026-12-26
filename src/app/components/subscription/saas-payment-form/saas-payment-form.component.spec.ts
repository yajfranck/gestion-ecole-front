import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { SaasInvoice } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { localDateKey } from '../../../shared/date-range';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { saasInvoiceFixture } from '../../../testing/subscription-fixture';
import { SaasPaymentFormComponent } from './saas-payment-form.component';

describe('SaasPaymentFormComponent', () => {
  const api = jasmine.createSpyObj('SubscriptionService', ['recordPayment']);
  async function create(platform = ['can_saas_payment_record']) {
    api.recordPayment.calls.reset();
    const response = new Subject<SaasInvoice>();
    api.recordPayment.and.returnValue(response);
    TestBed.configureTestingModule({ imports: [SaasPaymentFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture([], [], platform, true), { provide: SubscriptionService, useValue: api }] });
    const fixture = TestBed.createComponent(SaasPaymentFormComponent);
    fixture.componentRef.setInput('invoice', saasInvoiceFixture({ balance: 30000 }));
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component['method'] = 'BANK_TRANSFER';
    return { component, response };
  }

  it('propose le solde, puis envoie une seule fois', async () => {
    const { component, response } = await create();
    const recorded = jasmine.createSpy('recorded'); component.recorded.subscribe(recorded);
    component['reference'] = ' VIR-1 ';
    component['save'](); component['save']();
    expect(api.recordPayment).toHaveBeenCalledOnceWith('inv', { amount: 30000, method: 'BANK_TRANSFER', reference: 'VIR-1', paidOn: localDateKey() });
    response.next(saasInvoiceFixture());
    expect(recorded).toHaveBeenCalledTimes(1);
  });

  it('refuse un montant supérieur au solde, une date future ou un moyen absent', async () => {
    const { component } = await create();
    component['amount'] = 30001; component['save']();
    expect(component['error']()!.replace(/\s/g, ' ')).toContain('30 000 FCFA');
    component['amount'] = 100; component['paidOn'] = '2999-01-01'; component['save']();
    expect(component['error']()).toContain('futur');
    component['method'] = ''; component['save']();
    expect(component['error']()).toContain('moyen de paiement');
    expect(api.recordPayment).not.toHaveBeenCalled();
  });

  it('exige la permission plateforme', async () => {
    const { component } = await create([]);
    component['save']();
    expect(api.recordPayment).not.toHaveBeenCalled();
  });
});
