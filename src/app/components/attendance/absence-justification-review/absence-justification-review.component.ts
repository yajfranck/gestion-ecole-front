import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ABSENCE_JUSTIFICATION_ERRORS, ABSENCE_JUSTIFICATION_LABELS, ABSENCE_JUSTIFICATION_TONES, AbsenceJustification, AbsenceJustificationStatus } from '../../../models/absence-justification/absence-justification.model';
import { Page } from '../../../models/page/page.model';
import { AbsenceJustificationService } from '../../../service/absence-justification-service/absence-justification.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError, apiErrorCode } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';

/** Demandes des familles : l'acceptation justifie les absences de la période. */
@Component({
  selector: 'app-absence-justification-review',
  imports: [DatePipe, FormsModule, RouterLink, FormModalComponent, PaginationComponent],
  templateUrl: './absence-justification-review.component.html',
  styleUrl: './absence-justification-review.component.css'
})
export class AbsenceJustificationReviewComponent {
  private readonly api = inject(AbsenceJustificationService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly files = inject(FileDownloadService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly year = inject(WorkspaceContextService).academicYear;
  protected readonly labels = ABSENCE_JUSTIFICATION_LABELS;
  protected readonly tones = ABSENCE_JUSTIFICATION_TONES;
  protected readonly status = signal<AbsenceJustificationStatus | ''>('PENDING');
  protected readonly allowed = computed(() => {
    const year = this.year();
    return !!year && this.access.hasPermission('can_attendance_write', year.establishmentId);
  });
  protected readonly requests = serverPages<{ search?: string; status: AbsenceJustificationStatus | '' }, Page<AbsenceJustification>>({
    scope: () => this.allowed() ? this.year()!.id : null,
    filters: () => ({ status: this.status() }),
    load: (filters, page) => this.api.search(this.year()!.establishmentId, this.year()!.id, filters.status, page)
  });
  protected readonly loadError = computed(() => this.requests.error() ? apiError(this.requests.error()) : null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly rejected = signal<AbsenceJustification | null>(null);
  protected readonly comment = signal('');
  protected readonly rejectError = signal<string | null>(null);

  protected accept(item: AbsenceJustification): void {
    this.confirmation.confirm(`Accepter la justification de ${item.studentName} ? Ses absences de la période seront marquées justifiées.`,
      () => this.review(item, true, null), 'Accepter la justification');
  }

  protected openRejection(item: AbsenceJustification): void {
    this.comment.set(''); this.rejectError.set(null);
    this.rejected.set(item);
  }

  protected reject(): void {
    const item = this.rejected(), comment = this.comment().trim();
    if (!item) return;
    if (!comment) { this.rejectError.set('Indiquez à la famille le motif du refus.'); return; }
    this.review(item, false, comment);
  }

  protected download(item: AbsenceJustification): void {
    const year = this.year();
    if (!year || !item.fileName || this.busyId()) return;
    const name = item.fileName;
    this.busyId.set(item.id);
    this.api.document(year.establishmentId, year.id, item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { this.busyId.set(null); this.files.save(blob, name); },
      error: (error: unknown) => { this.busyId.set(null); this.toast.error(apiError(error)); }
    });
  }

  private review(item: AbsenceJustification, accepted: boolean, comment: string | null): void {
    const year = this.year();
    if (!year || this.busyId()) return;
    this.busyId.set(item.id);
    this.api.review(year.establishmentId, year.id, item.id, accepted, comment).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null); this.rejected.set(null);
        this.toast.success(accepted ? 'Justification acceptée.' : 'Justification refusée.');
        this.requests.reload();
      },
      error: (error: unknown) => {
        const code = apiErrorCode(error) ?? '';
        const message = ABSENCE_JUSTIFICATION_ERRORS[code] ?? apiError(error);
        this.busyId.set(null);
        if (accepted || code) { this.rejected.set(null); this.toast.error(message); } else this.rejectError.set(message);
        this.requests.reload();
      }
    });
  }
}
