import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { CollectFeeRequest, FeeCollectionForm, FeeCollectionResult } from '../../models/tuition/fee-collection.model';

export interface CollectionFormFilter { readonly feeTypeId: string; readonly studentId?: string; readonly schoolClassId?: string; readonly paymentPlanId?: string }

@Injectable({ providedIn: 'root' })
export class FeeCollectionService {
  private readonly http = inject(HttpClient);
  private url(school: string, year: string): string {
    return `${environment.apiUrl}/establishments/${encodeURIComponent(school)}/school-years/${encodeURIComponent(year)}/fee-collections`;
  }
  form(school: string, year: string, filter: CollectionFormFilter): Observable<FeeCollectionForm> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(filter)) if (value) params = params.set(name, String(value));
    return this.http.get<FeeCollectionForm>(`${this.url(school, year)}/form`, { params });
  }
  collect(school: string, year: string, request: CollectFeeRequest, key: string): Observable<FeeCollectionResult> {
    return this.http.post<FeeCollectionResult>(this.url(school, year), request, { headers: { 'Idempotency-Key': key } });
  }
  /** Rend dus les frais configurés pour l'élève avant son inscription, sans encaisser ni doubler ceux déjà ouverts. */
  openCharges(school: string, year: string, studentId: string, schoolClassId?: string): Observable<{ chargesCreated: number }> {
    return this.http.post<{ chargesCreated: number }>(`${this.url(school, year)}/charges`, { studentId, ...(schoolClassId ? { schoolClassId } : {}) });
  }
}
