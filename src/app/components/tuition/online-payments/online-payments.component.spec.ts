import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { OnlinePaymentsComponent } from './online-payments.component';

describe('OnlinePaymentsComponent', () => {
  const base = `${environment.apiUrl}/establishments/school`;
  const settings = { ready: true, configured: false, keyHint: null, testMode: false, configuredAt: null, toReview: 1 };
  const item = { id: 'p', studentId: 'c', studentName: 'NGONO Ada', feeName: 'Scolarité', amount: 25000, currency: 'XAF', methodCode: 'ORANGE_MONEY', status: 'TO_REVIEW', issue: 'BALANCE_EXCEEDED', providerReference: 'trx.1', paymentId: null, createdAt: '2026-12-29T10:00:00Z', completedAt: null, resolvedBy: null, resolutionNote: null };

  async function setup(permissions: string[]) {
    TestBed.configureTestingModule({ imports: [OnlinePaymentsComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), providePermissionFixture(permissions)] });
    const fixture = TestBed.createComponent(OnlinePaymentsComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.detectChanges();
    await fixture.whenStable();
    const click = async (label: string) => { [...root.querySelectorAll('button')].find(button => button.textContent!.trim() === label)!.click(); await fixture.whenStable(); };
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, http: TestBed.inject(HttpTestingController), root, click };
  }

  it('enregistre la clé puis vide le champ', async () => {
    const { fixture, http, root } = await setup(['can_payment_method_update']);
    http.expectOne(`${base}/online-payment-settings`).flush(settings);
    await fixture.whenStable();
    const key = root.querySelector<HTMLInputElement>('input')!;
    key.value = ' pk.abcdefgh '; key.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const save = http.expectOne({ method: 'PUT', url: `${base}/online-payment-settings` });
    expect(save.request.body).toEqual({ publicKey: 'pk.abcdefgh' });
    save.flush({ ...settings, configured: true, keyHint: 'efgh', configuredAt: '2026-12-29T10:00:00Z' });
    await fixture.whenStable();
    expect(root.textContent).toContain('efgh');
    expect(key.value).toBe('');
    http.verify();
  });

  it('classe un paiement à vérifier avec une explication obligatoire', async () => {
    const { fixture, http, root, click } = await setup(['can_tuition_read', 'can_payment_record']);
    http.expectOne(`${base}/online-payments`).flush([item]);
    await fixture.whenStable();
    expect(root.textContent).toContain('dépasse le reste à payer');
    await click('Classer sans reçu');
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(root.textContent).toContain('Indiquez comment');
    const note = root.querySelector<HTMLInputElement>('input')!;
    note.value = 'Remboursé'; note.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${base}/online-payments/p/resolution`);
    expect(request.request.body).toEqual({ note: 'Remboursé' });
    request.flush({ ...item, status: 'RESOLVED' });
    await fixture.whenStable();
    http.expectOne(`${base}/online-payments`).flush([]);
  });

  it('n’offre aucune action sans le droit d’encaisser', async () => {
    const { fixture, http, root } = await setup(['can_tuition_read']);
    http.expectOne(`${base}/online-payments`).flush([item]);
    await fixture.whenStable();
    expect(root.textContent).toContain('NGONO Ada');
    expect(root.textContent).not.toContain('Classer sans reçu');
    http.verify();
  });
});
