import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SaasInvoice } from '../../../models/subscription/subscription.model';
import { saasInvoiceFixture, saasPaymentFixture } from '../../../testing/subscription-fixture';
import { SaasInvoiceListComponent } from './saas-invoice-list.component';

describe('SaasInvoiceListComponent', () => {
  async function create(invoices: SaasInvoice[], manage = true) {
    TestBed.configureTestingModule({ imports: [SaasInvoiceListComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(SaasInvoiceListComponent);
    fixture.componentRef.setInput('invoices', invoices);
    fixture.componentRef.setInput('canPay', manage);
    fixture.componentRef.setInput('canCancel', manage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { root, text: root.textContent!.replace(/\s/g, ' '), buttons: [...root.querySelectorAll('button')].map(button => button.textContent!.trim()) };
  }

  it('affiche les montants en FCFA et reste sans action pour l’école', async () => {
    const { text, buttons } = await create([saasInvoiceFixture({ payments: [saasPaymentFixture()] })], false);
    expect(text).toContain('50 000 FCFA');
    expect(text).toContain('Mobile money');
    expect(buttons).toEqual([]);
  });

  it('n’annule qu’une facture jamais payée', async () => {
    expect((await create([saasInvoiceFixture()])).buttons).toEqual(['Annuler la facture', 'Enregistrer un paiement']);
    TestBed.resetTestingModule();
    expect((await create([saasInvoiceFixture({ status: 'PARTIALLY_PAID', paidAmount: 20000, balance: 30000, payments: [saasPaymentFixture()] })])).buttons).toEqual(['Annuler ce paiement', 'Enregistrer un paiement']);
  });

  it('conserve un paiement annulé avec son motif', async () => {
    const { text, buttons } = await create([saasInvoiceFixture({ status: 'CANCELLED', payments: [saasPaymentFixture({ reversedAt: '2026-12-12T08:00:00Z', reversalReason: 'Erreur de saisie' })] })]);
    expect(text).toContain('Erreur de saisie');
    expect(buttons).toEqual([]);
  });
});
