import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PARTICIPATION_LABELS, ParticipationStatus, RemoteSession, RemoteSessionParticipation } from '../../../models/remote-session/remote-session.model';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { apiError } from '../../../shared/api-error';

/** Présence des élèves à une séance à distance, possible dès son début. */
@Component({
  selector: 'app-remote-session-participation',
  templateUrl: './remote-session-participation.component.html',
  styleUrl: './remote-session-participation.component.css'
})
export class RemoteSessionParticipationComponent {
  private readonly api = inject(RemoteSessionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly session = input.required<RemoteSession>();
  readonly saved = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly rows = signal<RemoteSessionParticipation[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly labels = PARTICIPATION_LABELS;
  protected readonly choices: readonly ParticipationStatus[] = ['PRESENT', 'ABSENT'];
  protected readonly editable = computed(() => this.session().status === 'SCHEDULED' && this.session().phase !== 'UPCOMING' &&
    this.access.hasPermission('can_remote_session_attendance_write', this.session().establishmentId));
  protected readonly marked = computed(() => (this.rows() ?? []).filter(row => row.status).length);
  private request: Subscription | null = null;

  constructor() {
    effect(() => { this.session(); untracked(() => this.load()); });
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.rows.set(null);
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.participation(this.session(), this.session().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => { this.rows.set(rows); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected mark(studentId: string, status: ParticipationStatus): void {
    this.rows.update(rows => rows && rows.map(row => row.studentId === studentId ? { ...row, status } : row));
  }

  protected markAllPresent(): void {
    this.rows.update(rows => rows && rows.map(row => row.status ? row : { ...row, status: 'PRESENT' }));
  }

  protected save(): void {
    const entries = (this.rows() ?? []).flatMap(row => row.status ? [{ studentId: row.studentId, status: row.status }] : []);
    if (!this.editable() || this.saving() || !entries.length) return;
    this.setSaving(true);
    this.error.set(null);
    this.api.saveParticipation(this.session(), this.session().id, entries).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.setSaving(false); this.saved.emit(); },
      error: (error: unknown) => { this.setSaving(false); this.error.set(apiError(error)); }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
