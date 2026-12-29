import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ABSENCE_JUSTIFICATION_ERRORS, ABSENCE_JUSTIFICATION_LABELS, ABSENCE_JUSTIFICATION_TONES, GuardianAbsenceJustification } from '../../../models/absence-justification/absence-justification.model';
import { AbsenceJustificationService } from '../../../service/absence-justification-service/absence-justification.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError, apiErrorCode } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

/** Le parent justifie une absence passée ou annoncée ; l'école répond. */
@Component({
  selector: 'app-guardian-absence-justifications',
  imports: [DatePipe, FormsModule],
  templateUrl: './guardian-absence-justifications.component.html',
  styleUrl: './guardian-absence-justifications.component.css'
})
export class GuardianAbsenceJustificationsComponent {
  private readonly api = inject(AbsenceJustificationService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly files = inject(FileDownloadService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  /** Bornes de l'année scolaire. */
  readonly startsOn = input.required<string>();
  readonly endsOn = input.required<string>();
  protected readonly scope = computed(() => ({ establishmentId: this.establishmentId(), studentId: this.studentId(), academicYearId: this.academicYearId() }));
  protected readonly canWrite = computed(() => this.access.hasPermission('can_guardian_absence_write'));
  protected readonly labels = ABSENCE_JUSTIFICATION_LABELS;
  protected readonly tones = ABSENCE_JUSTIFICATION_TONES;
  protected readonly items = signal<GuardianAbsenceJustification[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly attempt = signal(0);
  protected from = '';
  protected to = '';
  protected reason = '';
  protected file: File | null = null;

  constructor() {
    effect(onCleanup => {
      this.attempt();
      const request = this.api.mine(this.scope()).subscribe({
        next: items => { this.items.set(items); this.error.set(null); },
        error: (error: unknown) => { this.items.set(null); this.error.set(apiError(error)); }
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected open(): void {
    this.from = ''; this.to = ''; this.reason = ''; this.file = null;
    this.formError.set(null);
    this.formOpen.set(true);
  }

  protected choose(input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    const valid = !file || FILE_TYPES.includes(file.type) && file.size > 0 && file.size <= MAX_FILE_BYTES;
    this.formError.set(valid ? null : ABSENCE_JUSTIFICATION_ERRORS['INVALID_DOCUMENT']);
    this.file = valid ? file : null;
    if (!valid) input.value = '';
  }

  protected submit(): void {
    if (this.busy()) return;
    const to = this.to || this.from, reason = this.reason.trim();
    const days = (Date.parse(to) - Date.parse(this.from)) / 86_400_000 + 1;
    if (!this.from || !(days >= 1 && days <= 90) || this.from < this.startsOn() || to > this.endsOn()) {
      this.formError.set('Choisissez une période de 90 jours maximum, comprise dans l’année scolaire.');
      return;
    }
    if (!reason) { this.formError.set('Indiquez le motif de l’absence.'); return; }
    this.busy.set(true); this.formError.set(null);
    this.api.submit(this.scope(), { startsOn: this.from, endsOn: to, reason, file: this.file }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.formOpen.set(false); this.toast.success('Justification envoyée à l’école.'); this.reload(); },
      error: (error: unknown) => { this.busy.set(false); this.formError.set(this.message(error)); }
    });
  }

  protected withdraw(item: GuardianAbsenceJustification): void {
    this.confirmation.confirm('Retirer cette demande ? Sa pièce jointe sera supprimée.', () => {
      if (this.busy()) return;
      this.busy.set(true);
      this.api.withdraw(this.scope(), item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.busy.set(false); this.toast.success('Demande retirée.'); this.reload(); },
        error: (error: unknown) => { this.busy.set(false); this.toast.error(this.message(error)); this.reload(); }
      });
    }, 'Retirer la demande');
  }

  protected download(item: GuardianAbsenceJustification): void {
    if (this.busy() || !item.fileName) return;
    const name = item.fileName;
    this.busy.set(true);
    this.api.myDocument(this.scope(), item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { this.busy.set(false); this.files.save(blob, name); },
      error: (error: unknown) => { this.busy.set(false); this.toast.error(apiError(error)); }
    });
  }

  protected reload(): void { this.attempt.update(value => value + 1); }

  private message(error: unknown): string { return ABSENCE_JUSTIFICATION_ERRORS[apiErrorCode(error) ?? ''] ?? apiError(error); }
}
