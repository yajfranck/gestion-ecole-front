import { apiError } from '../../../shared/api-error';
import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { PaymentReceiptDownloadComponent } from '../../tuition/payment-receipt-download/payment-receipt-download.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { formatMoney } from '../../../shared/tuition';
import { DatePipe } from '@angular/common';
import { EnrollmentDraft } from '../../../models/enrollment/enrollment-draft.model';
import { EnrollmentTableRow } from '../../../models/enrollment/enrollment-table-row.model';
import { EnrollmentDraftService } from '../../../service/enrollment-draft-service/enrollment-draft.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { EnrollmentCertificateComponent } from '../enrollment-certificate/enrollment-certificate.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { EnrollmentJourneyComponent } from '../enrollment-journey/enrollment-journey.component';
import { ToastService } from '../../../service/toast-service/toast.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, forkJoin, of, Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Enrollment, EnrollmentCreation, EnrollmentPaymentStatus, isActiveEnrollment } from '../../../models/enrollment/enrollment.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student } from '../../../models/student/student.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { StudentService } from '../../../service/student-service/student.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { classroomFull, classroomSeatsLabel } from '../../../shared/classroom-seats';
import { Classroom } from '../../../models/classroom/classroom.model';
import { CampusAccessService } from '../../../core/campus-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { FEATURE_PERMISSIONS } from '../../../core/feature-permissions';
import { subscriptionError } from '../../../shared/subscription-error';

const PAYMENT_STATUS_LABELS: Readonly<Record<EnrollmentPaymentStatus, string>> = {
  NO_FEES: 'Aucun frais à régler', PAID: 'Frais réglés', PARTIALLY_PAID: 'Frais réglés en partie', UNPAID: 'Frais non réglés'
};

/** L'état vient des soldes actuels ; sans droit de les lire, seule la décision prise à l'inscription est connue. */
function paymentProgress(enrollment: Enrollment): string {
  const status = enrollment.paymentStatus;
  if (!status) return enrollment.advanceAccepted ? 'Inscription confirmée · avance acceptée' : 'Inscription confirmée';
  const settled = status === 'PAID' || status === 'NO_FEES';
  return PAYMENT_STATUS_LABELS[status] + (enrollment.advanceAccepted && !settled ? ' · avance acceptée' : '');
}

@Component({
  selector: 'app-enrollment-workspace',
  imports: [PaginationComponent, PaymentReceiptDownloadComponent, TableActionDirective, TableActionsComponent, FormModalComponent, PermissionDirective, FormsModule, RouterLink, EnrollmentJourneyComponent, DialogComponent, DatePipe, EnrollmentCertificateComponent],
  templateUrl: './enrollment-workspace.component.html',
  styleUrl: './enrollment-workspace.component.css'
})
export class EnrollmentWorkspaceComponent {
  private readonly campusAccess = inject(CampusAccessService);
  private readonly toast = inject(ToastService);
  private readonly drafts = inject(EnrollmentDraftService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  protected readonly certificateRow = signal<EnrollmentTableRow | null>(null);
  protected certificateTrigger: HTMLElement | null = null;
  protected readonly yearName = computed(() => {
    const context = this.workspaceContext.current();
    return context?.academicYearId === this.academicYearId() ? context.academicYearName ?? '' : '';
  });
  private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly formatMoney = formatMoney;
  protected readonly journeyOpen = signal(false);
  protected readonly activeDraft = signal<EnrollmentDraft | null>(null);
  protected readonly journey = viewChild<EnrollmentJourneyComponent>('journeyEditor');
  protected journeyTrigger: HTMLElement | null = null;
  protected readonly pendingDrafts = computed(() => this.drafts.list(this.establishmentId(), this.academicYearId()).filter(draft => !draft.studentId || !this.hasEnrollment(draft.studentId)));
  protected readonly canStart = computed(() => this.access.hasPermission('can_student_read', this.establishmentId()) && this.access.hasAnyPermission(['can_student_create', 'can_enrollment_create', 'can_guardian_link'], this.establishmentId()));
  private readonly destroyRef = inject(DestroyRef);
  private loadRevision = 0;
  private loadSubscription?: Subscription;
  private readonly classroomService = inject(ClassroomService);
  protected readonly access = inject(WorkspaceAccessService);
  protected readonly financePermission = FEATURE_PERMISSIONS.finance;
  protected readonly roomsByClass = signal<Record<string, Classroom[]>>({});
  protected readonly roomsError = signal<string | null>(null);
  protected readonly changingId = signal<string | null>(null);
  protected readonly moving = signal(false);
  protected targetRoomId = '';
  protected requestedClassroomId = '';
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(combineLatest([this.route.paramMap, this.route.queryParamMap]));
  private readonly academicYearService = inject(AcademicYearService);
  private readonly studentService = inject(StudentService);
  private readonly enrollmentService = inject(EnrollmentService);

  protected readonly establishmentId = signal('');
  protected readonly academicYearId = signal('');
  protected readonly students = signal<Student[]>([]);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly enrollments = signal<Enrollment[]>([]);
  protected readonly enrollmentRows = computed<EnrollmentTableRow[]>(() => {
    const rows: EnrollmentTableRow[] = this.pendingDrafts().map(draft => ({
      key: `draft-${draft.id}`, status: 'IN_PROGRESS', draft, enrollment: null,
      studentName: `${draft.identity.firstName} ${draft.identity.lastName}`.trim() || 'Nouveau dossier',
      studentId: draft.studentId, schoolClassId: draft.selection.schoolClassId || null,
      className: draft.selection.schoolClassId ? this.classNameFor(draft.selection.schoolClassId) : 'À choisir',
      roomName: this.roomsByClass()[draft.selection.schoolClassId]?.find(room => room.id === draft.selection.classroomId)?.name ?? (draft.selection.classroomId ? 'À confirmer' : 'À choisir'),
      progress: draft.step === 1 ? 'Identité à compléter' : draft.step === 2 ? 'Tuteur à vérifier' : 'Classe et règlement à finaliser',
      updatedAt: draft.updatedAt
    }));
    if (this.access.hasPermission('can_enrollment_read', this.establishmentId())) {
      rows.push(...this.enrollments().map(enrollment => {
        const cancelled = enrollment.status === 'CANCELLED';
        return {
          key: `enrollment-${enrollment.id}`, status: cancelled ? 'CANCELLED' as const : 'COMPLETED' as const, draft: null, enrollment,
          studentName: this.studentNameFor(enrollment.studentId), studentId: enrollment.studentId,
          schoolClassId: enrollment.schoolClassId, className: this.classNameFor(enrollment.schoolClassId), roomName: this.roomNameFor(enrollment),
          progress: cancelled
            ? `Inscription annulée${enrollment.cancellationReason ? ` · ${enrollment.cancellationReason}` : ''}`
            : paymentProgress(enrollment),
          updatedAt: (cancelled ? enrollment.cancelledAt || enrollment.createdAt : enrollment.createdAt) || null
        };
      }));
    }
    return rows.sort((left, right) => (Date.parse(right.updatedAt ?? '') || 0) - (Date.parse(left.updatedAt ?? '') || 0));
  });
  protected readonly enrollmentPages = paginate(this.enrollmentRows);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly lastEnrollment = signal<EnrollmentCreation | null>(null);

  protected studentId = '';
  protected schoolClassId = '';
  private requestedStudentId = '';
  private requestedClassId = '';

  constructor() {
    this.toast.connect(this.successMessage, 'success');
    effect(() => {
      const params = this.params();
      if (!params) return;
      untracked(() => {
        this.establishmentId.set(params[0].get('establishmentId') ?? '');
        this.academicYearId.set(params[0].get('academicYearId') ?? '');
        this.requestedStudentId = params[1].get('studentId') ?? '';
        this.requestedClassId = params[1].get('classId') ?? '';
        this.requestedClassroomId = params[1].get('classroomId') ?? '';
        this.studentId = ''; this.schoolClassId = ''; this.lastEnrollment.set(null); this.successMessage.set(null); this.actionError.set(null);
        this.changingId.set(null); this.journeyOpen.set(false); this.activeDraft.set(null); this.load();
      });
    });
  }

  protected load(): void {
    const version = ++this.loadRevision;
    this.loadSubscription?.unsubscribe();
    this.isLoading.set(true); this.loadError.set(null); this.roomsByClass.set({});
    const establishmentId = this.establishmentId();
    const yearId = this.academicYearId();
    this.loadSubscription = forkJoin({ students: this.access.hasPermission('can_student_read', establishmentId) ? this.studentService.getAllStudents(establishmentId) : of([]),
      classes: this.access.hasPermission('can_school_class_read', establishmentId) ? this.academicYearService.getClasses(establishmentId, yearId) : of([]),
      enrollments: this.access.hasPermission('can_enrollment_read', establishmentId) ? this.enrollmentService.getEnrollments(establishmentId, yearId) : of([])
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ students, classes, enrollments }) => {
        if (version !== this.loadRevision) return;
        this.students.set(students.filter((student) => student.enabled && student.establishmentId === establishmentId));
        this.classes.set(classes.filter((item) => item.enabled && item.establishmentId === establishmentId));
        this.enrollments.set(enrollments); this.loadRoomsForEnrollments(enrollments); this.preselectRequestedStudent(); this.isLoading.set(false);
      }, error: (error: unknown) => { if (version === this.loadRevision) this.failLoad(error); }
    });
  }

  protected startJourney(event: Event, draft: EnrollmentDraft | null = null): void {
    if (!this.canStart()) return;
    this.journeyTrigger = event.currentTarget as HTMLElement;
    this.successMessage.set(null);
    this.actionError.set(null);
    this.activeDraft.set(draft);
    this.journeyOpen.set(true);
  }

  protected removeDraft(draft: EnrollmentDraft): void {
    this.confirmation.confirm('Supprimer ce brouillon ? Les informations de l’élève et les tuteurs déjà enregistrés seront conservés.', () => {
      if (!this.drafts.remove(this.establishmentId(), this.academicYearId(), draft.id)) this.toast.error('Impossible de supprimer ce brouillon sur cet appareil.');
    }, 'Supprimer le brouillon');
  }

  protected onCreated(enrollment: EnrollmentCreation): void {
    this.journeyOpen.set(false);
    this.activeDraft.set(null);
    this.studentId = '';
    this.schoolClassId = '';
    this.lastEnrollment.set(enrollment);
    this.successMessage.set('L’inscription et ses règlements ont été enregistrés.');
    this.load();
  }

  protected onStudentSaved(student: Student): void {
    if (student.establishmentId !== this.establishmentId()) return;
    this.students.update(students => [...students.filter(item => item.id !== student.id), student]);
  }

  private loadRoomsForEnrollments(enrollments: Enrollment[]): void {
    if (!this.access.hasPermission('can_school_class_read', this.establishmentId())) return;
    const version = this.loadRevision;
    this.roomsError.set(null);
    for (const classId of new Set(enrollments.map((item) => item.schoolClassId))) {
      this.classroomService.list(this.establishmentId(), this.academicYearId(), classId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (rooms) => { if (version !== this.loadRevision) return; this.roomsByClass.update((current) => ({ ...current, [classId]: rooms.filter((room) => room.enabled && room.schoolClassId === classId && room.establishmentId === this.establishmentId() && room.academicYearId === this.academicYearId()) })); },
        error: () => { if (version === this.loadRevision) this.roomsError.set('Certaines salles sont indisponibles. Actualisez les inscriptions pour réessayer.'); }
      });
    }
  }

  protected roomNameFor(enrollment: Enrollment): string {
    return this.roomsByClass()[enrollment.schoolClassId]?.find((room) => room.id === enrollment.classroomId)?.name ?? 'Salle indisponible';
  }

  // Places calculées par le serveur ; la salle actuelle de l'élève reste toujours sélectionnable.
  protected roomFull(room: Classroom, enrollment: Enrollment): boolean {
    return room.id !== enrollment.classroomId && classroomFull(room);
  }

  protected roomLabel(room: Classroom): string { return classroomSeatsLabel(room, this.campusAccess.available(room.establishmentId)); }

  protected startChangingRoom(enrollment: Enrollment): void {
    if (!this.access.hasPermission('can_enrollment_update', this.establishmentId()) || enrollment.status === 'CANCELLED') return;
    // La salle actuelle peut avoir été désactivée : ne pas présélectionner une valeur absente du sélecteur.
    const rooms = this.roomsByClass()[enrollment.schoolClassId] ?? [];
    this.targetRoomId = rooms.some((room) => room.id === enrollment.classroomId) ? enrollment.classroomId : '';
    this.changingId.set(enrollment.id); this.actionError.set(null);
  }

  protected changeRepeating(enrollment: Enrollment): void {
    if (this.moving() || !this.access.hasPermission('can_enrollment_update', this.establishmentId())) return;
    this.moving.set(true);
    this.enrollmentService.changeRepeating(this.establishmentId(), this.academicYearId(), enrollment.id, !enrollment.repeating)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.enrollments.update(items => items.map(item => item.id === updated.id ? { ...updated, paymentStatus: item.paymentStatus } : item));
          this.moving.set(false);
          this.toast.success(`${this.studentNameFor(updated.studentId)} est ${updated.repeating ? 'indiqué comme redoublant' : 'indiqué comme non redoublant'}.`);
        },
        error: (error: unknown) => { this.moving.set(false); this.toast.error(apiError(error)); }
      });
  }

  protected changeRoom(enrollment: Enrollment): void {
    if (this.moving() || !this.access.hasPermission('can_enrollment_update', this.establishmentId()) || enrollment.status === 'CANCELLED') return;
    const targetRoom = this.roomsByClass()[enrollment.schoolClassId]?.find((room) => room.id === this.targetRoomId);
    if (!targetRoom) {
      this.actionError.set('Choisissez une salle active de cette classe avant d’enregistrer.');
      return;
    }
    if (this.roomFull(targetRoom, enrollment)) {
      this.actionError.set('La salle choisie a atteint sa capacité maximale. Choisissez une autre salle.');
      return;
    }
    this.moving.set(true); this.actionError.set(null);
    this.enrollmentService.changeClassroom(this.establishmentId(), this.academicYearId(), enrollment.id, this.targetRoomId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => { this.enrollments.update((items) => items.map((item) => item.id === updated.id ? updated : item)); this.changingId.set(null); this.moving.set(false); this.toast.success(`${this.studentNameFor(updated.studentId)} est maintenant dans la salle « ${targetRoom.name} ».`); this.loadRoomsForEnrollments([updated]); },
      error: (error: unknown) => { this.actionError.set(error instanceof HttpErrorResponse && error.status === 409 ? 'La salle a peut-être atteint sa capacité ou un conflit empêche le changement. Actualisez les inscriptions avant de réessayer.' : this.errorMessage(error)); this.moving.set(false); }
    });
  }

  protected hasEnrollment(studentId: string): boolean {
    return this.enrollments().some((enrollment) => enrollment.studentId === studentId && isActiveEnrollment(enrollment));
  }

  // Ne préremplit que des élèves/classes connus ; l'élève ne doit pas être déjà inscrit.
  private preselectRequestedStudent(): void {
    const id = this.requestedStudentId;
    const classId = this.requestedClassId;
    this.requestedStudentId = '';
    this.requestedClassId = '';
    if (id && this.hasEnrollment(id)) { this.toast.info(`${this.studentNameFor(id)} est déjà inscrit pour cette année.`); return; }
    if (classId && this.classes().some((item) => item.id === classId)) {
      this.schoolClassId = classId;
    }
    if (id && this.students().some((student) => student.id === id) && !this.hasEnrollment(id)) {
      this.studentId = id;
    }
    if ((this.studentId || this.schoolClassId) && this.canStart()) this.journeyOpen.set(true);
  }

  protected studentNameFor(studentId: string): string {
    const student = this.students().find((item) => item.id === studentId);
    return student ? `${student.firstName} ${student.lastName}` : 'Élève indisponible';
  }

  protected classNameFor(schoolClassId: string): string {
    return this.classes().find((item) => item.id === schoolClassId)?.name ?? 'Classe indisponible';
  }

  private failLoad(error: unknown): void {
    this.loadError.set(this.errorMessage(error));
    this.isLoading.set(false);
  }

  private errorMessage(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) return 'Votre compte ne dispose pas de l’autorisation nécessaire pour cette opération.';
      if (error.status === 404) return 'Cet élève ou cette classe est absent ou inaccessible.';
      if (error.status === 409) return 'Cet élève est déjà inscrit pour cette année scolaire.';
    }
    return 'Impossible de charger ou d’enregistrer ces informations. Vérifiez le serveur puis réessayez.';
  }

  protected openCertificate(row: EnrollmentTableRow, event: Event): void {
    if (!row.studentId) return;
    this.certificateTrigger = event.currentTarget as HTMLElement;
    this.certificateRow.set(row);
  }

  protected studentNumber(id: string | null | undefined): string {
    return this.students().find(student => student.id === id)?.studentNumber ?? '';
  }
}
