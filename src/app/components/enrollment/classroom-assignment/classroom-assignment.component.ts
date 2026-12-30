import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { CampusAccessService } from '../../../core/campus-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type {
  ClassroomAssignmentCandidate, ClassroomAssignmentProblem, ClassroomAssignmentResult
} from '../../../models/classroom-assignment/classroom-assignment.model';
import type { Classroom } from '../../../models/classroom/classroom.model';
import { ClassroomAssignmentService } from '../../../service/classroom-assignment-service/classroom-assignment.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { EnrollmentDialogComponent } from '../enrollment-dialog/enrollment-dialog.component';
import { apiError } from '../../../shared/api-error';
import { classroomFull, classroomSeatsLabel } from '../../../shared/classroom-seats';

const MAX_BATCH = 100;

/**
 * Rattache des élèves déjà inscrits dans la classe à une salle. Deux modes : sans `studentIds`,
 * les inscrits de la classe (paginés) ; avec `studentIds`, exactement les élèves cochés ailleurs.
 */
@Component({
  selector: 'app-classroom-assignment',
  imports: [PaginationComponent, MoneyPipe, FormsModule, EnrollmentDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './classroom-assignment.component.html',
  styleUrl: './classroom-assignment.component.css'
})
export class ClassroomAssignmentComponent {
  private readonly campusAccess = inject(CampusAccessService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly api = inject(ClassroomAssignmentService);
  private readonly roomsApi = inject(ClassroomService);
  private readonly destroyRef = inject(DestroyRef);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly schoolClassId = input.required<string>();
  readonly studentIds = input<readonly string[]>([]);
  readonly assigned = output<ClassroomAssignmentResult>();

  protected readonly pageSize = DEFAULT_PAGE_SIZE;
  protected readonly rooms = signal<Classroom[]>([]);
  protected readonly roomId = signal('');
  protected readonly roomsError = signal<string | null>(null);
  protected readonly candidates = signal<ClassroomAssignmentCandidate[]>([]);
  protected readonly pageInfo = signal({ page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly withoutClassroomOnly = signal(true);
  protected readonly selected = signal<ReadonlyMap<string, ClassroomAssignmentCandidate>>(new Map());
  protected readonly submitting = signal(false);
  protected readonly refusal = signal<{ title: string; lines: string[] } | null>(null);
  /** Élève non inscrit dont le parcours d'inscription est ouvert. */
  protected readonly enrolling = signal('');
  protected readonly canEnroll = computed(() => this.access.hasPermission('can_enrollment_create', this.establishmentId()));
  private readonly toast = inject(ToastService);

  protected readonly studentMode = computed(() => this.studentIds().length > 0);
  protected readonly room = computed(() => this.rooms().find(room => room.id === this.roomId()) ?? null);
  protected readonly canRead = computed(() => this.access.hasPermission('can_enrollment_read', this.establishmentId()));
  protected readonly canUpdate = computed(() => this.access.hasPermission('can_enrollment_update', this.establishmentId()));
  protected readonly canReadRooms = computed(() => this.access.hasPermission('can_school_class_read', this.establishmentId()));
  /** Revalidation avant envoi : seuls les éligibles qui ne sont pas déjà dans la salle choisie. */
  protected readonly toSend = computed(() => [...this.selected().values()].filter(candidate => this.selectable(candidate)));
  protected readonly excludedCount = computed(() => this.selected().size - this.toSend().length);
  protected readonly overCapacity = computed(() => {
    const remaining = this.room()?.remainingSeats;
    return remaining != null && this.toSend().length > remaining;
  });
  protected readonly selectablesOnPage = computed(() => this.candidates().filter(candidate => this.selectable(candidate)));
  protected readonly pageAllSelected = computed(() => {
    const items = this.selectablesOnPage();
    return items.length > 0 && items.every(candidate => this.selected().has(candidate.studentId));
  });
  protected readonly canSubmit = computed(() => this.canUpdate() && !!this.room() && !this.submitting()
    && this.toSend().length > 0 && this.toSend().length <= MAX_BATCH && !this.overCapacity());

  protected readonly submitLabel = computed(() => {
    const [count, room] = [this.toSend().length, this.room()];
    return count && room ? `Rattacher ${count} élève${count > 1 ? 's' : ''} à ${room.name}` : 'Rattacher à la salle';
  });
  /** Dit ce qu'il reste à faire quand le bouton est inactif. */
  protected readonly nextStep = computed(() => {
    const count = this.toSend().length;
    if (!this.room()) return 'Choisissez une salle.';
    return count ? `${count} élève${count > 1 ? 's' : ''} à rattacher` : 'Cochez au moins un élève.';
  });
  protected readonly isFull = classroomFull;

  private roomsRevision = 0;
  private candidatesRevision = 0;
  private roomsRequest?: Subscription;
  private candidatesRequest?: Subscription;
  private assignRequest?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Un changement d'établissement, d'année, de classe ou de sélection vide tout et ignore les réponses en cours.
    effect(() => {
      this.establishmentId(); this.academicYearId(); this.schoolClassId(); this.studentIds();
      untracked(() => this.reset());
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  protected roomLabel(room: Classroom): string { return classroomSeatsLabel(room, this.campusAccess.available(room.establishmentId)); }

  protected showsCampus(room: Classroom): boolean { return this.campusAccess.available(room.establishmentId); }

  protected selectable(candidate: ClassroomAssignmentCandidate): boolean {
    return this.canUpdate() && candidate.eligible && !this.alreadyInRoom(candidate);
  }

  protected alreadyInRoom(candidate: ClassroomAssignmentCandidate): boolean {
    return !!this.roomId() && candidate.currentClassroomId === this.roomId();
  }

  /** Motif pour lequel l'élève ne peut pas être rattaché à la salle choisie ; null s'il est rattachable. */
  protected blockReason(candidate: ClassroomAssignmentCandidate): string | null {
    switch (candidate.ineligibilityCode) {
      case 'BLOCKING_FEE_UNPAID': return 'frais bloquants impayés';
      case 'NOT_ENROLLED_IN_CLASS': return 'non inscrit cette année dans cette classe';
      case 'ENROLLED_IN_OTHER_CLASS': return `inscrit en ${candidate.enrolledClassName ?? 'une autre classe'}`;
    }
    if (!candidate.eligible) return 'refusé par le serveur, motif non précisé';
    const room = this.room();
    if (room && candidate.currentClassroomId === room.id) return `déjà dans ${room.name}`;
    return null;
  }

  protected statusLabel(candidate: ClassroomAssignmentCandidate): string {
    switch (candidate.ineligibilityCode) {
      case 'BLOCKING_FEE_UNPAID': return 'Frais bloquants impayés';
      case 'NOT_ENROLLED_IN_CLASS': return 'Non inscrit cette année';
      case 'ENROLLED_IN_OTHER_CLASS': return `Inscrit en ${candidate.enrolledClassName ?? 'une autre classe'}`;
    }
    const room = this.room();
    if (room && candidate.currentClassroomId === room.id) return `Déjà dans ${room.name}`;
    if (!candidate.currentClassroomId) return room ? `Sans salle → ${room.name}` : 'Sans salle';
    const current = candidate.currentClassroomName ?? 'Autre salle';
    return room ? `${current} → ${room.name}` : `Dans ${current}`;
  }

  protected selectRoom(id: string): void {
    this.roomId.set(id);
    this.refusal.set(null);
  }

  protected toggle(candidate: ClassroomAssignmentCandidate, checked: boolean): void {
    if (checked && !this.selectable(candidate)) return;
    this.selected.update(current => {
      const next = new Map(current);
      if (checked) next.set(candidate.studentId, candidate); else next.delete(candidate.studentId);
      return next;
    });
  }

  protected togglePage(checked: boolean): void {
    this.selected.update(current => {
      const next = new Map(current);
      for (const candidate of this.selectablesOnPage()) {
        if (checked) next.set(candidate.studentId, candidate); else next.delete(candidate.studentId);
      }
      return next;
    });
  }

  protected clearSelection(): void { this.selected.set(new Map()); }

  protected onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadCandidates(0), 300);
  }

  protected onWithoutClassroomOnly(value: boolean): void {
    this.withoutClassroomOnly.set(value);
    this.loadCandidates(0);
  }

  protected loadRooms(): void {
    const revision = ++this.roomsRevision;
    this.roomsRequest?.unsubscribe();
    this.roomsError.set(null);
    if (!this.canReadRooms()) return;
    const [school, year, schoolClass] = [this.establishmentId(), this.academicYearId(), this.schoolClassId()];
    this.roomsRequest = this.roomsApi.list(school, year, schoolClass).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rooms => {
        if (revision !== this.roomsRevision) return;
        const active = rooms.filter(room => room.enabled && room.establishmentId === school && room.academicYearId === year && room.schoolClassId === schoolClass);
        this.rooms.set(active);
        if (!active.some(room => room.id === this.roomId())) this.roomId.set(active.length === 1 ? active[0].id : '');
      },
      error: (error: unknown) => { if (revision === this.roomsRevision) this.roomsError.set(apiError(error)); }
    });
  }

  protected loadCandidates(page = this.pageInfo().page): void {
    const revision = ++this.candidatesRevision;
    this.candidatesRequest?.unsubscribe();
    this.loadError.set(null);
    if (!this.canRead()) { this.loading.set(false); return; }
    this.loading.set(true);
    const ids = this.studentIds().slice(0, MAX_BATCH);
    const query = ids.length
      ? { studentIds: ids, page: 0, size: MAX_BATCH }
      : { search: this.search(), withoutClassroomOnly: this.withoutClassroomOnly(), page, size: this.pageSize };
    this.candidatesRequest = this.api.getCandidates(this.establishmentId(), this.academicYearId(), this.schoolClassId(), query)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          if (revision !== this.candidatesRevision) return;
          this.candidates.set(result.content);
          this.pageInfo.set({ page: result.page, first: result.first, last: result.last, totalElements: result.totalElements, totalPages: result.totalPages });
          // La sélection est conservée ; les élèves relus remplacent leur ancien état pour la revalidation.
          const fresh = new Map(result.content.map(candidate => [candidate.studentId, candidate]));
          this.selected.update(current => new Map([...current].map(([id, candidate]) => [id, fresh.get(id) ?? candidate])));
          // Élève choisi depuis la liste : il est déjà coché, il ne reste que la salle.
          if (ids.length === 1 && result.content.length === 1 && this.selectable(result.content[0])) this.selected.set(new Map([[ids[0], result.content[0]]]));
          this.loading.set(false);
        },
        error: (error: unknown) => { if (revision === this.candidatesRevision) { this.loadError.set(apiError(error)); this.loading.set(false); } }
      });
  }

  protected submit(): void {
    const room = this.room();
    if (!room || !this.canSubmit()) return;
    const sent = this.toSend();
    const names = new Map(sent.map(candidate => [candidate.studentId, this.fullName(candidate)]));
    const [school, year, schoolClass, revision] = [this.establishmentId(), this.academicYearId(), this.schoolClassId(), this.candidatesRevision];
    this.submitting.set(true); this.refusal.set(null);
    this.assignRequest = this.api.assign(school, year, schoolClass, room.id, sent.map(candidate => candidate.studentId))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          if (!this.sameContext(school, year, schoolClass)) return;
          this.submitting.set(false);
          this.rooms.update(rooms => rooms.map(item => item.id === result.classroomId ? { ...item, occupiedSeats: result.occupiedSeats, remainingSeats: result.remainingSeats } : item));
          const updated = this.rooms().find(item => item.id === result.classroomId) ?? room;
          const moved = `${result.assignedCount} élève${result.assignedCount > 1 ? 's' : ''} rattaché${result.assignedCount > 1 ? 's' : ''} à ${room.name}`;
          const unchanged = result.unchangedCount ? ` (${result.unchangedCount} déjà dans la salle)` : '';
          this.toast.success(`${moved}${unchanged}. ${classroomSeatsLabel(updated)}.`);
          this.clearSelection();
          this.loadCandidates(revision === this.candidatesRevision ? this.pageInfo().page : 0);
          this.assigned.emit(result);
        },
        error: (error: unknown) => {
          if (!this.sameContext(school, year, schoolClass)) return;
          this.submitting.set(false);
          const problem = error instanceof HttpErrorResponse && error.status === 409 ? error.error as ClassroomAssignmentProblem | null : null;
          this.refusal.set(problem?.code ? this.describe(problem, names) : { title: apiError(error), lines: [] });
          if (problem?.code) { this.loadRooms(); this.loadCandidates(); }
        }
      });
  }

  protected fullName(candidate: ClassroomAssignmentCandidate): string { return `${candidate.firstName} ${candidate.lastName}`; }

  private describe(problem: ClassroomAssignmentProblem, names: Map<string, string>): { title: string; lines: string[] } {
    const known = (id: string) => this.selected().get(id) ?? this.candidates().find(candidate => candidate.studentId === id);
    const name = (id: string) => { const candidate = known(id); return names.get(id) ?? (candidate ? this.fullName(candidate) : 'Élève inconnu'); };
    switch (problem.code) {
      case 'NOT_ENROLLED_IN_CLASS':
        return { title: 'Ces élèves ne sont pas inscrits cette année :', lines: (problem.studentIds ?? []).map(name) };
      case 'ENROLLED_IN_OTHER_CLASS':
        return { title: 'Ces élèves sont inscrits dans une autre classe :', lines: (problem.studentIds ?? []).map(name) };
      case 'ASSIGNMENT_BLOCKING_FEE_UNPAID':
        return { title: 'Frais bloquants impayés pour :', lines: (problem.students ?? []).map(student => {
          const fees = student.blockingFees?.map(fee => fee.name).join(', ');
          return fees ? `${name(student.studentId)} — ${fees}` : name(student.studentId);
        }) };
      case 'CLASSROOM_CAPACITY_EXCEEDED': {
        const free = problem.remainingSeats ?? 0;
        return { title: `${free} place${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} pour ${problem.requestedCount ?? names.size} élèves. Aucun élève n’a changé de salle.`, lines: [] };
      }
      default:
        return { title: 'Conflit avec l’état actuel. Aucun élève n’a changé de salle.', lines: [] };
    }
  }

  private sameContext(school: string, year: string, schoolClass: string): boolean {
    return school === this.establishmentId() && year === this.academicYearId() && schoolClass === this.schoolClassId();
  }

  protected closeEnrollment(): void {
    this.enrolling.set('');
    this.loadRooms();
    this.loadCandidates();
  }

  private reset(): void {
    this.enrolling.set('');
    this.roomsRequest?.unsubscribe();
    this.candidatesRequest?.unsubscribe();
    this.assignRequest?.unsubscribe();
    clearTimeout(this.searchTimer);
    this.rooms.set([]); this.roomId.set(''); this.candidates.set([]); this.clearSelection();
    this.pageInfo.set({ page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
    this.search.set(''); this.withoutClassroomOnly.set(true);
    this.submitting.set(false); this.refusal.set(null);
    this.loadRooms();
    this.loadCandidates(0);
  }
}
