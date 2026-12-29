import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, Observable } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ONLINE_PAYMENT_ISSUES, ONLINE_PAYMENT_TONES, OnlinePaymentSettings, OnlinePaymentStatus, STAFF_ONLINE_PAYMENT_LABELS, StaffOnlinePayment } from '../../../models/online-payment/online-payment.model';
import { onlinePaymentError, OnlinePaymentService } from '../../../service/online-payment-service/online-payment.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { MoneyPipe } from '../../../shared/money/money.pipe';

/** Compte Notch Pay de l'école et suivi des paiements faits par les parents. */
@Component({
  selector: 'app-online-payments',
  imports: [DatePipe, FormsModule, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './online-payments.component.html'
})
export class OnlinePaymentsComponent {
  private readonly api = inject(OnlinePaymentService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  /** Un reçu vient d'être créé : les soldes affichés sont périmés. */
  readonly recorded = output<void>();
  protected readonly labels = STAFF_ONLINE_PAYMENT_LABELS;
  protected readonly tones = ONLINE_PAYMENT_TONES;
  protected readonly issues = ONLINE_PAYMENT_ISSUES;
  protected readonly statuses = Object.entries(STAFF_ONLINE_PAYMENT_LABELS) as [OnlinePaymentStatus, string][];
  protected readonly canConfigure = computed(() => this.access.hasPermission('can_payment_method_update', this.establishmentId()));
  protected readonly canRead = computed(() => this.access.hasPermission('can_tuition_read', this.establishmentId()));
  protected readonly canRecord = computed(() => this.access.hasPermission('can_payment_record', this.establishmentId()));
  protected readonly settings = signal<OnlinePaymentSettings | null>(null);
  protected readonly settingsError = signal<string | null>(null);
  protected readonly items = signal<StaffOnlinePayment[] | null>(null);
  protected readonly listError = signal<string | null>(null);
  protected readonly status = signal<OnlinePaymentStatus | ''>('');
  protected readonly attempt = signal(0);
  protected readonly busy = signal(false);
  protected readonly resolving = signal<string | null>(null);
  protected publicKey = '';
  protected note = '';

  constructor() {
    effect(onCleanup => {
      const school = this.establishmentId();
      this.attempt();
      this.settings.set(null);
      if (!this.canConfigure()) return;
      const request = this.api.settings(school).subscribe({
        next: settings => { this.settings.set(settings); this.settingsError.set(null); },
        error: (error: unknown) => this.settingsError.set(onlinePaymentError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
    effect(onCleanup => {
      const school = this.establishmentId();
      const status = this.status();
      this.attempt();
      this.items.set(null);
      this.listError.set(null);
      if (!this.canRead()) return;
      const request = this.api.list(school, status).subscribe({
        next: items => this.items.set(items),
        error: (error: unknown) => this.listError.set(onlinePaymentError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected reload(): void { this.attempt.update(value => value + 1); }

  protected saveKey(): void {
    const key = this.publicKey.trim();
    if (!key) { this.settingsError.set('Collez la clé publique de votre compte Notch Pay.'); return; }
    this.run(this.api.saveKey(this.establishmentId(), key), this.settingsError, settings => {
      this.publicKey = '';
      this.settings.set(settings);
      this.toast.success('Paiement en ligne ouvert aux parents.');
    });
  }

  protected removeKey(): void {
    this.confirmation.confirm('Les parents ne pourront plus payer en ligne. Les paiements déjà ouverts restent vérifiés.', () =>
      this.run(this.api.removeKey(this.establishmentId()), this.settingsError, () => { this.toast.success('Paiement en ligne fermé.'); this.reload(); }), 'Fermer le paiement en ligne');
  }

  protected retry(item: StaffOnlinePayment): void {
    this.run(this.api.retry(this.establishmentId(), item.id), this.listError, updated => {
      if (updated.status === 'RECORDED') { this.toast.success('Reçu créé.'); this.recorded.emit(); }
      else this.toast.error(ONLINE_PAYMENT_ISSUES[updated.issue ?? ''] ?? 'Ce paiement reste à vérifier.');
      this.reload();
    });
  }

  protected openResolution(item: StaffOnlinePayment): void { this.note = ''; this.resolving.set(item.id); }

  protected resolve(item: StaffOnlinePayment): void {
    const note = this.note.trim();
    if (!note) { this.listError.set('Indiquez comment ce paiement a été traité.'); return; }
    this.run(this.api.resolve(this.establishmentId(), item.id, note), this.listError, () => { this.resolving.set(null); this.toast.success('Paiement classé.'); this.reload(); });
  }

  private run<T>(request: Observable<T>, error: { set(value: string | null): void }, done: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({ next: done, error: (failure: unknown) => error.set(onlinePaymentError(failure)) });
  }
}
