import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { STUDENT_STATUS_LABELS, StudentStatus } from '../../../models/student/student-status.model';

const TONES: Readonly<Record<StudentStatus, string>> = {
  PRE_REGISTERED: 'border-info-line bg-info-soft text-info',
  ACTIVE: 'border-success-line bg-success-soft text-success',
  TRANSFERRED: 'border-warning-line bg-warning-soft text-warning',
  LEFT: 'border-warning-line bg-warning-soft text-warning',
  ARCHIVED: 'border-line bg-muted text-ink-3'
};

/** Statut du dossier élève, toujours écrit en toutes lettres. */
@Component({
  selector: 'app-student-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-status-badge.component.html',
  styleUrl: './student-status-badge.component.css'
})
export class StudentStatusBadgeComponent {
  readonly status = input.required<StudentStatus>();
  protected readonly label = computed(() => STUDENT_STATUS_LABELS[this.status()] ?? this.status());
  protected readonly tone = computed(() => TONES[this.status()] ?? TONES.ARCHIVED);
}
