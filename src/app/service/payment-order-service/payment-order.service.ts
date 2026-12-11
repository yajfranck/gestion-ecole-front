import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { PaymentOrderConfiguration } from '../../models/tuition/payment-order.model';

@Injectable({ providedIn: 'root' })
export class PaymentOrderService {
  private readonly http = inject(HttpClient);
  private url(school: string): string { return `${environment.apiUrl}/establishments/${school}/tuition-fee-types/payment-order`; }
  get(school: string): Observable<PaymentOrderConfiguration> { return this.http.get<PaymentOrderConfiguration>(this.url(school)); }
  save(school: string, configuration: PaymentOrderConfiguration): Observable<PaymentOrderConfiguration> { return this.http.put<PaymentOrderConfiguration>(this.url(school), {enabled: configuration.enabled, mode: configuration.mode, version: configuration.version, feeTypes: configuration.feeTypes.map(({feeTypeId, blocking}) => ({feeTypeId, blocking}))}); }
}
