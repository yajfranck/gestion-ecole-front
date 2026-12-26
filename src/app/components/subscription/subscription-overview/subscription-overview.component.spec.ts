import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SubscriptionAccessService } from '../../../core/subscription-access.service';
import { SchoolSubscription } from '../../../models/subscription/subscription.model';
import { saasInvoiceFixture, subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionOverviewComponent } from './subscription-overview.component';

describe('SubscriptionOverviewComponent', () => {
  const current = signal<SchoolSubscription | null>(null);
  const access = { current, loading: signal(false), error: signal<string | null>(null), refresh: jasmine.createSpy('refresh') };
  async function create() {
    TestBed.configureTestingModule({ imports: [SubscriptionOverviewComponent], providers: [provideZonelessChangeDetection(), { provide: SubscriptionAccessService, useValue: access }] });
    const fixture = TestBed.createComponent(SubscriptionOverviewComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('montre l’abonnement et les factures sans action de gestion', async () => {
    current.set({ subscription: subscriptionFixture(), invoices: [saasInvoiceFixture()], readOnly: false, dueSoon: false });
    const root = await create();
    expect(root.textContent).toContain('Essentiel');
    expect(root.textContent).toContain('SAAS-2026-000001');
    expect([...root.querySelectorAll('button')].map(button => button.textContent?.trim())).toEqual(['Actualiser']);
  });

  it('explique l’absence d’abonnement', async () => {
    current.set({ subscription: null, invoices: [], readOnly: false, dueSoon: false });
    expect((await create()).textContent).toContain('Aucun abonnement n’est enregistré');
  });
});
