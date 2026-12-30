import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { EnrollmentDraft } from '../../../models/enrollment/enrollment-draft.model';
import { type Enrollment, isActiveEnrollment } from '../../../models/enrollment/enrollment.model';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { EnrollmentDraftService } from '../../../service/enrollment-draft-service/enrollment-draft.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { StudentService } from '../../../service/student-service/student.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { EnrollmentJourneyComponent } from '../enrollment-journey/enrollment-journey.component';

/** Parcours d'inscription dans une fenêtre, avec ses propres lectures : utilisable depuis n'importe quel écran. */
@Component({
  selector: 'app-enrollment-dialog',
  imports: [DialogComponent, EnrollmentJourneyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './enrollment-dialog.component.html',
  styleUrl: './enrollment-dialog.component.css'
})
export class EnrollmentDialogComponent implements OnInit {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  /** Élève à inscrire ; vide pour créer ou rechercher un dossier. Son brouillon de cet appareil est repris. */
  readonly studentId = input('');
  readonly classId = input('');
  readonly title = input('Inscrire un élève');
  readonly returnFocusTo = input<HTMLElement | null>(null);
  readonly studentSaved = output<Student>();
  readonly chargesOpened = output<void>();
  readonly enrolled = output<Enrollment>();
  /** Toujours émis à la fermeture, inscription terminée ou non. */
  readonly closed = output<void>();
  private readonly access = inject(WorkspaceAccessService);
  private readonly studentsApi = inject(StudentService);
  private readonly years = inject(AcademicYearService);
  private readonly enrollmentsApi = inject(EnrollmentService);
  private readonly drafts = inject(EnrollmentDraftService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly students = signal<Student[]>([]);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly enrollments = signal<Enrollment[]>([]);
  protected readonly resumed = signal<EnrollmentDraft | null>(null);
  protected readonly journey = viewChild(EnrollmentJourneyComponent);

  ngOnInit(): void { this.load(); }

  protected load(): void {
    const [school, year] = [this.establishmentId(), this.academicYearId()];
    const can = (permission: string) => this.access.hasPermission(permission, school);
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      students: can('can_student_read') ? this.studentsApi.getAllStudents(school) : of([]),
      classes: can('can_school_class_read') ? this.years.getClasses(school, year) : of([]),
      enrollments: can('can_enrollment_read') ? this.enrollmentsApi.getEnrollments(school, year) : of([])
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ students, classes, enrollments }) => {
        const id = this.studentId();
        const enrolled = id && enrollments.some(item => item.studentId === id && isActiveEnrollment(item)) ? students.find(item => item.id === id) : null;
        if (enrolled) {
          this.toast.info(`${enrolled.firstName} ${enrolled.lastName} est déjà inscrit pour cette année.`);
          this.closed.emit();
          return;
        }
        this.students.set(students.filter(item => item.enabled && item.establishmentId === school));
        this.classes.set(classes.filter(item => item.enabled && item.establishmentId === school));
        this.enrollments.set(enrollments);
        this.resumed.set(id ? this.drafts.list(school, year).find(item => item.studentId === id) ?? null : null);
        this.loading.set(false);
      },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected close(): void {
    const journey = this.journey();
    if (journey) journey.saveAndClose(); else this.closed.emit();
  }

  protected onCreated(enrollment: Enrollment): void {
    this.toast.success('L’inscription a été enregistrée. Ses frais sont à régler dans Finances › Encaissement.');
    this.enrolled.emit(enrollment);
    this.closed.emit();
  }
}
