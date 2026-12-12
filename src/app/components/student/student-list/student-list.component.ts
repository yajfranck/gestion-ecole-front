import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { Component, computed, DestroyRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, forkJoin, of, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Enrollment } from '../../../models/enrollment/enrollment.model';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student } from '../../../models/student/student.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { StudentService } from '../../../service/student-service/student.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { StudentFormComponent } from '../student-form/student-form.component';
import { StudentGuardiansComponent } from '../student-guardians/student-guardians.component';

@Component({
  selector: 'app-student-list',
  imports: [PermissionDirective, TableActionDirective, TableActionsComponent, FormsModule, DialogComponent, StudentFormComponent, StudentGuardiansComponent],
  templateUrl: './student-list.component.html',
  styleUrl: './student-list.component.css'
})
export class StudentListComponent {
  protected readonly access = inject(WorkspaceAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StudentService);
  private readonly academicYearService = inject(AcademicYearService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private revision = 0;
  private requestedStudentId: string | null = null;
  private readonly params = toSignal(combineLatest([
    this.route.paramMap ?? of(this.route.snapshot.paramMap),
    this.route.queryParamMap ?? of(this.route.snapshot.queryParamMap)
  ]));
  protected readonly establishmentId = signal('');
  protected readonly pageSize = 20;
  protected readonly students = signal<Student[]>([]);
  protected readonly pageInfo = signal({ page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly searchTerm = signal('');
  protected readonly selectedStudent = signal<Student | null>(null);
  protected readonly editedStudent = signal<Student | null>(null);
  protected readonly editSaving = signal(false);
  protected profileTrigger: HTMLElement | null = null;
  protected editTrigger: HTMLElement | null = null;
  private readonly editForm = viewChild(StudentFormComponent);

  // La classe appartient à l'inscription de l'année en cours, pas au dossier de l'élève.
  protected readonly academicYear = computed(() => this.workspaceContext.current()?.academicYearId ?? '');
  protected readonly academicYearName = computed(() => this.workspaceContext.current()?.academicYearName ?? '');
  private readonly classes = signal<SchoolClass[]>([]);
  private readonly enrollments = signal<Enrollment[]>([]);
  protected readonly placementError = signal<string | null>(null);
  private placementRevision = 0;

  /** Classe de chaque élève inscrit pour l'année affichée. */
  protected readonly classNames = computed(() => {
    const names = new Map(this.classes().map((item) => [item.id, item.name]));
    const placements: Record<string, string> = {};
    for (const enrollment of this.enrollments()) {
      placements[enrollment.studentId] = names.get(enrollment.schoolClassId) ?? 'Classe indisponible';
    }
    return placements;
  });
  protected readonly filteredStudents = computed(() => {
    const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');
    const search = normalize(this.searchTerm().trim());
    return this.students().filter(student => !search || normalize(`${student.firstName} ${student.lastName} ${student.studentNumber}`).includes(search));
  });

  constructor() {
    effect(() => {
      const params = this.params();
      if (!params) return;
      untracked(() => {
        this.establishmentId.set(params[0].get('establishmentId') ?? '');
        this.requestedStudentId = params[1].get('studentId') ?? params[0].get('studentId');
        this.selectedStudent.set(null);
        this.editedStudent.set(null);
        this.searchTerm.set('');
        this.load();
        this.loadPlacements();
      });
    });
  }

  protected load(page = 0): void {
    const version = ++this.revision;
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(null);
    if (!this.access.hasPermission('can_student_read', this.establishmentId())) { this.isLoading.set(false); return; }
    this.request = this.api.getStudents(this.establishmentId(), page, this.pageSize).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (version !== this.revision) return;
        this.students.set(result.content.filter(student => student.enabled && student.establishmentId === this.establishmentId()));
        this.pageInfo.set({ page: result.page, first: result.first, last: result.last, totalElements: result.totalElements, totalPages: result.totalPages });
        this.isLoading.set(false);
        this.openRequestedStudent(version);
      },
      error: error => { if (version === this.revision) { this.loadError.set(apiError(error)); this.isLoading.set(false); } }
    });
  }

  private openRequestedStudent(version: number): void {
    const studentId = this.requestedStudentId;
    if (!studentId) return;
    this.requestedStudentId = null;
    const listed = this.students().find(student => student.id === studentId);
    if (listed) { this.selectedStudent.set(listed); return; }
    this.api.getStudent(this.establishmentId(), studentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: student => { if (version === this.revision) this.selectedStudent.set(student); },
      error: () => undefined
    });
  }

  /** Inscriptions et classes de l'année en cours : sans année ni droits, la colonne reste vide. */
  protected loadPlacements(): void {
    const version = ++this.placementRevision;
    this.classes.set([]);
    this.enrollments.set([]);
    this.placementError.set(null);
    const school = this.establishmentId();
    const year = this.academicYear();
    if (!school || !year) return;
    if (!this.access.hasAllPermissions(['can_enrollment_read', 'can_school_class_read'], school)) return;

    forkJoin({
      classes: this.academicYearService.getClasses(school, year),
      enrollments: this.enrollmentService.getEnrollments(school, year)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ classes, enrollments }) => {
        if (version !== this.placementRevision) return;
        this.classes.set(classes.filter((item) => item.establishmentId === school));
        this.enrollments.set(enrollments.filter((item) =>
          item.status !== 'CANCELLED' && item.establishmentId === school && item.academicYearId === year));
      },
      error: () => { if (version === this.placementRevision) this.placementError.set('Classes indisponibles. Actualisez la liste pour réessayer.'); }
    });
  }

  protected startEdit(student: Student, event: Event): void {
    if (!this.access.hasPermission('can_student_update', this.establishmentId())) return;
    this.editTrigger = event.currentTarget as HTMLElement;
    this.editedStudent.set(student);
  }

  /** La fenêtre ne se ferme que si le formulaire n'a pas de saisie en attente. */
  protected closeEdit(): void {
    if (this.editForm()?.canClose() === false) return;
    this.editedStudent.set(null);
  }

  /** Le dossier mis à jour remplace la ligne : la pagination et la recherche restent en place. */
  protected onStudentUpdated(student: Student): void {
    this.students.update((current) => current.map((item) => (item.id === student.id ? student : item)));
    if (this.selectedStudent()?.id === student.id) this.selectedStudent.set(student);
    this.editedStudent.set(null);
  }

  protected openProfile(student: Student, event: Event): void {
    this.profileTrigger = event.currentTarget as HTMLElement;
    this.selectedStudent.set(student);
  }
}
