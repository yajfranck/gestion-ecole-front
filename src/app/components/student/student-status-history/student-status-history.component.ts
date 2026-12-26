import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Student } from '../../../models/student/student.model';
import type { StudentStatusEntry } from '../../../models/student/student-status.model';
import { StudentService } from '../../../service/student-service/student.service';
import { apiError } from '../../../shared/api-error';
import { StudentStatusBadgeComponent } from '../student-status-badge/student-status-badge.component';

/** Statut actuel du dossier et ses changements, du plus récent au plus ancien. */
@Component({
  selector: 'app-student-status-history',
  imports: [DatePipe, StudentStatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-status-history.component.html',
  styleUrl: './student-status-history.component.css'
})
export class StudentStatusHistoryComponent {
  private readonly api = inject(StudentService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly student = input.required<Student>();
  protected readonly entries = signal<StudentStatusEntry[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private request?: Subscription;

  constructor() { effect(() => { this.student(); untracked(() => this.load()); }); }

  protected load(): void {
    const { id, establishmentId } = this.student();
    this.request?.unsubscribe();
    this.entries.set([]); this.error.set(null);
    if (!this.access.hasPermission('can_student_read', establishmentId)) return;
    this.loading.set(true);
    this.request = this.api.getStatusHistory(establishmentId, id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: entries => { this.entries.set(entries); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }
}
