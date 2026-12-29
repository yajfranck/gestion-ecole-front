import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApplyTuitionFeeResponse,
  CreateTuitionFeeTypeRequest,
  CreateTuitionFeeRequest,
  FeeCreationResponse,
  OutstandingChargesPage,
  OutstandingChargesQuery,
  PaymentHistoryPage,
  PaymentHistoryQuery,
  PaymentMethodInput,
  PaymentReceipt,
  RenamePaymentMethodRequest,
  RenameTuitionFeeTypeRequest,
  RecordTuitionPaymentRequest,
  StudentFeeCharge,
  TuitionFee,
  TuitionFeeType,
  TuitionPayment,
  TuitionPaymentMethod
} from '../../models/tuition/tuition.model';

@Injectable({ providedIn: 'root' })
export class TuitionService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getPaymentMethods(establishmentId: string): Observable<TuitionPaymentMethod[]> {
    return this.http.get<TuitionPaymentMethod[]>(
      `${this.apiUrl}/establishments/${establishmentId}/payment-methods`
    );
  }

  replacePaymentMethods(establishmentId: string, methods: PaymentMethodInput[]): Observable<TuitionPaymentMethod[]> {
    return this.http.put<TuitionPaymentMethod[]>(
      `${this.apiUrl}/establishments/${establishmentId}/payment-methods`,
      { methods }
    );
  }

  renamePaymentMethod(
    establishmentId: string,
    code: string,
    request: RenamePaymentMethodRequest
  ): Observable<TuitionPaymentMethod> {
    return this.http.patch<TuitionPaymentMethod>(
      `${this.apiUrl}/establishments/${establishmentId}/payment-methods/${encodeURIComponent(code)}`,
      request
    );
  }

  deactivatePaymentMethod(establishmentId: string, code: string): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/establishments/${establishmentId}/payment-methods/${encodeURIComponent(code)}`
    );
  }

  getTuitionFeeTypes(establishmentId: string): Observable<TuitionFeeType[]> {
    return this.http.get<TuitionFeeType[]>(
      `${this.apiUrl}/establishments/${establishmentId}/tuition-fee-types`
    );
  }

  createTuitionFeeType(
    establishmentId: string,
    request: CreateTuitionFeeTypeRequest
  ): Observable<TuitionFeeType> {
    return this.http.post<TuitionFeeType>(
      `${this.apiUrl}/establishments/${establishmentId}/tuition-fee-types`,
      request
    );
  }

  renameTuitionFeeType(
    establishmentId: string,
    feeTypeId: string,
    request: RenameTuitionFeeTypeRequest
  ): Observable<TuitionFeeType> {
    return this.http.patch<TuitionFeeType>(
      `${this.apiUrl}/establishments/${establishmentId}/tuition-fee-types/${feeTypeId}`,
      request
    );
  }

  /** Exige, ou non, ce type de frais soldé pour délivrer le certificat de scolarité. */
  requireFeeTypeForCertificate(establishmentId: string, feeTypeId: string, required: boolean): Observable<TuitionFeeType> {
    return this.http.put<TuitionFeeType>(
      `${this.apiUrl}/establishments/${establishmentId}/tuition-fee-types/${feeTypeId}/certificate-requirement`, { required }
    );
  }

  deactivateTuitionFeeType(establishmentId: string, feeTypeId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/establishments/${establishmentId}/tuition-fee-types/${feeTypeId}`
    );
  }

  getTuitionFees(establishmentId: string, academicYearId: string): Observable<TuitionFee[]> {
    return this.http.get<TuitionFee[]>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/tuition-fees`
    );
  }

  createTuitionFee(
    establishmentId: string,
    academicYearId: string,
    request: CreateTuitionFeeRequest
  ): Observable<FeeCreationResponse> {
    return this.http.post<FeeCreationResponse>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/tuition-fees`,
      request
    );
  }

  applyTuitionFee(establishmentId: string, academicYearId: string, feeId: string, deferralApprovalReason = ''): Observable<ApplyTuitionFeeResponse> {
    return this.http.post<ApplyTuitionFeeResponse>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/tuition-fees/${feeId}/apply`,
      deferralApprovalReason ? { deferralApprovalReason } : {}
    );
  }

  /** Ajoute des classes à un frais de classes ; leurs élèves inscrits sont facturés aussitôt. */
  addTuitionFeeClasses(establishmentId: string, academicYearId: string, feeId: string, schoolClassIds: string[], deferralApprovalReason = ''): Observable<FeeCreationResponse> {
    return this.http.post<FeeCreationResponse>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/tuition-fees/${feeId}/classes`,
      { schoolClassIds, ...(deferralApprovalReason ? { deferralApprovalReason } : {}) }
    );
  }

  /** Créances impayées, filtrées, triées et paginées par le serveur (100 lignes au plus). */
  getOutstandingCharges(establishmentId: string, academicYearId: string, query: OutstandingChargesQuery = {}): Observable<OutstandingChargesPage> {
    let params = new HttpParams().set('page', query.page ?? 0).set('size', query.size ?? DEFAULT_PAGE_SIZE);
    const search = query.search?.trim().slice(0, 100);
    if (search) params = params.set('search', search);
    if (query.dueStatus) params = params.set('dueStatus', query.dueStatus);
    if (query.schoolClassId) params = params.set('schoolClassId', query.schoolClassId);
    if (query.feeTypeId) params = params.set('feeTypeId', query.feeTypeId);
    return this.http.get<OutstandingChargesPage>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/tuition-fees/outstanding`,
      { params }
    );
  }

  /** Paiements de l'année, du plus récent au plus ancien, filtrés et paginés par le serveur. */
  getPayments(establishmentId: string, academicYearId: string, query: PaymentHistoryQuery = {}, page = 0): Observable<PaymentHistoryPage> {
    let params = new HttpParams().set('page', page).set('size', DEFAULT_PAGE_SIZE);
    const search = query.search?.trim().slice(0, 100);
    if (search) params = params.set('search', search);
    for (const key of ['schoolClassId', 'feeTypeId', 'from', 'to'] as const) {
      const value = query[key];
      if (value) params = params.set(key, value);
    }
    return this.http.get<PaymentHistoryPage>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/payments`, { params }
    );
  }

  getStudentCharges(establishmentId: string, academicYearId: string, studentId: string): Observable<StudentFeeCharge[]> {
    return this.http.get<StudentFeeCharge[]>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/students/${studentId}/tuition-fees`
    );
  }

  recordPayment(
    establishmentId: string,
    academicYearId: string,
    studentId: string,
    chargeId: string,
    request: RecordTuitionPaymentRequest
  ): Observable<TuitionPayment> {
    return this.http.post<TuitionPayment>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/students/${studentId}/tuition-fees/${chargeId}/payments`,
      request
    );
  }

  downloadReceipt(establishmentId: string, academicYearId: string, paymentId: string): Observable<Blob> {
    return this.http.get(
      `${this.apiUrl}/establishments/${encodeURIComponent(establishmentId)}/school-years/${encodeURIComponent(academicYearId)}/payments/${encodeURIComponent(paymentId)}/receipt/pdf`,
      { responseType: 'blob' }
    );
  }

  getReceipt(establishmentId: string, academicYearId: string, paymentId: string): Observable<PaymentReceipt> {
    return this.http.get<PaymentReceipt>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/payments/${paymentId}/receipt`
    );
  }
}