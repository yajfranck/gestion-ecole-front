import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { SILENT_FORBIDDEN } from '../../core/permission.interceptor';
import { Page } from '../../models/page/page.model';
import {
  CreateSubscriptionRequest, RecordSaasPaymentRequest, SaasInvoice, SchoolSubscription,
  Subscription, SubscriptionEvent, SubscriptionQuotas, SubscriptionStatus
} from '../../models/subscription/subscription.model';

/** Abonnements au logiciel. Aucun appel n'est partagé avec les frais scolaires. */
@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly admin = `${environment.apiUrl}/admin`;

  list(status: SubscriptionStatus | '', page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<Subscription>>(`${this.admin}/subscriptions`, { params: { ...(status ? { status } : {}), page, size } });
  }

  create(establishmentId: string, request: CreateSubscriptionRequest) {
    return this.http.post<Subscription>(`${this.admin}/establishments/${establishmentId}/subscriptions`, request);
  }

  transition(id: string, action: 'suspend' | 'reactivate' | 'cancel', reason: string) {
    return this.http.post<Subscription>(`${this.admin}/subscriptions/${id}/${action}`, { reason });
  }

  updateQuotas(id: string, quotas: SubscriptionQuotas) {
    return this.http.put<Subscription>(`${this.admin}/subscriptions/${id}/quotas`, quotas);
  }

  invoices(id: string) {
    return this.http.get<SaasInvoice[]>(`${this.admin}/subscriptions/${id}/invoices`);
  }

  events(id: string) {
    return this.http.get<SubscriptionEvent[]>(`${this.admin}/subscriptions/${id}/events`);
  }

  /** Émet la facture de la période suivante. */
  issueInvoice(id: string) {
    return this.http.post<SaasInvoice>(`${this.admin}/subscriptions/${id}/invoices`, null);
  }

  cancelInvoice(invoiceId: string, reason: string) {
    return this.http.post<SaasInvoice>(`${this.admin}/invoices/${invoiceId}/cancel`, { reason });
  }

  recordPayment(invoiceId: string, request: RecordSaasPaymentRequest, key: string) {
    return this.http.post<SaasInvoice>(`${this.admin}/invoices/${invoiceId}/payments`, request, { headers: { 'Idempotency-Key': key } });
  }

  reversePayment(paymentId: string, reason: string) {
    return this.http.post<SaasInvoice>(`${this.admin}/payments/${paymentId}/reversal`, { reason });
  }

  /** Abonnement de l'école connectée, en lecture seule. */
  forEstablishment(establishmentId: string) {
    return this.http.get<SchoolSubscription>(`${environment.apiUrl}/establishments/${establishmentId}/subscription`, { context: new HttpContext().set(SILENT_FORBIDDEN, true) });
  }
}
