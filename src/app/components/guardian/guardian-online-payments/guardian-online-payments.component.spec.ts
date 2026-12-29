import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { GuardianTuitionFee } from '../../../models/guardian/guardian-portal.model';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { OPEN_PAYMENT_PAGE } from '../../../shared/payment-return';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { GuardianOnlinePaymentsComponent } from './guardian-online-payments.component';

describe('GuardianOnlinePaymentsComponent', () => {
  const base = `${environment.apiUrl}/establishments/s/guardians/me/children/c/school-years/y`;
  const payment = { id: 'p', chargeId: 'f', feeName: 'Scolarité', amount: 25000, currency: 'XAF', methodCode: 'ORANGE_MONEY', status: 'PENDING', authorizationUrl: 'https://pay.example/p', paymentId: null, createdAt: '2026-12-29T10:00:00Z' };
  const options = { available: true, methods: [{ code: 'ORANGE_MONEY', name: 'Orange Money' }, { code: 'MTN_MOMO', name: 'MTN MoMo' }], balance: 50000, expectedAmount: 25000, currency: 'XAF', partialAllowed: false, pending: null };

  async function setup(items: unknown[], permissions = ['can_guardian_read_children', 'can_guardian_payment_write'], paying = false) {
    const openPage = jasmine.createSpy('openPage');
    TestBed.configureTestingModule({ imports: [GuardianOnlinePaymentsComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), providePermissionFixture(permissions), { provide: OPEN_PAYMENT_PAGE, useValue: openPage }] });
    const fixture = TestBed.createComponent(GuardianOnlinePaymentsComponent);
    for (const [name, value] of Object.entries({ establishmentId: 's', studentId: 'c', academicYearId: 'y', fee: paying ? { chargeId: 'f', name: 'Scolarité' } as GuardianTuitionFee : null })) fixture.componentRef.setInput(name, value);
    const recorded = jasmine.createSpy('recorded');
    fixture.componentInstance.recorded.subscribe(recorded);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${base}/online-payments`).flush(items);
    await fixture.whenStable();
    return { fixture, http, openPage, recorded, root: fixture.nativeElement as HTMLElement };
  }

  it('ouvre la page de l’opérateur avec le montant attendu et le numéro saisi', async () => {
    const { fixture, http, openPage, root } = await setup([], undefined, true);
    http.expectOne(`${base}/tuition-fees/f/online-payment-options`).flush(options);
    await fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('input[type=number]')!.value).toBe('25000');
    const submit = () => root.querySelector('form')!.dispatchEvent(new Event('submit'));
    submit();
    await fixture.whenStable();
    expect(root.textContent).toContain('indiquez le numéro à débiter');
    const phone = root.querySelector<HTMLInputElement>('input[type=tel]')!;
    phone.value = '699112233'; phone.dispatchEvent(new Event('input'));
    submit(); submit();
    const start = http.expectOne(`${base}/tuition-fees/f/online-payments`);
    expect(start.request.body).toEqual({ amount: 25000, methodCode: 'ORANGE_MONEY', phone: '699112233' });
    start.flush(payment);
    expect(openPage).toHaveBeenCalledOnceWith('https://pay.example/p', '/parent/children/c?academicYearId=y&tab=fees');
    http.verify();
  });

  it('propose de reprendre le paiement en attente au lieu d’en ouvrir un second', async () => {
    const { fixture, http, root } = await setup([], undefined, true);
    http.expectOne(`${base}/tuition-fees/f/online-payment-options`).flush({ ...options, pending: payment });
    await fixture.whenStable();
    expect(root.textContent).toContain('déjà en attente');
    expect(root.querySelector('form')).toBeNull();
  });

  it('vérifie un paiement en attente et signale son aboutissement une seule fois', async () => {
    const { fixture, http, recorded, root } = await setup([payment]);
    http.expectOne(`${base}/online-payments/p`).flush({ ...payment, status: 'RECORDED', paymentId: 'r' });
    await fixture.whenStable();
    expect(root.textContent).toContain('Payé');
    expect(recorded).toHaveBeenCalledTimes(1);
    http.verify();
  });

  it('affiche l’état réel quand le paiement a abouti avant l’annulation', async () => {
    const { fixture, http, recorded, root } = await setup([payment]);
    http.expectOne(`${base}/online-payments/p`).flush(payment);
    await fixture.whenStable();
    spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.callFake((_message, accept) => accept());
    [...root.querySelectorAll('button')].find(button => button.textContent === 'Annuler')!.click();
    http.expectOne({ method: 'DELETE', url: `${base}/online-payments/p` }).flush({ ...payment, status: 'RECORDED' });
    await fixture.whenStable();
    expect(root.textContent).toContain('Payé');
    expect(recorded).toHaveBeenCalledTimes(1);
  });

  it('laisse le suivi sans action à un compte qui ne peut pas payer', async () => {
    const { root } = await setup([{ ...payment, status: 'TO_REVIEW' }], ['can_guardian_read_children']);
    expect(root.textContent).toContain('à vérifier par l’école');
    expect(root.querySelector('button')).toBeNull();
  });
});
