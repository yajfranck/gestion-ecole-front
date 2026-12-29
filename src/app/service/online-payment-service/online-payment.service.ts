import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { GuardianOnlinePayment, ONLINE_PAYMENT_ERRORS, OnlinePaymentOptions, OnlinePaymentRequest, OnlinePaymentSettings, OnlinePaymentStatus, StaffOnlinePayment } from '../../models/online-payment/online-payment.model';
import { apiError, apiErrorCode } from '../../shared/api-error';

export interface ChildScope { establishmentId: string; studentId: string; academicYearId: string }

export function onlinePaymentError(error: unknown): string {
  return ONLINE_PAYMENT_ERRORS[apiErrorCode(error) ?? ''] ?? apiError(error);
}

@Injectable({ providedIn: 'root' })
export class OnlinePaymentService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/establishments`;

  options(scope: ChildScope, chargeId: string): Observable<OnlinePaymentOptions> { return this.http.get<OnlinePaymentOptions>(`${this.child(scope)}/tuition-fees/${chargeId}/online-payment-options`); }
  start(scope: ChildScope, chargeId: string, request: OnlinePaymentRequest): Observable<GuardianOnlinePayment> { return this.http.post<GuardianOnlinePayment>(`${this.child(scope)}/tuition-fees/${chargeId}/online-payments`, request); }
  mine(scope: ChildScope): Observable<GuardianOnlinePayment[]> { return this.http.get<GuardianOnlinePayment[]>(`${this.child(scope)}/online-payments`); }
  /** Le serveur vérifie l'état auprès de l'opérateur ; `mine` ne le fait pas. */
  refresh(scope: ChildScope, id: string): Observable<GuardianOnlinePayment> { return this.http.get<GuardianOnlinePayment>(`${this.child(scope)}/online-payments/${id}`); }
  cancel(scope: ChildScope, id: string): Observable<GuardianOnlinePayment> { return this.http.delete<GuardianOnlinePayment>(`${this.child(scope)}/online-payments/${id}`); }

  settings(establishmentId: string): Observable<OnlinePaymentSettings> { return this.http.get<OnlinePaymentSettings>(`${this.api}/${establishmentId}/online-payment-settings`); }
  saveKey(establishmentId: string, publicKey: string): Observable<OnlinePaymentSettings> { return this.http.put<OnlinePaymentSettings>(`${this.api}/${establishmentId}/online-payment-settings`, { publicKey }); }
  removeKey(establishmentId: string): Observable<void> { return this.http.delete<void>(`${this.api}/${establishmentId}/online-payment-settings`); }
  list(establishmentId: string, status: OnlinePaymentStatus | ''): Observable<StaffOnlinePayment[]> { return this.http.get<StaffOnlinePayment[]>(`${this.api}/${establishmentId}/online-payments`, { params: status ? { status } : {} }); }
  retry(establishmentId: string, id: string): Observable<StaffOnlinePayment> { return this.http.post<StaffOnlinePayment>(`${this.api}/${establishmentId}/online-payments/${id}/retry`, {}); }
  resolve(establishmentId: string, id: string, note: string): Observable<StaffOnlinePayment> { return this.http.post<StaffOnlinePayment>(`${this.api}/${establishmentId}/online-payments/${id}/resolution`, { note }); }

  private child(scope: ChildScope): string { return `${this.api}/${scope.establishmentId}/guardians/me/children/${scope.studentId}/school-years/${scope.academicYearId}`; }
}
