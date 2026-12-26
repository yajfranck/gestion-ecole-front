import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, map, Observable, Subscription as RxSubscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { BILLING_PERIOD_LABELS, SaasInvoice, SaasPayment, Subscription, SUBSCRIPTION_STATUS_LABELS, SubscriptionEvent, subscriptionTone } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { formatMoney } from '../../../shared/tuition';
import { SaasInvoiceListComponent } from '../saas-invoice-list/saas-invoice-list.component';
import { SaasPaymentFormComponent } from '../saas-payment-form/saas-payment-form.component';
import { SubscriptionQuotaFormComponent } from '../subscription-quota-form/subscription-quota-form.component';
import { SubscriptionReasonFormComponent } from '../subscription-reason-form/subscription-reason-form.component';
import { SubscriptionUsageComponent } from '../subscription-usage/subscription-usage.component';

interface ReasonRequest {
  title: string;
  explanation: string;
  action: string;
  success: string;
  run: (reason: string) => Observable<unknown>;
}

const EVENT_LABELS: Readonly<Record<string, string>> = {
  CREATED: 'Abonnement créé', SUSPENDED: 'Suspension', REACTIVATED: 'Réactivation', CANCELLED: 'Résiliation',
  STATUS_CHANGED: 'Changement d’état', INVOICE_ISSUED: 'Facture émise', INVOICE_CANCELLED: 'Facture annulée',
  PAYMENT_RECORDED: 'Paiement enregistré', PAYMENT_REVERSED: 'Paiement annulé',
  QUOTAS_UPDATED: 'Limites modifiées', LICENSE_OPENED: 'Accès ouvert', LICENSE_CLOSED: 'Accès fermé'
};

/** Suivi d'un abonnement par la plateforme : quotas, factures, paiements et historique. */
@Component({
  selector: 'app-subscription-detail',
  imports: [DatePipe, MoneyPipe, DialogComponent, SaasInvoiceListComponent, SaasPaymentFormComponent, SubscriptionQuotaFormComponent, SubscriptionReasonFormComponent, SubscriptionUsageComponent],
  templateUrl: './subscription-detail.component.html',
  styleUrl: './subscription-detail.component.css'
})
export class SubscriptionDetailComponent {
  private readonly api = inject(SubscriptionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly subscription = input.required<Subscription>();
  /** L'état ou le solde a pu changer : la liste relit l'abonnement. */
  readonly changed = output<void>();
  readonly closed = output<void>();

  private readonly id = computed(() => this.subscription().id);
  protected readonly invoices = signal<SaasInvoice[] | null>(null);
  protected readonly events = signal<SubscriptionEvent[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  private readonly toast = inject(ToastService);
  protected readonly editingQuotas = signal(false);
  protected readonly paying = signal<SaasInvoice | null>(null);
  protected readonly reason = signal<ReasonRequest | null>(null);
  protected readonly reasonError = signal<string | null>(null);
  protected readonly statuses = SUBSCRIPTION_STATUS_LABELS;
  protected readonly periods = BILLING_PERIOD_LABELS;
  protected readonly tone = subscriptionTone;
  protected readonly canUpdate = computed(() => this.access.hasPlatformPermission('can_subscription_update'));
  protected readonly canInvoice = computed(() => this.access.hasPlatformPermission('can_saas_invoice_create'));
  protected readonly canPay = computed(() => this.access.hasPlatformPermission('can_saas_payment_record'));
  protected readonly terminated = computed(() => ['CANCELLED', 'EXPIRED'].includes(this.subscription().status));
  private request: RxSubscription | null = null;

  constructor() {
    effect(() => {
      this.id();
      untracked(() => { this.invoices.set(null); this.events.set(null); this.paying.set(null); this.reason.set(null); this.editingQuotas.set(false); this.load(); });
    });
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = forkJoin({ invoices: this.api.invoices(this.id()), events: this.api.events(this.id()) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ invoices, events }) => { this.invoices.set(invoices); this.events.set(events); this.loading.set(false); },
      error: (error: unknown) => { this.loadError.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected eventLabel(event: SubscriptionEvent): string { return EVENT_LABELS[event.action] ?? event.action; }

  /** Le serveur note l'offre et les actions automatiques en anglais. */
  protected eventDetails(event: SubscriptionEvent): string { return event.details?.replace(/^Offer /, 'Offre ') ?? ''; }
  protected eventActor(event: SubscriptionEvent): string { return !event.actor || event.actor === 'SYSTEM' ? 'Automatique' : event.actor; }

  protected askTransition(action: 'suspend' | 'reactivate' | 'cancel'): void {
    if (!this.canUpdate()) return;
    const { id, establishmentName } = this.subscription();
    const text = {
      suspend: { title: 'Suspendre l’abonnement', explanation: `${establishmentName} passera en lecture seule : ses données resteront consultables, sans modification possible.`, action: 'Suspendre', success: 'Abonnement suspendu.' },
      reactivate: { title: 'Réactiver l’abonnement', explanation: `${establishmentName} pourra de nouveau modifier ses données.`, action: 'Réactiver', success: 'Abonnement réactivé.' },
      cancel: { title: 'Résilier l’abonnement', explanation: `La résiliation de ${establishmentName} est définitive : l’école passera en lecture seule. Il faudra créer un nouvel abonnement pour rouvrir l’accès.`, action: 'Résilier', success: 'Abonnement résilié.' }
    }[action];
    this.ask({ ...text, run: reason => this.api.transition(id, action, reason) });
  }

  protected askCancelInvoice(invoice: SaasInvoice): void {
    if (!this.canInvoice()) return;
    this.ask({ title: 'Annuler la facture', explanation: `La facture ${invoice.number} de ${formatMoney(invoice.amount, invoice.currency)} ne sera plus due.`, action: 'Annuler la facture', success: 'Facture annulée.', run: reason => this.api.cancelInvoice(invoice.id, reason) });
  }

  protected askReversal({ invoice, payment }: { invoice: SaasInvoice; payment: SaasPayment }): void {
    if (!this.canPay()) return;
    this.ask({ title: 'Annuler le paiement', explanation: `Le paiement de ${formatMoney(payment.amount, invoice.currency)} sera annulé et la somme redeviendra due sur la facture ${invoice.number}. Le paiement reste visible dans l’historique.`, action: 'Annuler le paiement', success: 'Paiement annulé.', run: reason => this.api.reversePayment(payment.id, reason) });
  }

  protected confirmReason(reason: string): void {
    const request = this.reason();
    if (!request || this.busy()) return;
    this.busy.set(true);
    this.reasonError.set(null);
    request.run(reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.reason.set(null); this.done(request.success); },
      error: (error: unknown) => { this.busy.set(false); this.reasonError.set(apiError(error)); }
    });
  }

  protected issueInvoice(): void {
    if (this.busy() || !this.canInvoice()) return;
    this.confirmation.confirm('Émettre la facture de la période suivante ?', () => {
      this.busy.set(true);
      this.api.issueInvoice(this.id()).pipe(map(invoice => `Facture ${invoice.number} émise.`), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: message => { this.busy.set(false); this.done(message); },
        error: (error: unknown) => {
          this.busy.set(false);
          this.toast.error(apiError(error));
        }
      });
    }, 'Facturer la période suivante');
  }

  protected onQuotasSaved(): void {
    this.editingQuotas.set(false);
    this.done('Limites modifiées.');
  }

  protected onPaid(): void {
    this.paying.set(null);
    this.done('Paiement enregistré.');
  }

  private ask(request: ReasonRequest): void {
    if (this.busy()) return;
    this.reasonError.set(null);
    this.reason.set(request);
  }

  private done(message: string): void {
    this.toast.success(message);
    this.load();
    this.changed.emit();
  }
}
