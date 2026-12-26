import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { INVOICE_STATUS_LABELS, InvoiceStatus, SAAS_PAYMENT_METHOD_LABELS, SaasInvoice, SaasPayment } from '../../../models/subscription/subscription.model';
import { MoneyPipe } from '../../../shared/money/money.pipe';

/** Factures de l'abonnement au logiciel, avec leurs paiements. Sans droit de gestion, lecture seule. */
@Component({
  selector: 'app-saas-invoice-list',
  imports: [DatePipe, MoneyPipe],
  templateUrl: './saas-invoice-list.component.html',
  styleUrl: './saas-invoice-list.component.css'
})
export class SaasInvoiceListComponent {
  readonly invoices = input.required<readonly SaasInvoice[]>();
  readonly canPay = input(false);
  readonly canCancel = input(false);
  readonly disabled = input(false);
  readonly pay = output<SaasInvoice>();
  readonly cancelInvoice = output<SaasInvoice>();
  readonly reverse = output<{ invoice: SaasInvoice; payment: SaasPayment }>();
  protected readonly labels = INVOICE_STATUS_LABELS;
  protected readonly methods = SAAS_PAYMENT_METHOD_LABELS;
  protected readonly tones: Readonly<Record<InvoiceStatus, string>> = { ISSUED: 'status-warning', PARTIALLY_PAID: 'status-info', PAID: 'status-success', CANCELLED: 'status-neutral' };

  /** Une facture payée, même partiellement, ne s'annule pas. */
  protected cancellable(invoice: SaasInvoice): boolean {
    return this.canCancel() && invoice.status === 'ISSUED' && !invoice.paidAmount;
  }

  protected payable(invoice: SaasInvoice): boolean {
    return this.canPay() && invoice.status !== 'CANCELLED' && invoice.balance > 0;
  }
}
