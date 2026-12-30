import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { Enrollment } from '../../models/enrollment/enrollment.model';
import type { CreatePaymentPlan, EnrollmentFinancialSelection, EnrollmentFinancePreview, FinancialCredit, FinancialEvent, InstallmentFilter, InstallmentView, PaymentBatch, PaymentBatchResult, PaymentNotification, PaymentPlan, PaymentReversal, ReminderSettings, ScheduleAdjustment, StudentFinancialSummary, StudentPaymentSchedule } from '../../models/payment-schedule/payment-schedule.model';

@Injectable({ providedIn: 'root' })
export class PaymentScheduleService {
  private readonly http = inject(HttpClient);
  private school(id: string): string { return `${environment.apiUrl}/establishments/${encodeURIComponent(id)}`; }
  private year(school: string, year: string): string { return `${this.school(school)}/school-years/${encodeURIComponent(year)}`; }
  private student(school: string, year: string, student: string): string { return `${this.year(school, year)}/students/${encodeURIComponent(student)}`; }
  private key(value: string): { headers: Record<string, string> } { return { headers: { 'Idempotency-Key': value } }; }
  plans(school: string): Observable<PaymentPlan[]> { return this.http.get<PaymentPlan[]>(`${this.school(school)}/payment-plans`); }
  createPlan(school: string, request: CreatePaymentPlan): Observable<PaymentPlan> { return this.http.post<PaymentPlan>(`${this.school(school)}/payment-plans`, request); }
  disablePlan(school: string, plan: string): Observable<void> { return this.http.delete<void>(`${this.school(school)}/payment-plans/${encodeURIComponent(plan)}`); }
  /** `student` vide : élève pas encore enregistré. */
  preview(school: string, year: string, student: string, schoolClass: string, selections: readonly EnrollmentFinancialSelection[]): Observable<EnrollmentFinancePreview> {
    return this.http.post<EnrollmentFinancePreview>(`${this.year(school, year)}/enrollment-finance/preview`, { ...(student ? { studentId: student } : {}), schoolClassId: schoolClass, financialSelections: selections });
  }
  installments(school: string, year: string, filter: InstallmentFilter): Observable<InstallmentView[]> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(filter)) if (value !== undefined && value !== '') params = params.set(name, String(value));
    return this.http.get<InstallmentView[]>(`${this.year(school, year)}/payment-installments`, { params });
  }
  summary(school: string, year: string, student: string): Observable<StudentFinancialSummary> { return this.http.get<StudentFinancialSummary>(`${this.student(school, year, student)}/financial-summary`); }
  batch(school: string, year: string, student: string, request: PaymentBatch, key: string): Observable<PaymentBatchResult> {
    return this.http.post<PaymentBatchResult>(`${this.student(school, year, student)}/payment-batches`, request, this.key(key));
  }
  adjust(school: string, year: string, student: string, charge: string, request: ScheduleAdjustment, key: string): Observable<StudentPaymentSchedule> {
    return this.http.post<StudentPaymentSchedule>(`${this.student(school, year, student)}/payment-schedules/${encodeURIComponent(charge)}/adjustments`, request, this.key(key));
  }
  reverse(school: string, year: string, payment: string, amount: number, kind: 'REFUND' | 'VOID', reason: string, key: string): Observable<PaymentReversal> {
    return this.http.post<{ reversal: PaymentReversal }>(`${this.year(school, year)}/payments/${encodeURIComponent(payment)}/reversals`, { amount, kind, reason }, this.key(key)).pipe(map(result => result.reversal));
  }
  events(school: string, year: string, student: string, charge: string): Observable<FinancialEvent[]> {
    return this.http.get<{ events: FinancialEvent[] }>(`${this.student(school, year, student)}/payment-schedules/${encodeURIComponent(charge)}/events`).pipe(map(result => result.events));
  }
  settings(school: string): Observable<ReminderSettings> { return this.http.get<{ settings: ReminderSettings }>(`${this.school(school)}/payment-reminder-settings`).pipe(map(result => result.settings)); }
  saveSettings(school: string, settings: ReminderSettings): Observable<ReminderSettings> { return this.http.put<{ settings: ReminderSettings }>(`${this.school(school)}/payment-reminder-settings`, settings).pipe(map(result => result.settings)); }
  /** Sans total : une page incomplète est la dernière. Le tableau est accepté seul ou sous `notifications`. */
  /** `studentId` limite la liste à un enfant. */
  guardianNotifications(page: number, size: number, studentId?: string): Observable<PaymentNotification[]> {
    return this.http.get<PaymentNotification[] | { notifications: PaymentNotification[] }>(`${environment.apiUrl}/guardian/payment-notifications`, { params: { page, size, ...(studentId ? { studentId } : {}) } })
      .pipe(map(result => Array.isArray(result) ? result : result.notifications));
  }
  notifications(school: string, page = 0, size = 50): Observable<PaymentNotification[]> { return this.http.get<{ notifications: PaymentNotification[] }>(`${this.school(school)}/payment-notifications`, { params: { page, size } }).pipe(map(result => result.notifications)); }
  refundCredit(school: string, student: string, currency: string, amount: number, reason: string, key: string): Observable<FinancialCredit> {
    return this.http.post<{ credit: FinancialCredit }>(`${this.school(school)}/students/${encodeURIComponent(student)}/credit-refunds`, { currency, amount, reason }, this.key(key)).pipe(map(result => result.credit));
  }
  cancelEnrollment(school: string, year: string, enrollment: string, reason: string, key: string): Observable<Enrollment> {
    return this.http.post<{ enrollment: Enrollment }>(`${this.year(school, year)}/enrollments/${encodeURIComponent(enrollment)}/cancellation`, { reason }, this.key(key)).pipe(map(result => result.enrollment));
  }
}
