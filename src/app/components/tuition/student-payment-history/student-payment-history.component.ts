import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Student } from '../../../models/student/student.model';
import type { PaymentReceipt, StudentFeeCharge, TuitionPayment } from '../../../models/tuition/tuition.model';
import { ToastService } from '../../../service/toast-service/toast.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { apiError } from '../../../shared/api-error';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { ReversalBadgeComponent } from '../../../shared/reversal-badge/reversal-badge.component';
import { StudentAutocompleteComponent } from '../../../shared/student-autocomplete/student-autocomplete.component';
import { PaymentReceiptDialogComponent } from '../payment-receipt-dialog/payment-receipt-dialog.component';

interface CurrencySummary {
  currency: string;
  billed: number;
  paid: number;
  balance: number;
  overdue: number;
  /** Paiements reçus puis annulés ou remboursés : ils restent dans la liste sans compter dans « Payé ». */
  reversed: number;
  progress: number;
}

/** Historique d'un élève pour l'année : où il en est, ses paiements du plus récent au plus ancien, puis ses frais. */
@Component({
  selector: 'app-student-payment-history',
  imports: [DatePipe, MoneyPipe, PaginationComponent, PaymentReceiptDialogComponent, ReversalBadgeComponent, StudentAutocompleteComponent],
  templateUrl: './student-payment-history.component.html',
  styleUrl: './student-payment-history.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentPaymentHistoryComponent {
  private readonly api = inject(TuitionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  /** Conservé par la page : l'élève reste choisi en changeant d'onglet. */
  readonly student = model<Student | null>(null);

  protected readonly charges = signal<readonly StudentFeeCharge[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly receipt = signal<PaymentReceipt | null>(null);
  protected readonly loadingReceiptId = signal<string | null>(null);
  protected readonly canReadReceipt = computed(() => this.access.hasPermission('can_payment_receipt_read', this.establishmentId()));

  protected readonly payments = computed(() => this.charges()
    .flatMap(charge => charge.payments.map(payment => ({ ...payment, feeName: charge.name })))
    .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt)));
  protected readonly paymentPages = paginate(this.payments, this.charges);

  /** Un bloc par devise : des montants de devises différentes ne s'additionnent pas. */
  protected readonly summaries = computed<CurrencySummary[]>(() => {
    const totals = new Map<string, CurrencySummary>();
    for (const charge of this.charges()) {
      const total = totals.get(charge.currency) ?? { currency: charge.currency, billed: 0, paid: 0, balance: 0, overdue: 0, reversed: 0, progress: 0 };
      const received = charge.payments.reduce((sum, payment) => sum + payment.amount, 0);
      // Une créance fermée par l'annulation de l'inscription ne réclame plus que ce qui a été payé.
      total.billed += charge.closedByCancellation ? charge.totalPaid : charge.amount;
      total.paid += charge.totalPaid;
      total.balance += charge.balance;
      total.overdue += charge.overdueBalance ?? 0;
      total.reversed += Math.max(0, received - charge.totalPaid);
      totals.set(charge.currency, total);
    }
    return [...totals.values()].map(total => ({ ...total, progress: percent(total.paid, total.billed) }));
  });

  private chargesRequest?: Subscription;
  private receiptRequest?: Subscription;

  constructor() {
    effect(onCleanup => {
      this.establishmentId();
      this.academicYearId();
      this.student();
      untracked(() => this.load());
      onCleanup(() => { this.chargesRequest?.unsubscribe(); this.receiptRequest?.unsubscribe(); });
    });
  }

  protected load(): void {
    this.chargesRequest?.unsubscribe();
    this.receiptRequest?.unsubscribe();
    this.charges.set([]);
    this.error.set(null);
    this.receipt.set(null);
    this.loadingReceiptId.set(null);
    this.loading.set(false);
    const student = this.student();
    const school = this.establishmentId();
    if (!student || student.establishmentId !== school || !this.access.hasPermission('can_tuition_read', school)) return;
    this.loading.set(true);
    this.chargesRequest = this.api.getStudentCharges(school, this.academicYearId(), student.id).subscribe({
      next: charges => { this.charges.set(charges); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected selectStudent(student: Student): void {
    if (student.establishmentId === this.establishmentId()) this.student.set(student);
  }

  protected openReceipt(payment: TuitionPayment): void {
    if (!this.canReadReceipt() || this.loadingReceiptId()) return;
    this.loadingReceiptId.set(payment.id);
    this.receiptRequest = this.api.getReceipt(this.establishmentId(), this.academicYearId(), payment.id).subscribe({
      next: receipt => { this.receipt.set(receipt); this.loadingReceiptId.set(null); },
      error: (error: unknown) => { this.toast.error(apiError(error)); this.loadingReceiptId.set(null); }
    });
  }

  protected chargeProgress(charge: StudentFeeCharge): number {
    return percent(charge.totalPaid, charge.amount);
  }

  protected chargeStatus(charge: StudentFeeCharge): { label: string; tone: string } {
    if (charge.closedByCancellation) return { label: 'Inscription annulée', tone: 'status-neutral' };
    if (charge.balance <= 0) return { label: 'Réglé', tone: 'status-success' };
    if (charge.overdue) return { label: 'En retard', tone: 'status-danger' };
    return charge.totalPaid > 0 ? { label: 'Partiellement réglé', tone: 'status-warning' } : { label: 'À payer', tone: 'status-neutral' };
  }
}

/** Arrondi vers le bas : « 100 % » ne s'affiche que lorsque tout est réglé. */
function percent(paid: number, total: number): number {
  return total > 0 ? Math.min(100, Math.max(0, Math.floor((paid / total) * 100))) : 100;
}
