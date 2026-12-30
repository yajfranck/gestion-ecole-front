import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, DestroyRef, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, expand, Observable, reduce, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { AcademicYear } from '../../../models/academic-year/academic-year.model';
import type { AttendanceHistoryEntry } from '../../../models/attendance/attendance.model';
import type { Classroom } from '../../../models/classroom/classroom.model';
import type { Enrollment } from '../../../models/enrollment/enrollment.model';
import type { StudentFinancialSummary } from '../../../models/payment-schedule/payment-schedule.model';
import { Student, STUDENT_GENDER_LABELS } from '../../../models/student/student.model';
import { AttendanceService } from '../../../service/attendance-service/attendance.service';
import { EnrollmentContextService } from '../../../service/enrollment-context-service/enrollment-context.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { PictureService } from '../../../service/picture-service/picture.service';
import { apiError } from '../../../shared/api-error';
import { localDateKey } from '../../../shared/date-range';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { PictureEditorComponent } from '../../../shared/picture-editor/picture-editor.component';
import { EnrollmentCertificateComponent } from '../../enrollment/enrollment-certificate/enrollment-certificate.component';
import { StudentStatusBadgeComponent } from '../student-status-badge/student-status-badge.component';
import { StudentStatusHistoryComponent } from '../student-status-history/student-status-history.component';
import { StudentGuardiansComponent } from '../student-guardians/student-guardians.component';

const DAY = 86400000;
/** Maximum accepté par le serveur. */
const ATTENDANCE_PAGE_SIZE = 100;

/** Lecture indépendante des autres : son échec n'empêche pas d'afficher le reste du dossier. */
class Reading<T> {
  readonly value = signal<T | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private request?: Subscription;

  start(source: Observable<T> | null): void {
    this.request?.unsubscribe();
    this.value.set(null);
    this.error.set(null);
    this.loading.set(!!source);
    this.request = source?.subscribe({
      next: value => { this.value.set(value); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }
}

/** Dossier d'un élève en lecture seule : identité, scolarité de l'année, frais, présences et tuteurs, selon les droits. */
@Component({
  selector: 'app-student-record',
  imports: [DatePipe, EnrollmentCertificateComponent, MoneyPipe, PictureEditorComponent, RouterLink, StudentGuardiansComponent, StudentStatusBadgeComponent, StudentStatusHistoryComponent],
  providers: [EnrollmentContextService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-record.component.html',
  styleUrl: './student-record.component.css'
})
export class StudentRecordComponent {
  /** Ligne de liste : complétée ici par la fiche détaillée. */
  readonly student = input.required<Student>();
  readonly year = input<AcademicYear | null>(null);
  /** Inscription active de l'année ; `null` si l'élève n'est pas inscrit, `undefined` tant qu'elle est inconnue. */
  readonly enrollment = input<Enrollment | null | undefined>(undefined);
  readonly className = input('');
  readonly placementError = input<string | null>(null);
  readonly certifiable = input(false);
  readonly enrollmentChanged = output<Enrollment>();
  protected readonly repeatingBusy = signal(false);
  protected readonly photoPath = PictureService.studentPhotoPath;
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(EnrollmentContextService);
  private readonly payments = inject(PaymentScheduleService);
  private readonly enrollmentsApi = inject(EnrollmentService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly attendanceApi = inject(AttendanceService);
  protected readonly genderLabels = STUDENT_GENDER_LABELS;
  protected readonly profile = new Reading<Student>();
  protected readonly rooms = new Reading<Classroom[]>();
  protected readonly finance = new Reading<StudentFinancialSummary>();
  protected readonly attendance = new Reading<AttendanceHistoryEntry[]>();

  /** Une fiche archivée n'est plus lisible en détail : la ligne de liste reste affichée. */
  protected readonly details = computed(() => this.profile.value() ?? this.student());
  protected readonly healthVisible = computed(() => this.student().enabled && this.allowed('can_student_health_read'));
  protected readonly room = computed(() => this.rooms.value()?.find(room => room.id === this.enrollment()?.classroomId) ?? null);
  protected readonly days = computed(() => {
    const entries = this.attendance.value() ?? [];
    const absences = entries.filter(entry => entry.status === 'ABSENT');
    return { recorded: entries.length, absences: absences.length, justified: absences.filter(entry => entry.absenceJustified).length, late: entries.filter(entry => entry.status === 'LATE').length };
  });

  constructor() {
    effect(() => { this.student(); untracked(() => this.loadProfile()); });
    effect(() => { this.enrollment(); this.year(); untracked(() => this.loadRooms()); });
    effect(() => { this.student(); this.year(); untracked(() => { this.loadFinance(); this.loadAttendance(); }); });
    // Chaque lecture s'arrête avec la fenêtre.
    effect(onCleanup => onCleanup(() => [this.profile, this.rooms, this.finance, this.attendance].forEach(reading => reading.start(null))));
  }

  protected loadProfile(): void {
    const { id, establishmentId, enabled } = this.student();
    this.profile.start(enabled ? this.context.getStudent(establishmentId, id) : null);
  }

  protected loadRooms(): void {
    const enrollment = this.enrollment();
    this.rooms.start(enrollment?.classroomId && this.allowed('can_school_class_read')
      ? this.context.getClassrooms(enrollment.establishmentId, enrollment.academicYearId, enrollment.schoolClassId) : null);
  }

  protected loadFinance(): void {
    const year = this.year();
    this.finance.start(year && this.allowed('can_payment_schedule_read') ? this.payments.summary(year.establishmentId, year.id, this.student().id) : null);
  }

  protected loadAttendance(): void {
    const year = this.year();
    const today = localDateKey();
    if (!year || year.startsOn > today || !this.allowed('can_attendance_read')) { this.attendance.start(null); return; }
    const longest = new Date(Date.parse(year.startsOn) + 365 * DAY).toISOString().slice(0, 10);
    const range = { from: year.startsOn, to: [year.endsOn, longest, today].sort()[0] };
    const read = (page: number) => this.attendanceApi.searchHistory(year.establishmentId, year.id, this.student().id, range, page, ATTENDANCE_PAGE_SIZE);
    this.attendance.start(read(0).pipe(
      expand(result => result.last ? EMPTY : read(result.page + 1)),
      reduce((entries, result) => [...entries, ...result.content], [] as AttendanceHistoryEntry[])));
  }

  protected changeRepeating(enrollment: Enrollment): void {
    if (this.repeatingBusy() || !this.allowed('can_enrollment_update')) return;
    this.repeatingBusy.set(true);
    this.enrollmentsApi.changeRepeating(enrollment.establishmentId, enrollment.academicYearId, enrollment.id, !enrollment.repeating).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.repeatingBusy.set(false);
        const { firstName, lastName } = this.student();
        this.toast.success(`${firstName} ${lastName} est ${updated.repeating ? 'indiqué comme redoublant' : 'indiqué comme non redoublant'}.`);
        this.enrollmentChanged.emit(updated);
      },
      error: (error: unknown) => { this.repeatingBusy.set(false); this.toast.error(apiError(error)); }
    });
  }

  protected allowed(permission: string): boolean { return this.access.hasPermission(permission, this.student().establishmentId); }
}
