import { DatePipe } from '@angular/common';
import { CurrencyLabelPipe, MoneyPipe } from '../../../shared/money/money.pipe';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PAYMENT_MODE_LABELS, type EnrollmentFinancialSelection, type EnrollmentFinancePreview } from '../../../models/payment-schedule/payment-schedule.model';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { paymentScheduleError } from '../../../shared/payment-schedule-error';

interface FinanceRequest {
  readonly school: string;
  readonly year: string;
  readonly student: string;
  readonly schoolClass: string;
  readonly selections: readonly EnrollmentFinancialSelection[];
  readonly validationError: string | null;
}

export interface EnrollmentFinanceState {
  readonly ready: boolean;
  readonly preview: EnrollmentFinancePreview | null;
  readonly error?: string | null;
  readonly loading?: boolean;
}
@Component({ selector: 'app-enrollment-payment-options', imports: [FormsModule, CurrencyLabelPipe, MoneyPipe, DatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './enrollment-payment-options.component.html', styleUrl: './enrollment-payment-options.component.css' })
export class EnrollmentPaymentOptionsComponent {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  /** Vide avec `newStudent`. */
  readonly studentId = input.required<string>();
  /** Élève pas encore enregistré : l'aperçu se calcule sans dossier. */
  readonly newStudent = input(false);
  readonly schoolClassId = input.required<string>();
  readonly selections = model<readonly EnrollmentFinancialSelection[]>([]);
  readonly stateChanged = output<EnrollmentFinanceState>();
  private readonly api = inject(PaymentScheduleService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly requests = new Subject<FinanceRequest | null>();
  protected readonly modeLabels = PAYMENT_MODE_LABELS;
  protected readonly preview = signal<EnrollmentFinancePreview | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private contextKey = '';
  protected readonly canOverride = computed(() => this.access.hasPermission('can_payment_schedule_override', this.establishmentId()));
  protected readonly options = computed(() => this.preview()?.fees.map(fee => {
    const selection = this.selections().find(item => item.feeId === fee.fee.id);
    return { ...fee, choice: selection?.paymentPlanId ?? fee.selectedPlanId ?? '', discount: selection?.discountAmount ?? 0,
      reason: selection?.reason ?? '', approve: selection?.approveDeferral ?? false, override: selection?.overrideMinimum ?? false };
  }) ?? []);
  constructor() {
    this.requests.pipe(
      switchMap(request => request
        ? this.api.preview(request.school, request.year, request.student, request.schoolClass, request.selections).pipe(
          map(preview => ({ preview, error: request.validationError })),
          catchError((error: unknown) => of({ preview: null, error: paymentScheduleError(error) }))
        )
        : of({ preview: null, error: null })),
      takeUntilDestroyed(inject(DestroyRef))
    ).subscribe(({ preview, error }) => {
      // A refused calculation must leave the controls available for corrections.
      if (preview) this.preview.set(preview);
      this.error.set(error);
      this.loading.set(false);
      const selections = this.selections();
      const ready = !error && !!preview && preview.fees.every(fee => !fee.selectionRequired && !!fee.calculation
        && (!fee.approvalRequired || selections.some(selection => selection.feeId === fee.fee.id
          && selection.approveDeferral && !!selection.reason?.trim())));
      this.stateChanged.emit({ ready, preview, error, loading: false });
    });
    effect(() => {
      const school = this.establishmentId();
      const year = this.academicYearId();
      const student = this.studentId();
      const schoolClass = this.schoolClassId();
      const selections = this.selections();
      const contextKey = JSON.stringify([school, year, student, schoolClass]);
      if (contextKey !== this.contextKey) {
        this.contextKey = contextKey;
        this.preview.set(null);
      }
      if (!school || !year || !(student || this.newStudent()) || !schoolClass) {
        this.requests.next(null);
        return;
      }
      // Load the fee controls without submitting an incomplete override from a draft.
      // The original selection stays intact and cannot be confirmed until justified.
      const invalidReason = (selection: EnrollmentFinancialSelection): boolean =>
        (!!selection.discountAmount || !!selection.approveDeferral || !!selection.overrideMinimum)
        && (!selection.reason?.trim() || selection.reason.trim().length > 1000);
      const validationError = selections.some(invalidReason)
        ? 'Renseignez un motif de 1 à 1 000 caractères pour chaque réduction ou dérogation.' : null;
      const previewSelections = selections.map(selection => invalidReason(selection)
        ? { feeId: selection.feeId, ...(selection.paymentPlanId ? { paymentPlanId: selection.paymentPlanId } : {}) }
        : selection);
      this.loading.set(true);
      this.error.set(null);
      this.stateChanged.emit({ ready: false, preview: untracked(this.preview), loading: true, error: null });
      this.requests.next({ school, year, student, schoolClass, selections: previewSelections, validationError });
    });
  }

  protected update(feeId: string, patch: Partial<EnrollmentFinancialSelection>): void {
    this.selections.update(values => {
      const previous = values.find(item => item.feeId === feeId);
      return [...values.filter(item => item.feeId !== feeId), { ...previous, feeId, ...patch }];
    });
  }
  protected retry(): void { this.selections.update(values => [...values]); }
}
