import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import type { Observable, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Employee } from '../../../models/employee/employee.model';
import type { Page } from '../../../models/page/page.model';
import { PAYMENT_CHANGE_STATUS_LABELS, type PaymentChange, type PaymentChangeSettings, type PaymentChangeStatus } from '../../../models/payment-change/payment-change.model';
import { EmployeeService } from '../../../service/employee-service/employee.service';
import { PaymentChangeAlertService } from '../../../service/payment-change-alert-service/payment-change-alert.service';
import { PaymentChangeService } from '../../../service/payment-change-service/payment-change.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';

/** Demandes financières de la caisse : suivi, double validation et réglage par l'administrateur. */
@Component({
  selector: 'app-payment-change-review',
  imports: [DatePipe, FormsModule, FormModalComponent, NgTemplateOutlet, PaginationComponent],
  templateUrl: './payment-change-review.component.html',
  styleUrl: './payment-change-review.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentChangeReviewComponent {
  private readonly api = inject(PaymentChangeService);
  private readonly alerts = inject(PaymentChangeAlertService);
  private readonly employeeApi = inject(EmployeeService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);

  readonly establishmentId = input.required<string>();
  /** Une demande validée a modifié les frais, les soldes ou les modèles. */
  readonly applied = output<void>();

  protected readonly statusLabels = PAYMENT_CHANGE_STATUS_LABELS;
  protected readonly statusTones: Record<PaymentChangeStatus, string> = { PENDING: 'status-warning', APPLIED: 'status-success', REJECTED: 'status-danger' };
  protected readonly statusFilters: readonly { value: PaymentChangeStatus | ''; label: string }[] = [
    { value: '', label: 'Toutes' }, { value: 'PENDING', label: 'En attente' }, { value: 'APPLIED', label: 'Appliquées' }, { value: 'REJECTED', label: 'Refusées' }
  ];
  protected readonly canReview = computed(() => this.access.hasPermission('can_payment_change_review', this.establishmentId()));
  protected readonly canConfigure = computed(() => this.access.hasPermission('can_payment_change_settings_update', this.establishmentId()));
  protected readonly canChooseDelegate = computed(() => this.canConfigure() && this.access.hasPermission('can_employee_read', this.establishmentId()));

  protected readonly status = signal<PaymentChangeStatus | ''>('');
  protected readonly changes = serverPages<{ search?: string; status: PaymentChangeStatus | '' }, Page<PaymentChange>>({
    scope: () => this.access.hasPermission('can_payment_change_read', this.establishmentId()) ? this.establishmentId() : null,
    filters: () => ({ status: this.status() }),
    load: (filters, page) => this.api.search(this.establishmentId(), filters.status, page)
  });
  protected readonly loadError = computed(() => this.changes.error() ? apiError(this.changes.error()) : null);
  protected readonly processingId = signal<string | null>(null);
  protected readonly rejected = signal<PaymentChange | null>(null);
  protected readonly comment = signal('');
  protected readonly rejectError = signal<string | null>(null);

  protected readonly settings = signal<PaymentChangeSettings | null>(null);
  protected readonly settingsError = signal<string | null>(null);
  protected readonly savingSettings = signal(false);
  protected readonly settingsOpen = signal(false);
  protected readonly approvalRequired = signal(true);
  protected readonly delegateId = signal('');
  private readonly employees = signal<readonly Employee[]>([]);
  /** Un délégué doit pouvoir se connecter ; le délégué actuel reste affiché même s'il n'est plus éligible. */
  protected readonly delegates = computed(() => {
    const options = this.employees().filter(employee => employee.enabled && employee.loginEnabled)
      .map(employee => ({ id: employee.id, name: `${employee.firstName} ${employee.lastName} · ${employee.positionName}` }));
    const current = this.settings();
    return current?.delegateEmployeeId && !options.some(option => option.id === current.delegateEmployeeId)
      ? [{ id: current.delegateEmployeeId, name: current.delegateName ?? 'Employé indisponible' }, ...options] : options;
  });
  private requests: Subscription[] = [];

  constructor() {
    effect(() => {
      this.establishmentId();
      untracked(() => { this.status.set(''); this.rejected.set(null); this.processingId.set(null); this.loadSettings(); });
    });
    this.destroyRef.onDestroy(() => this.requests.forEach(request => request.unsubscribe()));
  }

  protected loadSettings(): void {
    this.requests.forEach(request => request.unsubscribe());
    this.requests = [];
    this.settings.set(null); this.settingsError.set(null); this.employees.set([]); this.savingSettings.set(false);
    if (!this.access.hasPermission('can_payment_change_read', this.establishmentId())) return;
    this.requests.push(this.api.settings(this.establishmentId()).subscribe({
      next: settings => this.show(settings),
      error: (error: unknown) => this.failSettings(error)
    }));
    if (this.canChooseDelegate()) this.requests.push(this.employeeApi.getEmployees(this.establishmentId()).subscribe({
      next: employees => this.employees.set(employees),
      error: (error: unknown) => this.failSettings(error)
    }));
  }

  protected saveSettings(): void {
    if (this.savingSettings() || !this.settings() || !this.canConfigure()) return;
    const request = { approvalRequired: this.approvalRequired(), delegateEmployeeId: this.delegateId() || null };
    const save = () => {
      this.savingSettings.set(true); this.settingsError.set(null);
      this.requests.push(this.api.saveSettings(this.establishmentId(), request).subscribe({
        next: settings => { this.savingSettings.set(false); this.show(settings); this.toast.success('Réglage de la double validation enregistré.'); },
        error: (error: unknown) => { this.savingSettings.set(false); this.failSettings(error); }
      }));
    };
    if (request.approvalRequired || !this.settings()?.approvalRequired) save();
    else this.confirmation.confirm('Désactiver la double validation ? La caisse appliquera seule les dérogations, remises, annulations et remboursements. Chaque opération restera tracée. Les demandes déjà en attente restent à traiter.', save, 'Désactiver la double validation');
  }

  protected approve(change: PaymentChange): void {
    if (!this.reviewable(change) || this.processingId()) return;
    this.confirmation.confirm(`${change.title} : valider et appliquer maintenant ?`, () =>
      this.process(change, this.api.approve(this.establishmentId(), change.id), 'Demande validée et appliquée.', error => this.toast.error(apiError(error)), () => this.applied.emit()), 'Valider la demande');
  }

  protected openRejection(change: PaymentChange): void {
    if (!this.canReview() || change.status !== 'PENDING' || this.processingId()) return;
    this.comment.set(''); this.rejectError.set(null);
    this.rejected.set(change);
  }

  protected reject(): void {
    const change = this.rejected(), comment = this.comment().trim();
    if (!change || this.processingId()) return;
    if (!comment) { this.rejectError.set('Renseignez le motif du refus.'); return; }
    this.rejectError.set(null);
    this.process(change, this.api.reject(this.establishmentId(), change.id, comment), 'Demande refusée.', error => this.rejectError.set(apiError(error)), () => this.rejected.set(null));
  }

  protected reviewable(change: PaymentChange): boolean { return change.status === 'PENDING' && !change.ownRequest && this.canReview(); }

  private process(change: PaymentChange, request: Observable<PaymentChange>, message: string, failed: (error: unknown) => void, done: () => void): void {
    this.processingId.set(change.id);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.processingId.set(null); this.toast.success(message); done(); this.changes.reload(); this.alerts.refresh(); },
      error: (error: unknown) => { this.processingId.set(null); failed(error); this.changes.reload(); }
    });
  }

  /** Le contexte d'un `ng-template` n'est pas typé. */
  protected asChange(change: unknown): PaymentChange { return change as PaymentChange; }

  /** Une erreur ne doit pas rester cachée dans le panneau replié. */
  private failSettings(error: unknown): void { this.settingsError.set(apiError(error)); this.settingsOpen.set(true); }

  private show(settings: PaymentChangeSettings): void {
    this.settings.set(settings);
    this.approvalRequired.set(settings.approvalRequired);
    this.delegateId.set(settings.delegateEmployeeId ?? '');
  }
}
