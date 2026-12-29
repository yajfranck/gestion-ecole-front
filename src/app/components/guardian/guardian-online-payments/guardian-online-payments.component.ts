import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { filter, finalize, forkJoin, interval } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { GuardianTuitionFee } from '../../../models/guardian/guardian-portal.model';
import { GUARDIAN_ONLINE_PAYMENT_LABELS, GuardianOnlinePayment, ONLINE_PAYMENT_TONES, OnlinePaymentOptions } from '../../../models/online-payment/online-payment.model';
import { onlinePaymentError, OnlinePaymentService } from '../../../service/online-payment-service/online-payment.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { OPEN_PAYMENT_PAGE } from '../../../shared/payment-return';

/** Le serveur n'interroge pas l'opérateur plus souvent. */
const REFRESH_MS = 6000;

/** Paiements Orange Money et MTN MoMo d'un enfant : suivi, et formulaire quand un frais est choisi. */
@Component({
  selector: 'app-guardian-online-payments',
  imports: [DatePipe, DialogComponent, FormsModule, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guardian-online-payments.component.html'
})
export class GuardianOnlinePaymentsComponent {
  private readonly api = inject(OnlinePaymentService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly openPage = inject(OPEN_PAYMENT_PAGE);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  /** Frais à payer ; ouvre le formulaire. */
  readonly fee = input<GuardianTuitionFee | null>(null);
  readonly closed = output<void>();
  /** Un paiement vient d'aboutir : les soldes affichés sont périmés. */
  readonly recorded = output<void>();
  protected readonly labels = GUARDIAN_ONLINE_PAYMENT_LABELS;
  protected readonly tones = ONLINE_PAYMENT_TONES;
  protected readonly items = signal<GuardianOnlinePayment[]>([]);
  protected readonly listError = signal<string | null>(null);
  protected readonly options = signal<OnlinePaymentOptions | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly canPay = computed(() => this.access.hasPermission('can_guardian_payment_write'));
  protected readonly pending = computed(() => this.items().filter(item => item.status === 'PENDING'));
  private readonly scope = computed(() => ({ establishmentId: this.establishmentId(), studentId: this.studentId(), academicYearId: this.academicYearId() }));
  protected amount: number | null = null;
  protected methodCode = '';
  protected phone = '';

  constructor() {
    effect(onCleanup => {
      const scope = this.scope();
      const request = this.api.mine(scope).subscribe({
        next: items => { this.items.set(items); this.listError.set(null); this.refreshPending(); },
        error: (error: unknown) => this.listError.set(onlinePaymentError(error))
      });
      const polling = interval(REFRESH_MS).pipe(filter(() => !document.hidden)).subscribe(() => this.refreshPending());
      onCleanup(() => { request.unsubscribe(); polling.unsubscribe(); });
    });
    effect(() => { if (this.fee()) untracked(() => this.loadOptions()); });
  }

  protected loadOptions(): void {
    const fee = this.fee();
    if (!fee) return;
    this.options.set(null);
    this.error.set(null);
    this.api.options(this.scope(), fee.chargeId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: options => {
        if (this.fee()?.chargeId !== fee.chargeId) return;
        this.amount = options.expectedAmount > 0 ? options.expectedAmount : options.balance;
        this.methodCode = options.methods[0]?.code ?? '';
        this.options.set(options);
      },
      error: (error: unknown) => this.error.set(onlinePaymentError(error))
    });
  }

  protected pay(): void {
    const fee = this.fee();
    const options = this.options();
    if (this.busy() || !fee || !options) return;
    const amount = this.amount ?? 0;
    if (!Number.isInteger(amount) || amount < 100 || amount > options.balance) { this.error.set('Indiquez un montant entier, d’au moins 100 FCFA et sans dépasser le reste à payer.'); return; }
    if (!this.methodCode || !this.phone.trim()) { this.error.set('Choisissez un moyen de paiement et indiquez le numéro à débiter.'); return; }
    this.busy.set(true);
    this.error.set(null);
    this.api.start(this.scope(), fee.chargeId, { amount, methodCode: this.methodCode, phone: this.phone.trim() }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: payment => { this.show(payment); this.resume(payment); },
      error: (error: unknown) => this.error.set(onlinePaymentError(error))
    });
  }

  /** Ouvre la page de l'opérateur ; le parent y valide le débit. */
  protected resume(payment: GuardianOnlinePayment): void {
    if (payment.authorizationUrl) this.openPage(payment.authorizationUrl, `/parent/children/${this.studentId()}?academicYearId=${this.academicYearId()}&tab=fees`);
  }

  protected cancel(payment: GuardianOnlinePayment): void {
    this.confirmation.confirm('Annuler ce paiement en attente ? Si vous l’avez déjà validé sur votre téléphone, il sera enregistré.', () => {
      if (this.busy()) return;
      this.busy.set(true);
      this.api.cancel(this.scope(), payment.id).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
        next: current => { this.show(current); if (this.fee() && current.status === 'CANCELED') this.loadOptions(); },
        error: (error: unknown) => (this.fee() ? this.error : this.listError).set(onlinePaymentError(error))
      });
    }, 'Annuler le paiement');
  }

  /** Une panne passagère n'efface pas la liste : la vérification suivante réessaie. */
  private refreshPending(): void {
    const pending = this.pending();
    if (!pending.length || this.busy()) return;
    const scope = this.scope();
    forkJoin(pending.map(item => this.api.refresh(scope, item.id))).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => { if (scope === this.scope()) items.forEach(item => this.show(item)); },
      error: () => undefined
    });
  }

  private show(payment: GuardianOnlinePayment): void {
    const previous = this.items().find(item => item.id === payment.id);
    this.items.update(items => previous ? items.map(item => item.id === payment.id ? payment : item) : [payment, ...items]);
    if (payment.status !== 'RECORDED' || previous?.status === 'RECORDED') return;
    this.toast.success('Paiement reçu. Le reçu est disponible.');
    if (this.fee()?.chargeId === payment.chargeId) this.closed.emit();
    this.recorded.emit();
  }
}
