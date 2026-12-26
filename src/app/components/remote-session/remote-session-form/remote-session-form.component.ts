import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, map, of, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { AcademicYear } from '../../../models/academic-year/academic-year.model';
import { Employee } from '../../../models/employee/employee.model';
import { CreateRemoteSessionRequest, RemoteSession } from '../../../models/remote-session/remote-session.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { Subject } from '../../../models/subject/subject.model';
import { EmployeeService } from '../../../service/employee-service/employee.service';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { SubjectService } from '../../../service/subject-service/subject.service';
import { apiError } from '../../../shared/api-error';
import { secureExternalUrl } from '../../../shared/external-link';
import { deviceTimeZoneHint, toInstant, toLocalInput } from '../../../shared/local-date-time';
import { subscriptionError } from '../../../shared/subscription-error';

/** Création ou modification d'une séance à distance ; la classe est fixée à la création. */
@Component({
  selector: 'app-remote-session-form',
  imports: [FormsModule],
  templateUrl: './remote-session-form.component.html',
  styleUrl: './remote-session-form.component.css'
})
export class RemoteSessionFormComponent {
  private readonly api = inject(RemoteSessionService);
  private readonly subjectsApi = inject(SubjectService);
  private readonly employeesApi = inject(EmployeeService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly year = input.required<AcademicYear>();
  readonly classes = input.required<readonly SchoolClass[]>();
  readonly session = input<RemoteSession | null>(null);
  readonly initialClassId = input('');
  readonly saved = output<RemoteSession>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();

  protected readonly classId = signal('');
  protected readonly subjects = signal<Subject[]>([]);
  protected readonly teachers = signal<Employee[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly timeZoneHint = deviceTimeZoneHint();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly minStart = computed(() => `${this.year().startsOn}T00:00`);
  protected readonly maxStart = computed(() => `${this.year().endsOn}T23:59`);
  protected title = '';
  protected instructions = '';
  protected subjectId = '';
  protected teacherId = '';
  protected startsAt = '';
  protected duration: number | null = 60;
  protected meetingUrl = '';
  protected notifyGuardians = true;
  private request: Subscription | null = null;

  constructor() {
    effect(() => {
      const item = this.session();
      const initial = this.initialClassId();
      untracked(() => {
        this.title = item?.title ?? '';
        this.instructions = item?.instructions ?? '';
        this.subjectId = item?.subjectId ?? '';
        this.teacherId = item?.teacherId ?? '';
        this.startsAt = toLocalInput(item?.startsAt);
        this.duration = item?.durationMinutes ?? 60;
        this.meetingUrl = item?.meetingUrl ?? '';
        this.classId.set(item?.schoolClassId ?? initial);
        this.loadReferences();
      });
    });
  }

  protected selectClass(id: string): void {
    this.classId.set(id);
    this.subjectId = '';
    this.loadReferences();
  }

  protected loadReferences(): void {
    this.request?.unsubscribe();
    this.subjects.set([]);
    this.loadError.set(null);
    const id = this.year().establishmentId;
    const classId = this.classId();
    this.loading.set(true);
    this.request = forkJoin({
      subjects: classId ? this.subjectsApi.getSubjects(id) : of<Subject[]>([]),
      assignments: classId ? this.subjectsApi.getClassSubjects(id, this.year().id, classId) : of([]),
      teachers: this.teachers().length ? of(this.teachers()) : this.loadTeachers(id)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ subjects, assignments, teachers }) => {
        const assigned = new Set(assignments.filter(item => item.enabled && item.schoolClassId === classId).map(item => item.subjectId));
        this.subjects.set(subjects.filter(item => item.enabled && assigned.has(item.id)));
        this.teachers.set(teachers);
        // Un enseignant qui ne lit pas la liste du personnel planifie ses propres séances.
        if (teachers.length === 1 && !this.teacherId) this.teacherId = teachers[0].id;
        this.loading.set(false);
      },
      error: (error: unknown) => { this.loadError.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected save(): void {
    const item = this.session();
    const year = this.year();
    if (this.saving() || this.loading() || !this.access.hasPermission(item ? 'can_remote_session_update' : 'can_remote_session_create', year.establishmentId)) return;
    const problem = this.problem();
    if (problem) { this.error.set(problem); return; }
    const request: CreateRemoteSessionRequest = {
      schoolClassId: this.classId(), subjectId: this.subjectId, teacherId: this.teacherId,
      title: this.title.trim(), instructions: this.instructions.trim() || null,
      startsAt: toInstant(this.startsAt)!, durationMinutes: this.duration!,
      meetingUrl: this.meetingUrl.trim(), notifyGuardians: this.notifyGuardians
    };
    const { schoolClassId, ...changes } = request;
    const scope = { establishmentId: year.establishmentId, academicYearId: year.id };
    this.setSaving(true);
    this.error.set(null);
    (item ? this.api.update(scope, item.id, { ...changes, instructions: this.instructions.trim() }) : this.api.create(scope, { schoolClassId, ...changes })).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => { this.setSaving(false); this.saved.emit(saved); },
      error: (error: unknown) => {
        this.setSaving(false);
        this.error.set(!subscriptionError(error) && error instanceof HttpErrorResponse && error.status === 409
          ? 'L’enseignant ou la classe a déjà une séance sur cet horaire, ou la séance a été annulée. Changez l’horaire puis réessayez.' : apiError(error));
      }
    });
  }

  private problem(): string | null {
    if (!this.classId() || !this.subjectId || !this.teacherId) return 'Choisissez la classe, la matière et l’enseignant.';
    if (!this.title.trim()) return 'Renseignez un titre.';
    if (!toInstant(this.startsAt)) return 'Renseignez la date et l’heure de début.';
    const day = this.startsAt.slice(0, 10);
    if (day < this.year().startsOn || day > this.year().endsOn) return 'La séance doit avoir lieu pendant l’année scolaire.';
    if (!Number.isInteger(this.duration) || this.duration! < 5 || this.duration! > 480) return 'La durée doit être comprise entre 5 et 480 minutes.';
    return secureExternalUrl(this.meetingUrl) ? null : 'Le lien doit être une adresse complète commençant par https://.';
  }

  private loadTeachers(establishmentId: string) {
    if (this.access.hasPermission('can_employee_read', establishmentId)) {
      return this.employeesApi.getEmployees(establishmentId).pipe(map(items => items.filter(item => item.enabled)));
    }
    if (!this.access.hasPermission('can_employee_read_self', establishmentId)) return of<Employee[]>([]);
    return this.employeesApi.getMe(establishmentId).pipe(map(item => [item]), catchError(() => of<Employee[]>([])));
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
