import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SubscriptionAccessService } from '../../../core/subscription-access.service';
import { SchoolSubscription } from '../../../models/subscription/subscription.model';
import { saasInvoiceFixture, subscriptionFixture } from '../../../testing/subscription-fixture';
import { SubscriptionBannerComponent } from './subscription-banner.component';

describe('SubscriptionBannerComponent', () => {
  const current = signal<SchoolSubscription | null>(null);
  async function text(view: SchoolSubscription | null) {
    current.set(view);
    TestBed.configureTestingModule({ imports: [SubscriptionBannerComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: SubscriptionAccessService, useValue: { current, establishmentId: signal('school') } }] });
    const fixture = TestBed.createComponent(SubscriptionBannerComponent);
    await fixture.whenStable();
    TestBed.resetTestingModule();
    return (fixture.nativeElement as HTMLElement).textContent!.replace(/\s/g, ' ').trim();
  }
  const view = (changes: Partial<SchoolSubscription>) => ({ subscription: subscriptionFixture(), invoices: [], readOnly: false, dueSoon: false, ...changes });

  it('reste absent sans abonnement ou lorsque tout est à jour', async () => {
    expect(await text(null)).toBe('');
    expect(await text(view({ subscription: null }))).toBe('');
    expect(await text(view({}))).toBe('');
  });

  it('annonce l’échéance, la facture due et la lecture seule', async () => {
    const due = await text(view({ dueSoon: true, invoices: [saasInvoiceFixture()] }));
    expect(due).toContain('le 31 décembre 2026');
    expect(due).toContain('50 000 FCFA à payer avant le 15 décembre 2026');
    expect(await text(view({ subscription: subscriptionFixture({ status: 'PAST_DUE' }) }))).toContain('en retard de paiement');
    expect(await text(view({ readOnly: true, subscription: subscriptionFixture({ status: 'SUSPENDED' }) }))).toContain('aucune modification');
  });
});
