import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { PaymentHistoryEntry, PaymentHistoryPage, PaymentHistoryQuery, PaymentReceipt, TuitionFeeType } from '../../../models/tuition/tuition.model';
import { ToastService } from '../../../service/toast-service/toast.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { apiError } from '../../../shared/api-error';
import { CurrencyLabelPipe, MoneyPipe } from '../../../shared/money/money.pipe';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';
import { ReversalBadgeComponent } from '../../../shared/reversal-badge/reversal-badge.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { PaymentReceiptDialogComponent } from '../payment-receipt-dialog/payment-receipt-dialog.component';

/** Paiements de l'année pour toute l'école, filtrés et paginés par le serveur. */
@Component({
  selector: 'app-payment-history',
  imports: [CurrencyLabelPipe, DatePipe, FormsModule, MoneyPipe, PaginationComponent, PaymentReceiptDialogComponent, ReversalBadgeComponent, TableActionDirective, TableActionsComponent],
  templateUrl: './payment-history.component.html',
  styleUrl: './payment-history.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentHistoryComponent {
  private readonly api = inject(TuitionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly classes = input<readonly SchoolClass[]>([]);
  readonly feeTypes = input<readonly TuitionFeeType[]>([]);
  /** Ouvre le dossier de l'élève d'une ligne. */
  readonly studentSelected = output<Student>();

  protected readonly search = signal('');
  protected readonly schoolClassId = signal('');
  protected readonly feeTypeId = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly hasFilters = computed(() => !!(this.search().trim() || this.schoolClassId() || this.feeTypeId() || this.from() || this.to()));
  protected readonly invalidPeriod = computed(() => !!this.from() && !!this.to() && this.from() > this.to());

  protected readonly payments = serverPages<PaymentHistoryQuery, PaymentHistoryPage>({
    scope: () => !this.invalidPeriod() && this.access.hasPermission('can_tuition_read', this.establishmentId())
      ? `${this.establishmentId()}/${this.academicYearId()}` : null,
    filters: () => ({ search: this.search().trim(), schoolClassId: this.schoolClassId(), feeTypeId: this.feeTypeId(), from: this.from(), to: this.to() }),
    load: (filters, page) => this.api.getPayments(this.establishmentId(), this.academicYearId(), filters, page)
  });
  protected readonly error = computed(() => this.payments.error() ? apiError(this.payments.error()) : null);
  protected readonly canReadReceipt = computed(() => this.access.hasPermission('can_payment_receipt_read', this.establishmentId()));
  protected readonly receipt = signal<PaymentReceipt | null>(null);
  protected readonly loadingReceiptId = signal<string | null>(null);
  private receiptRequest?: Subscription;

  constructor() {
    // Les classes et les reçus appartiennent à une année : rien n'est gardé d'un périmètre à l'autre.
    effect(() => {
      this.establishmentId(); this.academicYearId();
      untracked(() => { this.clearFilters(); this.receiptRequest?.unsubscribe(); this.receipt.set(null); this.loadingReceiptId.set(null); });
    });
    inject(DestroyRef).onDestroy(() => this.receiptRequest?.unsubscribe());
  }

  protected clearFilters(): void {
    for (const filter of [this.search, this.schoolClassId, this.feeTypeId, this.from, this.to]) filter.set('');
  }

  protected openStudent(payment: PaymentHistoryEntry): void {
    this.studentSelected.emit({ id: payment.studentId, establishmentId: this.establishmentId(), studentNumber: payment.studentNumber,
      firstName: payment.studentFirstName, lastName: payment.studentLastName, enabled: true });
  }

  protected openReceipt(payment: PaymentHistoryEntry): void {
    if (!this.canReadReceipt() || this.loadingReceiptId()) return;
    this.loadingReceiptId.set(payment.id);
    this.receiptRequest = this.api.getReceipt(this.establishmentId(), this.academicYearId(), payment.id).subscribe({
      next: receipt => { this.receipt.set(receipt); this.loadingReceiptId.set(null); },
      error: (error: unknown) => { this.toast.error(apiError(error)); this.loadingReceiptId.set(null); }
    });
  }
}
