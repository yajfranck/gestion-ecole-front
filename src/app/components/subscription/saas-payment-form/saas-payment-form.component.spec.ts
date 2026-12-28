import { provideZonelessChangeDetection } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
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
    expect(api.recordPayment).toHaveBeenCalledOnceWith('inv', { amount: 30000, method: 'BANK_TRANSFER', reference: 'VIR-1', paidOn: localDateKey() }, jasmine.stringMatching(/^[0-9a-f-]{36}$/));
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

  it('garde la clé après un échec, la renouvelle si le contenu change ou après succès', async () => {
    const { component } = await create();
    const key = () => api.recordPayment.calls.mostRecent().args[2];
    for (const status of [0, 503]) {
      api.recordPayment.and.returnValue(throwError(() => new HttpErrorResponse({ status })));
      component['save']();
    }
    const [first, retry] = api.recordPayment.calls.allArgs().map((args: unknown[]) => args[2]);
    expect(retry).toBe(first);
    component['amount'] = 100; component['save']();
    const changed = key();
    expect(changed).not.toBe(first);
    api.recordPayment.and.returnValue(of(saasInvoiceFixture({ balance: 30000 })));
    component['save']();
    expect(key()).toBe(changed);
    component['save']();
    expect(key()).not.toBe(changed);
  });

  it('explique une clé déjà utilisée pour un autre paiement', async () => {
    const { component, response } = await create();
    component['save']();
    response.error(new HttpErrorResponse({ status: 409, error: { code: 'IDEMPOTENCY_KEY_REUSED' } }));
    expect(component['error']()).toContain('Vérifiez l’historique');
  });
});
