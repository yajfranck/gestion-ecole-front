import { DatePipe } from '@angular/common';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { ToastService } from '../../../service/toast-service/toast.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AcademicPeriod } from '../../../models/academic-period/academic-period.model';
import { AcademicPeriodService } from '../../../service/academic-period-service/academic-period.service';
import { localDateKey } from '../../../shared/date-range';
import { periodRows, yearMonths } from './period-calendar';
import { subscriptionError } from '../../../shared/subscription-error';

@Component({
  selector: 'app-academic-period-list',
  imports: [DatePipe, TableActionDirective, TableActionsComponent, FormModalComponent, PermissionDirective, FormsModule],
  templateUrl: './academic-period-list.component.html',
  styleUrl: './academic-period-list.component.css'
})
export class AcademicPeriodListComponent implements OnInit {
  private readonly toast = inject(ToastService);

  constructor() {
    this.toast.connect(this.successMessage, 'success');
  }

  private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly periodService = inject(AcademicPeriodService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly yearStartsOn = input('');
  readonly yearEndsOn = input('');

  protected readonly periods = signal<AcademicPeriod[]>([]);
  protected readonly today = localDateKey();
  protected readonly rows = computed(() => periodRows(this.periods(), this.yearStartsOn(), this.yearEndsOn(), this.today));
  protected readonly months = computed(() => yearMonths(this.rows(), this.yearStartsOn(), this.yearEndsOn()));
  /** Un lundi et les six jours suivants, pour les initiales de la semaine. */
  protected readonly weekdays = Array.from({ length: 7 }, (_, day) => `2026-06-0${day + 1}`);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly archivingId = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected trigger: HTMLElement | null = null;
  protected readonly loadError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected name = '';
  protected startsOn = '';
  protected endsOn = '';

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    if (!this.access.hasPermission('can_academic_period_read', this.establishmentId())) { this.isLoading.set(false); return; }
    this.isLoading.set(true);
    this.loadError.set(null);
    this.periodService.getPeriods(this.establishmentId(), this.academicYearId()).subscribe({
      next: (periods) => {
        this.periods.set(periods);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(this.errorMessage(error));
        this.isLoading.set(false);
      }
    });
  }

  protected tone(index: number): string { return index < 0 ? '' : `tone-${index % 4}`; }

  protected duration(days: number): string {
    const weeks = Math.round(days / 7);
    return days < 14 ? (days > 1 ? `${days} jours` : '1 jour') : `${weeks} semaines`;
  }

  protected startCreating(event: Event): void {
    this.trigger = event.currentTarget as HTMLElement;
    this.cancelEditing();
    this.successMessage.set(null);
    this.formOpen.set(true);
  }

  protected startEditing(period: AcademicPeriod): void {
    if (!this.access.hasPermission('can_academic_period_update', this.establishmentId())) return;
    this.trigger = null;
    this.editingId.set(period.id);
    this.formOpen.set(true);
    this.name = period.name;
    this.startsOn = period.startsOn;
    this.endsOn = period.endsOn;
    this.formError.set(null);
    this.successMessage.set(null);
  }

  protected cancelEditing(): void {
    this.formOpen.set(false);
    this.editingId.set(null);
    this.resetForm();
    this.formError.set(null);
  }

  protected save(): void {
    if (!this.access.hasPermission(this.editingId() ? 'can_academic_period_update' : 'can_academic_period_create', this.establishmentId())) return;
    const name = this.name.trim();
    if (!name || !this.startsOn || !this.endsOn || this.isSaving()) return;

    this.formError.set(null);
    this.successMessage.set(null);
    if (this.startsOn >= this.endsOn) {
      this.formError.set('La date de fin doit être postérieure à la date de début.');
      return;
    }

    const request = { name, startsOn: this.startsOn, endsOn: this.endsOn };
    const editingId = this.editingId();
    const call = editingId
      ? this.periodService.updatePeriod(this.establishmentId(), this.academicYearId(), editingId, request)
      : this.periodService.createPeriod(this.establishmentId(), this.academicYearId(), request);

    this.isSaving.set(true);
    call.subscribe({
      next: () => {
        this.successMessage.set(editingId ? `La période « ${name} » a été modifiée.` : `La période « ${name} » a été créée.`);
        this.editingId.set(null);
        this.formOpen.set(false);
        this.resetForm();
        this.isSaving.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.formError.set(this.errorMessage(error));
        this.isSaving.set(false);
      }
    });
  }

  protected archive(period: AcademicPeriod): void {
    if (!this.access.hasPermission('can_academic_period_delete', this.establishmentId())) return;

    if (this.archivingId()) return;
    this.confirmation.confirm(`Archiver la période « ${period.name} » ? L’historique sera conservé.`, () => {

    this.archivingId.set(period.id);
    this.successMessage.set(null);
    this.periodService.archivePeriod(this.establishmentId(), this.academicYearId(), period.id).subscribe({
      next: () => {
        this.archivingId.set(null);
        if (this.editingId() === period.id) this.cancelEditing();
        this.successMessage.set(`La période « ${period.name} » a été archivée.`);
        this.load();
      },
      error: (error: unknown) => {
        this.toast.error(this.errorMessage(error));
        this.archivingId.set(null);
      }
    });

    });
  }

  private resetForm(): void {
    this.name = '';
    this.startsOn = '';
    this.endsOn = '';
  }

  private errorMessage(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Vérifiez le nom et les dates : elles doivent rester dans l’année scolaire.';
      if (error.status === 403) return 'Votre compte ne dispose pas de l’autorisation nécessaire pour cette opération.';
      if (error.status === 404) return 'Cette période ou cette année scolaire est absente ou inaccessible.';
      if (error.status === 409) return 'Cette période chevauche une autre période ou son nom est déjà utilisé dans l’année.';
    }
    return 'Impossible de traiter les périodes. Vérifiez le serveur puis réessayez.';
  }
}
