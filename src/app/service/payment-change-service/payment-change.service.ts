import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SILENT_FORBIDDEN } from '../../core/permission.interceptor';
import { DEFAULT_PAGE_SIZE, type Page } from '../../models/page/page.model';
import type { PaymentChange, PaymentChangeSettings, PaymentChangeSettingsRequest, PaymentChangeStatus, PaymentPlanChangeRequest } from '../../models/payment-change/payment-change.model';
import type { ScheduleAdjustment } from '../../models/payment-schedule/payment-schedule.model';
import type { CollectFeeRequest } from '../../models/tuition/fee-collection.model';

/** Demandes d'opérations financières de la caisse et leur double validation. */
@Injectable({ providedIn: 'root' })
export class PaymentChangeService {
  private readonly http = inject(HttpClient);
  private url(school: string, ...path: string[]): string {
    return [`${environment.apiUrl}/establishments/${encodeURIComponent(school)}/payment-changes`, ...path.map(encodeURIComponent)].join('/');
  }
  private request(url: string, body: unknown, key: string): Observable<PaymentChange> {
    return this.http.post<PaymentChange>(url, body, { headers: { 'Idempotency-Key': key } });
  }
  search(school: string, status: PaymentChangeStatus | '', page: number): Observable<Page<PaymentChange>> {
    return this.http.get<Page<PaymentChange>>(this.url(school), { params: { page, size: DEFAULT_PAGE_SIZE, ...(status ? { status } : {}) } });
  }
  /** Demandes que l'utilisateur peut traiter ; lecture d'arrière-plan, sans message en cas de refus. */
  pendingCount(school: string): Observable<number> {
    return this.http.get<{ count: number }>(this.url(school, 'pending-count'), { context: new HttpContext().set(SILENT_FORBIDDEN, true) }).pipe(map(result => result.count));
  }
  requestPlan(school: string, request: PaymentPlanChangeRequest, key: string): Observable<PaymentChange> {
    return this.request(this.url(school, 'payment-plans'), request, key);
  }
  requestCollection(school: string, year: string, request: CollectFeeRequest, key: string): Observable<PaymentChange> {
    return this.request(this.url(school, 'school-years', year, 'fee-collections'), request, key);
  }
  requestAdjustment(school: string, year: string, student: string, charge: string, request: ScheduleAdjustment, key: string): Observable<PaymentChange> {
    return this.request(this.url(school, 'school-years', year, 'students', student, 'payment-schedules', charge, 'adjustments'), request, key);
  }
  requestReversal(school: string, year: string, payment: string, amount: number, kind: 'REFUND' | 'VOID', reason: string, key: string): Observable<PaymentChange> {
    return this.request(this.url(school, 'school-years', year, 'payments', payment, 'reversals'), { amount, kind, reason }, key);
  }
  requestCreditRefund(school: string, student: string, currency: string, amount: number, reason: string, key: string): Observable<PaymentChange> {
    return this.request(this.url(school, 'students', student, 'credit-refunds'), { currency, amount, reason }, key);
  }
  approve(school: string, change: string): Observable<PaymentChange> {
    return this.http.post<PaymentChange>(this.url(school, change, 'approval'), { comment: null });
  }
  reject(school: string, change: string, comment: string): Observable<PaymentChange> {
    return this.http.post<PaymentChange>(this.url(school, change, 'rejection'), { comment });
  }
  settings(school: string): Observable<PaymentChangeSettings> { return this.http.get<PaymentChangeSettings>(this.url(school, 'settings')); }
  saveSettings(school: string, request: PaymentChangeSettingsRequest): Observable<PaymentChangeSettings> {
    return this.http.put<PaymentChangeSettings>(this.url(school, 'settings'), request);
  }
}
