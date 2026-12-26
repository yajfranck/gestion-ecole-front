import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SubscriptionStatus } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { saasInvoiceFixture, saasPaymentFixture, subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionDetailComponent } from './subscription-detail.component';
import { ToastService } from '../../../service/toast-service/toast.service';

describe('SubscriptionDetailComponent', () => {
  const api = jasmine.createSpyObj('SubscriptionService', ['invoices', 'events', 'transition', 'issueInvoice', 'cancelInvoice', 'reversePayment']);
  const all = ['can_subscription_update', 'can_saas_invoice_create', 'can_saas_payment_record'];
  async function create(status: SubscriptionStatus = 'ACTIVE', platform = all) {
    for (const spy of Object.values(api)) (spy as jasmine.Spy).calls.reset();
    api.invoices.and.returnValue(of([saasInvoiceFixture()]));
    api.events.and.returnValue(of([{ id: 'e1', action: 'CREATED', fromStatus: null, toStatus: 'PENDING_PAYMENT', actor: 'SYSTEM', details: 'Offer COMPLETE', createdAt: '2026-12-01T08:00:00Z' }]));
    TestBed.configureTestingModule({ imports: [SubscriptionDetailComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture([], [], platform, true), { provide: SubscriptionService, useValue: api },
      { provide: ConfirmationDialogService, useValue: { confirm: (_message: string, accept: () => void) => accept() } }] });
    const fixture = TestBed.createComponent(SubscriptionDetailComponent);
    fixture.componentRef.setInput('subscription', subscriptionFixture({ status }));
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.changed.subscribe(changed);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, component: fixture.componentInstance, root, changed, header: () => [...root.querySelectorAll('header button')].map(button => button.textContent!.trim()) };
  }

  it('adapte les actions à l’état et aux droits', async () => {
    expect((await create('ACTIVE')).header()).toEqual(['Facturer la période suivante', 'Modifier les limites', 'Suspendre', 'Résilier', 'Fermer']);
    TestBed.resetTestingModule();
    expect((await create('SUSPENDED')).header()).toEqual(['Facturer la période suivante', 'Modifier les limites', 'Réactiver', 'Résilier', 'Fermer']);
    TestBed.resetTestingModule();
    expect((await create('CANCELLED')).header()).toEqual(['Fermer']);
    TestBed.resetTestingModule();
    expect((await create('EXPIRED')).header()).toEqual(['Facturer la période suivante', 'Fermer']);
    TestBed.resetTestingModule();
    expect((await create('ACTIVE', [])).header()).toEqual(['Fermer']);
  });

  it('demande un motif, conserve la fenêtre en cas d’échec puis recharge', async () => {
    const { fixture, component, changed } = await create();
    api.transition.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component['askTransition']('suspend'); await fixture.whenStable();
    component['confirmReason']('Impayé');
    expect(component['reasonError']()).toBeTruthy();
    expect(changed).not.toHaveBeenCalled();
    api.transition.and.returnValue(of(subscriptionFixture({ status: 'SUSPENDED' })));
    component['confirmReason']('Impayé');
    expect(api.transition).toHaveBeenCalledWith('sub', 'suspend', 'Impayé');
    expect(component['reason']()).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(api.invoices).toHaveBeenCalledTimes(2);
  });

  it('annule un paiement avec son motif sans l’effacer', async () => {
    const { component } = await create();
    api.reversePayment.and.returnValue(of(saasInvoiceFixture()));
    component['askReversal']({ invoice: saasInvoiceFixture(), payment: saasPaymentFixture() });
    component['confirmReason']('Erreur');
    expect(api.reversePayment).toHaveBeenCalledOnceWith('pay', 'Erreur');
  });

  it('émet la facture suivante et explique un refus', async () => {
    const { component } = await create();
    api.issueInvoice.and.returnValue(of(saasInvoiceFixture({ number: 'SAAS-2026-000002' })));
    component['issueInvoice']();
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('SAAS-2026-000002');
    api.issueInvoice.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'SUBSCRIPTION_INVOICE_ALREADY_ISSUED' } })));
    component['issueInvoice']();
    expect(TestBed.inject(ToastService).notifications().at(-1)).toEqual(jasmine.objectContaining({ type: 'error', message: jasmine.stringContaining('déjà émise') }));
  });

  it('traduit l’historique', async () => {
    const { root } = await create();
    expect(root.textContent).toContain('Abonnement créé');
    expect(root.textContent).toContain('Automatique');
    expect(root.textContent).toContain('Offre COMPLETE');
  });

  it('recharge après la modification des limites et garde les montants de l’historique', async () => {
    const { fixture, component, root, changed } = await create();
    api.events.and.returnValue(of([
      { id: 'e2', action: 'QUOTAS_UPDATED', fromStatus: null, toStatus: null, actor: 'plateforme', details: null, createdAt: '2026-12-02T08:00:00Z' },
      { id: 'e3', action: 'PAYMENT_RECORDED', fromStatus: null, toStatus: null, actor: 'plateforme', details: 'SAAS-2026-000001 : 20 000 FCFA', createdAt: '2026-12-02T08:00:00Z' }]));
    component['editingQuotas'].set(true); await fixture.whenStable();
    expect(root.querySelector('app-subscription-quota-form')).not.toBeNull();
    component['onQuotasSaved'](); await fixture.whenStable();
    expect(root.querySelector('app-subscription-quota-form')).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('Limites modifiées');
    expect(root.textContent).toContain('SAAS-2026-000001 : 20 000 FCFA');
  });
});
