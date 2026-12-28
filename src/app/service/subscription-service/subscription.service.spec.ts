import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { SubscriptionService } from './subscription.service';

describe('SubscriptionService', () => {
  const admin = `${environment.apiUrl}/admin`;
  let service: SubscriptionService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SubscriptionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('gère les abonnements sur les routes de la plateforme', () => {
    service.list('PAST_DUE', 1).subscribe();
    http.expectOne(`${admin}/subscriptions?status=PAST_DUE&page=1&size=10`);
    service.transition('sub', 'suspend', 'Impayé').subscribe();
    expect(http.expectOne(`${admin}/subscriptions/sub/suspend`).request.body).toEqual({ reason: 'Impayé' });
    service.invoices('sub').subscribe();
    expect(http.expectOne(`${admin}/subscriptions/sub/invoices`).request.method).toBe('GET');
    service.issueInvoice('sub').subscribe();
    expect(http.expectOne(`${admin}/subscriptions/sub/invoices`).request.method).toBe('POST');
    service.events('sub').subscribe();
    http.expectOne(`${admin}/subscriptions/sub/events`);
  });

  it('enregistre et annule un paiement avec son motif', () => {
    service.recordPayment('inv', { amount: 50000, method: 'MOBILE_MONEY', paidOn: '2026-12-24' }, 'cle-1').subscribe();
    const payment = http.expectOne(`${admin}/invoices/inv/payments`).request;
    expect(payment.headers.get('Idempotency-Key')).toBe('cle-1');
    expect(payment.body).toEqual({ amount: 50000, method: 'MOBILE_MONEY', paidOn: '2026-12-24' });
    service.reversePayment('pay', 'Erreur').subscribe();
    expect(http.expectOne(`${admin}/payments/pay/reversal`).request.body).toEqual({ reason: 'Erreur' });
    service.cancelInvoice('inv', 'Doublon').subscribe();
    http.expectOne(`${admin}/invoices/inv/cancel`);
  });

  it('remplace les trois limites, nul pour illimité', () => {
    const quotas = { maxActiveStudents: 300, maxStaff: null, maxCampuses: 0 };
    service.updateQuotas('sub', quotas).subscribe();
    const request = http.expectOne(`${admin}/subscriptions/sub/quotas`).request;
    expect([request.method, request.body]).toEqual(['PUT', quotas]);
  });

  it('lit l’abonnement de l’école sur sa propre route', () => {
    service.forEstablishment('school').subscribe();
    expect(http.expectOne(`${environment.apiUrl}/establishments/school/subscription`).request.method).toBe('GET');
  });
});
