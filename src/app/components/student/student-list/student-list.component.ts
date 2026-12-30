import { StudentRecordComponent } from '../student-record/student-record.component';
import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { Component, computed, DestroyRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, forkJoin, of, Subscription } from 'rxjs';
import { FEATURE_PERMISSIONS } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Enrollment } from '../../../models/enrollment/enrollment.model';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student, STUDENT_GENDER_LABELS } from '../../../models/student/student.model';
import { STUDENT_STATUS_LABELS, StudentStatus } from '../../../models/student/student-status.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { StudentService } from '../../../service/student-service/student.service';
import { apiError } from '../../../shared/api-error';
import { studentStatusError } from '../../../shared/student-status-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { StudentFormComponent } from '../student-form/student-form.component';
import { StudentStatusBadgeComponent } from '../student-status-badge/student-status-badge.component';
import { StudentStatusFormComponent } from '../student-status-form/student-status-form.component';
import { EnrollmentDialogComponent } from '../../enrollment/enrollment-dialog/enrollment-dialog.component';
import { ClassroomAssignmentComponent } from '../../enrollment/classroom-assignment/classroom-assignment.component';


@Component({
  selector: 'app-student-list',
  imports: [StudentRecordComponent, PaginationComponent, EnrollmentDialogComponent, PermissionDirective, TableActionDirective, TableActionsComponent, FormsModule, DialogComponent, StudentFormComponent, StudentStatusBadgeComponent, StudentStatusFormComponent, ClassroomAssignmentComponent],
  templateUrl: './student-list.component.html',
  styleUrl: './student-list.component.css'
})
export class StudentListComponent {
  protected readonly genderLabels = STUDENT_GENDER_LABELS;
  protected readonly access = inject(WorkspaceAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StudentService);
  private readonly academicYearService = inject(AcademicYearService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly toast = inject(ToastService);
  private request?: Subscription;
  private revision = 0;
  private requestedStudentId: string | null = null;
  private readonly params = toSignal(combineLatest([
    this.route.paramMap ?? of(this.route.snapshot.paramMap),
    this.route.queryParamMap ?? of(this.route.snapshot.queryParamMap)
  ]));
  protected readonly establishmentId = signal('');
  protected readonly pageSize = DEFAULT_PAGE_SIZE;
  protected readonly students = signal<Student[]>([]);
  protected readonly pageInfo = signal({ page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Saisie en cours ; `searchTerm` n'est appliqué qu'au clic sur Rechercher (ou Entrée). */
  protected readonly searchDraft = signal('');
  protected readonly searchTerm = signal('');
  protected readonly selectedStudent = signal<Student | null>(null);
  protected readonly editedStudent = signal<Student | null>(null);
  protected readonly editSaving = signal(false);
  /** Élève dont une action est en cours : bloque les doubles envois. */
  protected readonly pendingId = signal<string | null>(null);
  protected profileTrigger: HTMLElement | null = null;
  protected editTrigger: HTMLElement | null = null;
  private readonly editForm = viewChild(StudentFormComponent);

  // La classe appartient à l'inscription de l'année en cours, pas au dossier de l'élève.
  protected readonly academicYear = computed(() => this.workspaceContext.current()?.academicYearId ?? '');
  protected readonly academicYearName = computed(() => this.workspaceContext.current()?.academicYearName ?? '');
  protected readonly classes = signal<SchoolClass[]>([]);
  private readonly enrollments = signal<Enrollment[]>([]);
  protected readonly placementError = signal<string | null>(null);
  private placementRevision = 0;
  private readonly placementsLoaded = signal(false);
  protected readonly currentYear = computed(() => { const year = this.workspaceContext.academicYear(); return year?.id === this.academicYear() ? year : null; });
  /** Motif affiché dans le dossier quand la classe ne peut pas être lue. */
  protected readonly placementsDenied = computed(() => this.canFilterByClass() ? this.placementError() : 'La consultation des inscriptions n’est pas autorisée pour votre compte.');

  /** Classe de chaque élève inscrit pour l'année affichée. */
  protected readonly classNames = computed(() => {
    const names = new Map(this.classes().map((item) => [item.id, item.name]));
    const placements: Record<string, string> = {};
    for (const enrollment of this.enrollments()) {
      placements[enrollment.studentId] = names.get(enrollment.schoolClassId) ?? 'Classe indisponible';
    }
    return placements;
  });
  /** Rattachement à une salle : sélection conservée entre les pages, 100 élèves au plus. */
  protected readonly maxSelection = 100;
  protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly assignmentOpen = signal(false);
  protected readonly assignmentClassId = signal('');
  protected readonly assignmentStudentIds = signal<readonly string[]>([]);
  protected assignmentTrigger: HTMLElement | null = null;
  private assignmentDone = false;
  protected readonly canAssign = computed(() => !!this.academicYear()
    && this.access.hasAllPermissions(['can_enrollment_read', 'can_enrollment_update', 'can_school_class_read'], this.establishmentId()));
  /** Filtre par classe : élèves inscrits dans la classe pour l'année affichée (lecture des inscriptions requise). */
  protected readonly classFilter = signal('');
  protected readonly canFilterByClass = computed(() => !!this.academicYear()
    && this.access.hasAllPermissions(['can_enrollment_read', 'can_school_class_read'], this.establishmentId()));
  protected readonly classFilterName = computed(() => this.classes().find(item => item.id === this.classFilter())?.name ?? '');
  /** Vide : tous les dossiers non archivés. Sans objet avec une classe, dont la liste ne porte pas le statut. */
  protected readonly statusFilter = signal<StudentStatus | ''>('');
  protected readonly statusOptions = Object.entries(STUDENT_STATUS_LABELS) as [StudentStatus, string][];
  protected readonly statusStudent = signal<Student | null>(null);
  protected readonly statusSaving = signal(false);
  protected statusTrigger: HTMLElement | null = null;
  protected readonly hasFilters = computed(() => !!this.searchTerm().trim() || !!this.classFilter() || !!this.statusFilter());
  protected readonly resultCount = computed(() => this.pageInfo().totalElements);
  protected readonly canEnroll = computed(() => !!this.academicYear() && this.access.allows(FEATURE_PERMISSIONS.enrollmentJourney, this.establishmentId()));
  /** Parcours d'inscription ouvert ; identifiant vide pour un nouveau dossier. */
  protected readonly enrolling = signal<{ studentId: string } | null>(null);
  protected enrollTrigger: HTMLElement | null = null;
  private lastYear: string | null = null;


  constructor() {
    // Changement d'année : la sélection et la fenêtre de rattachement appartiennent à l'ancien contexte.
    effect(() => {
      const year = this.academicYear();
      untracked(() => {
        this.resetAssignment();
        this.enrolling.set(null);
        const changed = this.lastYear !== null && this.lastYear !== year;
        this.lastYear = year;
        if (!changed) return;
        // La classe filtrée appartient à l'ancienne année : on la retire et on relit les classes de la nouvelle.
        const filtered = !!this.classFilter();
        this.classFilter.set('');
        this.loadPlacements();
        if (filtered) this.load();
      });
    });
    effect(() => {
      const params = this.params();
      if (!params) return;
      untracked(() => {
        this.establishmentId.set(params[0].get('establishmentId') ?? '');
        this.requestedStudentId = params[1].get('studentId') ?? params[0].get('studentId');
        this.selectedStudent.set(null);
        this.editedStudent.set(null);
        this.statusStudent.set(null);
        this.searchDraft.set('');
        this.searchTerm.set('');
        this.classFilter.set('');
        this.statusFilter.set('');
        this.resetAssignment();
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
    const school = this.establishmentId();
    const classId = this.classFilter();
    if (classId) {
      const year = this.academicYear();
      this.request = this.enrollmentService.searchClassStudents(school, year, classId, this.searchTerm(), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: roster => {
          if (version !== this.revision) return;
          // La liste de classe ne porte que l'identité : le dossier complet est relu avant modification.
          this.students.set(roster.content.map(item => ({ ...item, establishmentId: school, enabled: true })));
          this.pageInfo.set({ page: roster.page, first: roster.first, last: roster.last, totalElements: roster.totalElements, totalPages: roster.totalPages });
          this.isLoading.set(false);
          this.openRequestedStudent(version);
        },
        error: error => { if (version === this.revision) { this.loadError.set(apiError(error)); this.isLoading.set(false); } }
      });
      return;
    }
    this.request = this.api.getStudents(school, page, this.pageSize, this.searchTerm(), this.statusFilter()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (version !== this.revision) return;
        this.students.set(result.content.filter(student => (student.enabled || this.statusFilter() === 'ARCHIVED') && student.establishmentId === this.establishmentId()));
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
    this.placementsLoaded.set(false);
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
        this.placementsLoaded.set(true);
      },
      error: () => { if (version === this.placementRevision) this.placementError.set('Classes indisponibles. Actualisez la liste pour réessayer.'); }
    });
  }

  protected startEdit(student: Student, event: Event): void {
    if (!this.access.hasPermission('can_student_update', this.establishmentId())) return;
    this.editTrigger = event.currentTarget as HTMLElement;
    if (this.pendingId()) return;
    this.pendingId.set(student.id);
    // Une ligne de liste ne porte jamais la santé : la fiche complète est relue avant modification.
    const [school, version] = [this.establishmentId(), this.revision];
    this.api.getStudent(school, student.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: full => { this.pendingId.set(null); if (version === this.revision && school === this.establishmentId()) this.editedStudent.set(full); },
      error: error => { this.pendingId.set(null); if (version === this.revision) this.toast.error(apiError(error)); }
    });
  }

  protected archive(student: Student): void {
    const school = this.establishmentId();
    if (this.pendingId() || !this.access.hasPermission('can_student_delete', school)) return;
    const name = `${student.firstName} ${student.lastName}`;
    this.confirmation.confirm(`Archiver le dossier de ${name} ? Il ne sera plus proposé dans les listes ; son historique est conservé.`, () => {
      this.pendingId.set(student.id);
      this.api.archiveStudent(school, student.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.pendingId.set(null);
          this.toast.success(`Le dossier de ${name} est archivé.`);
          if (school !== this.establishmentId()) return;
          this.toggleSelection(student.id, false);
          const page = this.pageInfo().page;
          this.load(this.students().length === 1 && page > 0 ? page - 1 : page);
        },
        error: (error: unknown) => {
          this.pendingId.set(null);
          this.toast.error(studentStatusError(error, name));
        }
      });
    }, 'Archiver le dossier');
  }

  /** Certificat proposé pour un élève inscrit cette année, ou si le compte ne peut pas lire les inscriptions. */
  /** `undefined` tant que les inscriptions de l'année ne sont pas lues. */
  protected enrollmentOf(studentId: string): Enrollment | null | undefined {
    return this.placementsLoaded() ? this.enrollments().find(item => item.studentId === studentId) ?? null : undefined;
  }

  protected canCertify(student: Student): boolean {
    const school = this.establishmentId();
    return !!this.academicYear()
      && this.access.hasAnyPermission(['can_enrollment_certificate_read', 'can_enrollment_certificate_send'], school)
      && (!this.access.hasPermission('can_enrollment_read', school) || student.id in this.classNames());
  }

  /** Applique la saisie : le serveur recherche dans la classe choisie ou dans tout l'établissement. */
  protected submitSearch(): void {
    this.searchTerm.set(this.searchDraft().trim());
    this.load(0);
  }

  protected onClassFilter(classId: string): void {
    // Le choix d'une classe applique aussi la saisie en attente, pour que la liste corresponde aux champs affichés.
    this.searchTerm.set(this.searchDraft().trim());
    this.classFilter.set(classId);
    if (classId) this.statusFilter.set('');
    this.load(0);
  }

  protected onStatusFilter(status: StudentStatus | ''): void {
    this.searchTerm.set(this.searchDraft().trim());
    this.statusFilter.set(status);
    this.load(0);
  }

  /** Une ligne de classe ne porte pas le statut : le dossier est relu avant de proposer les changements. */
  protected startStatusChange(student: Student, event: Event): void {
    const school = this.establishmentId();
    if (this.pendingId() || !this.access.hasPermission('can_student_status_update', school)) return;
    this.statusTrigger = event.currentTarget as HTMLElement;
    if (student.status) { this.statusStudent.set(student); return; }
    const version = this.revision;
    this.pendingId.set(student.id);
    this.api.getStudent(school, student.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: full => { this.pendingId.set(null); if (version === this.revision) this.statusStudent.set(full); },
      error: error => { this.pendingId.set(null); if (version === this.revision) this.toast.error(apiError(error)); }
    });
  }

  /** Le dossier peut quitter la liste filtrée : la page est relue, en reculant si elle devient vide. */
  protected onStatusChanged(student: Student): void {
    this.statusStudent.set(null);
    this.toast.success(`Dossier de ${student.firstName} ${student.lastName} : statut « ${student.status ? STUDENT_STATUS_LABELS[student.status] : 'modifié'} ».`);
    if (student.status !== 'ACTIVE') this.toggleSelection(student.id, false);
    const page = this.pageInfo().page;
    this.load(this.students().length === 1 && page > 0 ? page - 1 : page);
  }

  protected clearFilters(): void {
    this.searchDraft.set('');
    this.searchTerm.set('');
    this.classFilter.set('');
    this.statusFilter.set('');
    this.load(0);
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
    this.toast.success(`Le dossier de ${student.firstName} ${student.lastName} a été modifié.`);
  }

  protected openProfile(student: Student, event: Event): void {
    this.profileTrigger = event.currentTarget as HTMLElement;
    this.selectedStudent.set(student);
  }

  /** Un dossier actif sans inscription connue pour l'année peut être inscrit. */
  protected canEnrollStudent(student: Student): boolean {
    return this.canEnroll() && student.enabled && this.enrollmentOf(student.id) === null && student.status !== 'TRANSFERRED' && student.status !== 'LEFT';
  }

  protected startEnrollment(event: Event, studentId = ''): void {
    if (!this.canEnroll()) return;
    this.enrollTrigger = event.currentTarget as HTMLElement;
    this.enrolling.set({ studentId });
  }

  protected refresh(): void {
    this.load(this.pageInfo().page);
    this.loadPlacements();
  }

  protected closeEnrollment(): void {
    this.enrolling.set(null);
    this.refresh();
  }

  protected onEnrollmentChanged(enrollment: Enrollment): void {
    this.enrollments.update(items => items.map(item => item.id === enrollment.id ? enrollment : item));
  }

  protected toggleSelection(studentId: string, checked: boolean): void {
    this.selectedIds.update(current => {
      const next = new Set(current);
      if (checked && next.size < this.maxSelection) next.add(studentId); else if (!checked) next.delete(studentId);
      return next;
    });
  }

  protected openAssignment(event: Event): void {
    const ids = [...this.selectedIds()];
    if (!this.canAssign() || !ids.length) return;
    this.assignmentTrigger = event.currentTarget as HTMLElement;
    // Classe proposée : celle de l'inscription commune aux élèves cochés, sinon au choix.
    const classIds = new Set(this.enrollments().filter(item => ids.includes(item.studentId)).map(item => item.schoolClassId));
    const [only] = classIds;
    this.assignmentClassId.set(classIds.size === 1 && this.classes().some(item => item.id === only) ? only : '');
    this.assignmentStudentIds.set(ids);
    this.assignmentDone = false;
    this.assignmentOpen.set(true);
  }

  protected onAssigned(): void { this.assignmentDone = true; }

  protected closeAssignment(): void {
    this.assignmentOpen.set(false);
    if (this.assignmentDone) this.selectedIds.set(new Set());
    this.assignmentDone = false;
  }

  private resetAssignment(): void {
    this.selectedIds.set(new Set());
    this.assignmentOpen.set(false);
    this.assignmentClassId.set('');
    this.assignmentStudentIds.set([]);
    this.assignmentDone = false;
  }
}
