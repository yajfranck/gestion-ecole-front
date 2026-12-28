import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { SAAS_PAYMENT_METHOD_LABELS, SaasInvoice, SaasPaymentMethod } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { PaymentOperation } from '../../../shared/payment-operation';
import { apiError } from '../../../shared/api-error';
import { isPastOrPresentDate, localDateKey } from '../../../shared/date-range';
import { currencyUnit, formatMoney, validTuitionAmount } from '../../../shared/tuition';

/** Paiement reçu de l'école pour une facture d'abonnement, saisi par la plateforme. */
@Component({
  selector: 'app-saas-payment-form',
  imports: [FormsModule],
  templateUrl: './saas-payment-form.component.html',
  styleUrl: './saas-payment-form.component.css'
})
export class SaasPaymentFormComponent {
  private readonly api = inject(SubscriptionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly invoice = input.required<SaasInvoice>();
  readonly recorded = output<SaasInvoice>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly methods = Object.entries(SAAS_PAYMENT_METHOD_LABELS) as [SaasPaymentMethod, string][];
  protected readonly today = localDateKey();
  protected readonly unit = computed(() => currencyUnit(this.invoice().currency));
  protected readonly balance = computed(() => formatMoney(this.invoice().balance, this.invoice().currency));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly operation = new PaymentOperation();
  protected amount: number | null = null;
  protected method: SaasPaymentMethod | '' = '';
  protected reference = '';
  protected paidOn = this.today;

  constructor() {
    effect(() => { const invoice = this.invoice(); untracked(() => { this.amount = invoice.balance; }); });
  }

  protected save(): void {
    if (this.saving() || !this.access.hasPlatformPermission('can_saas_payment_record')) return;
    const amount = this.amount;
    if (amount === null || !validTuitionAmount(amount) || amount > this.invoice().balance) { this.error.set(`Le montant doit être positif et ne pas dépasser ${this.balance()}.`); return; }
    if (!this.method) { this.error.set('Choisissez un moyen de paiement.'); return; }
    if (!this.paidOn || !isPastOrPresentDate(this.paidOn)) { this.error.set('La date de paiement ne peut pas être dans le futur.'); return; }
    const reference = this.reference.trim();
    this.setSaving(true);
    this.error.set(null);
    const invoiceId = this.invoice().id;
    const request = { amount, method: this.method, paidOn: this.paidOn, ...(reference ? { reference } : {}) };
    this.api.recordPayment(invoiceId, request, this.operation.forRequest({ invoiceId, ...request })).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invoice => { this.operation.complete(); this.setSaving(false); this.recorded.emit(invoice); },
      error: (error: unknown) => { this.setSaving(false); this.error.set(apiError(error)); }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
