import { Component, computed, DestroyRef, inject, input, linkedSignal, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CampusAccessService } from '../../../core/campus-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { ClassroomAssignmentResult } from '../../../models/classroom-assignment/classroom-assignment.model';
import { Classroom } from '../../../models/classroom/classroom.model';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { apiError } from '../../../shared/api-error';
import { classroomSeatsLabel } from '../../../shared/classroom-seats';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';
import { EnrollmentDialogComponent } from '../../enrollment/enrollment-dialog/enrollment-dialog.component';
import { ClassroomAssignmentComponent } from '../../enrollment/classroom-assignment/classroom-assignment.component';

export type ClassStudentsView = 'list' | 'assign';

/** Élèves inscrits dans une classe et rattachement aux salles, affichés dans une fenêtre. */
@Component({
  selector: 'app-school-class-detail',
  imports: [FormsModule, EnrollmentDialogComponent, RouterLink, PaginationComponent, ClassroomAssignmentComponent],
  templateUrl: './school-class-detail.component.html',
  styleUrl: './school-class-detail.component.css'
})
export class SchoolClassDetailComponent implements OnInit {
  private readonly campusAccess = inject(CampusAccessService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly roomsApi = inject(ClassroomService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly schoolClassId = input.required<string>();
  /** `unassignedStudentCount` de /classes ; absent si la liste des classes ne le fournit pas. */
  readonly unassignedStudentCount = input<number | null | undefined>(null);
  readonly initialView = input<ClassStudentsView>('list');
  readonly assigned = output<ClassroomAssignmentResult>();
  protected readonly view = linkedSignal(() => this.initialView());
  /** Élève choisi depuis la liste ; vide pour rattacher tous les élèves sans salle. */
  protected readonly chosenStudentIds = signal<readonly string[]>([]);
  protected readonly search = signal('');
  /** Vide : toutes les salles ; `none` : élèves sans salle ; sinon identifiant de la salle. */
  protected readonly room = signal('');
  protected readonly classrooms = signal<Classroom[]>([]);
  protected readonly roomsError = signal<string | null>(null);
  protected readonly canAssign = computed(() => this.access.hasPermission('can_enrollment_read', this.establishmentId()) && this.access.hasPermission('can_enrollment_update', this.establishmentId()));
  protected readonly canEnroll = computed(() => this.access.hasPermission('can_enrollment_create', this.establishmentId()));
  protected readonly canReadStudent = computed(() => this.access.hasPermission('can_student_read', this.establishmentId()));
  protected readonly enrolling = signal(false);
  protected readonly pages = serverPages({
    scope: () => this.access.hasPermission('can_enrollment_read', this.establishmentId()) ? `${this.establishmentId()}/${this.academicYearId()}/${this.schoolClassId()}` : null,
    filters: () => ({ search: this.search().trim(), room: this.room() }),
    load: (filters, page) => this.enrollmentService.searchClassStudents(this.establishmentId(), this.academicYearId(), this.schoolClassId(), filters.search, page, filters.room)
  });
  protected readonly studentError = computed(() => this.pages.error() ? apiError(this.pages.error()) : null);
  private roomsRevision = 0;

  ngOnInit(): void { this.loadRooms(); }

  protected roomLabel(room: Classroom): string { return classroomSeatsLabel(room, this.campusAccess.available(room.establishmentId)); }

  protected assign(studentId?: string): void {
    this.chosenStudentIds.set(studentId ? [studentId] : []);
    this.view.set('assign');
  }

  /** Les places et la liste changent après un rattachement : relire salles et élèves. */
  protected onAssigned(result: ClassroomAssignmentResult): void {
    this.loadRooms();
    this.pages.reload();
    if (this.chosenStudentIds().length) this.view.set('list');
    this.assigned.emit(result);
  }

  protected closeEnrollment(): void {
    this.enrolling.set(false);
    this.loadRooms();
    this.pages.reload();
  }

  protected loadRooms(): void {
    if (!this.access.hasPermission('can_school_class_read', this.establishmentId())) return;
    const revision = ++this.roomsRevision;
    this.roomsError.set(null);
    this.roomsApi.list(this.establishmentId(), this.academicYearId(), this.schoolClassId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rooms => {
        if (revision !== this.roomsRevision) return;
        this.classrooms.set(rooms.filter(room => room.enabled && room.establishmentId === this.establishmentId() && room.academicYearId === this.academicYearId() && room.schoolClassId === this.schoolClassId()));
      },
      error: (error: unknown) => { if (revision === this.roomsRevision) this.roomsError.set(apiError(error)); }
    });
  }
}
