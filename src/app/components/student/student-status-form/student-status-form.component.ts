import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Student } from '../../../models/student/student.model';
import { STUDENT_STATUS_LABELS, STUDENT_STATUS_TARGETS, StudentStatus, UpdateStudentStatusRequest } from '../../../models/student/student-status.model';
import { StudentService } from '../../../service/student-service/student.service';
import { studentStatusError } from '../../../shared/student-status-error';
import { StudentStatusBadgeComponent } from '../student-status-badge/student-status-badge.component';

/** Changement manuel du statut d'un dossier : transfert, sortie, archivage ou réintégration. */
@Component({
  selector: 'app-student-status-form',
  imports: [FormsModule, StudentStatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-status-form.component.html',
  styleUrl: './student-status-form.component.css'
})
export class StudentStatusFormComponent {
  private readonly api = inject(StudentService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly student = input.required<Student>();
  readonly updated = output<Student>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly current = computed<StudentStatus>(() => this.student().status ?? (this.student().enabled ? 'PRE_REGISTERED' : 'ARCHIVED'));
  protected readonly choices = computed(() => STUDENT_STATUS_TARGETS[this.current()].map(value => ({
    value, label: value === 'PRE_REGISTERED' ? 'Réintégrer (préinscrit)' : STUDENT_STATUS_LABELS[value]
  })));
  protected readonly status = signal<StudentStatus | ''>('');
  protected readonly reasonRequired = computed(() => this.status() === 'TRANSFERRED' || this.status() === 'LEFT');
  protected reason = '';
  protected effectiveDate = '';
  protected destinationSchool = '';

  protected save(): void {
    const status = this.status();
    const student = this.student();
    if (this.saving() || !this.access.hasPermission('can_student_status_update', student.establishmentId)) return;
    if (!status) { this.error.set('Choisissez le nouveau statut.'); return; }
    const reason = this.reason.trim();
    if (this.reasonRequired() && !reason) { this.error.set('Indiquez le motif de ce changement.'); return; }
    const destinationSchool = this.destinationSchool.trim();
    const request: UpdateStudentStatusRequest = {
      status,
      ...(reason ? { reason } : {}),
      ...(this.effectiveDate ? { effectiveDate: this.effectiveDate } : {}),
      ...(status === 'TRANSFERRED' && destinationSchool ? { destinationSchool } : {})
    };
    this.setSaving(true); this.error.set(null);
    this.api.updateStatus(student.establishmentId, student.id, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.setSaving(false); this.updated.emit(result); },
      error: (error: unknown) => { this.setSaving(false); this.error.set(studentStatusError(error, `${student.firstName} ${student.lastName}`)); }
    });
  }

  private setSaving(saving: boolean): void { this.saving.set(saving); this.busyChange.emit(saving); }
}
