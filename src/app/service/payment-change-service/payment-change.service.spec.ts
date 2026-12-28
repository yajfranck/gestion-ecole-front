import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PaymentChangeService } from './payment-change.service';

describe('PaymentChangeService', () => {
  const base = `${environment.apiUrl}/establishments/school/payment-changes`;
  let api: PaymentChangeService, http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PaymentChangeService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('envoie chaque demande à sa route avec une clé d’idempotence', () => {
    const plan = { plan: { feeTypeId: 'type', name: 'M' } as never, reason: 'Motif' };
    api.requestPlan('school', plan, 'k').subscribe();
    api.requestCollection('school', 'year', { studentId: 'ada' } as never, 'k').subscribe();
    api.requestAdjustment('school', 'year', 'ada', 'charge', { kind: 'WAIVE', reason: 'Motif' }, 'k').subscribe();
    api.requestReversal('school', 'year', 'payment', 10, 'VOID', 'Motif', 'k').subscribe();
    api.requestCreditRefund('school', 'ada', 'XAF', 10, 'Motif', 'k').subscribe();
    const bodies: [string, unknown][] = [
      ['/payment-plans', plan], ['/school-years/year/fee-collections', { studentId: 'ada' }],
      ['/school-years/year/students/ada/payment-schedules/charge/adjustments', { kind: 'WAIVE', reason: 'Motif' }],
      ['/school-years/year/payments/payment/reversals', { amount: 10, kind: 'VOID', reason: 'Motif' }],
      ['/students/ada/credit-refunds', { currency: 'XAF', amount: 10, reason: 'Motif' }]];
    for (const [path, body] of bodies) {
      const call = http.expectOne({ method: 'POST', url: base + path });
      expect(call.request.headers.get('Idempotency-Key')).toBe('k');
      expect(call.request.body).toEqual(body);
    }
  });

  it('liste, traite et règle la double validation', () => {
    api.search('school', 'PENDING', 2).subscribe();
    expect(http.expectOne(request => request.url === base).request.params.toString()).toBe('page=2&size=10&status=PENDING');
    let count = 0; api.pendingCount('school').subscribe(value => count = value);
    http.expectOne({ method: 'GET', url: `${base}/pending-count` }).flush({ count: 3 }); expect(count).toBe(3);
    api.approve('school', 'change').subscribe(); http.expectOne({ method: 'POST', url: `${base}/change/approval` });
    api.reject('school', 'change', 'Non').subscribe(); expect(http.expectOne(`${base}/change/rejection`).request.body).toEqual({ comment: 'Non' });
    api.settings('school').subscribe(); http.expectOne({ method: 'GET', url: `${base}/settings` });
    api.saveSettings('school', { approvalRequired: false, delegateEmployeeId: null }).subscribe();
    expect(http.expectOne({ method: 'PUT', url: `${base}/settings` }).request.body).toEqual({ approvalRequired: false, delegateEmployeeId: null });
  });
});
