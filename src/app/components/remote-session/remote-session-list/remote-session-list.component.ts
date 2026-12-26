import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { LicenseAccessService } from '../../../core/license-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Page } from '../../../models/page/page.model';
import { REMOTE_SESSION_PHASE_LABELS, RemoteSession, remoteSessionJoinUrl, remoteSessionPeriod, remoteSessionTone } from '../../../models/remote-session/remote-session.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { RemoteSessionFilter, RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { secureExternalUrl } from '../../../shared/external-link';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { RemoteSessionFormComponent } from '../remote-session-form/remote-session-form.component';
import { RemoteSessionParticipationComponent } from '../remote-session-participation/remote-session-participation.component';

type Action = 'read' | 'create' | 'update' | 'cancel';

/** Séances à distance d'une année scolaire, tenues sur un service de visioconférence externe. */
@Component({
  selector: 'app-remote-session-list',
  imports: [DatePipe, FormsModule, DialogComponent, PaginationComponent, TableActionDirective, TableActionsComponent, RemoteSessionFormComponent, RemoteSessionParticipationComponent],
  templateUrl: './remote-session-list.component.html',
  styleUrl: './remote-session-list.component.css'
})
export class RemoteSessionListComponent {
  private readonly api = inject(RemoteSessionService);
  private readonly years = inject(AcademicYearService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly license = inject(LicenseAccessService);
  private readonly context = inject(WorkspaceContextService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  /** Année ouverte, seulement si elle correspond à l'adresse. */
  protected readonly year = computed(() => {
    const year = this.context.academicYear();
    return year && year.id === this.params()?.get('academicYearId') && year.establishmentId === this.params()?.get('establishmentId') ? year : null;
  });
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly classId = signal('');
  protected readonly past = signal(false);
  protected readonly page = signal<Page<RemoteSession> | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly toast = inject(ToastService);
  protected readonly editing = signal<{ item: RemoteSession | null } | null>(null);
  protected readonly attendance = signal<RemoteSession | null>(null);
  protected readonly replay = signal<RemoteSession | null>(null);
  protected readonly replayError = signal<string | null>(null);
  protected readonly viewed = signal<RemoteSession | null>(null);
  protected readonly phases = REMOTE_SESSION_PHASE_LABELS;
  protected readonly secureUrl = secureExternalUrl;
  protected readonly joinUrl = remoteSessionJoinUrl;
  protected readonly tone = remoteSessionTone;
  protected replayUrl = '';
  private request: Subscription | null = null;

  constructor() {
    effect(onCleanup => {
      const year = this.year();
      untracked(() => this.reset());
      if (!year) return;
      untracked(() => this.load());
      if (!this.access.hasPermission('can_school_class_read', year.establishmentId)) return;
      const classes = this.years.getClasses(year.establishmentId, year.id).subscribe({
        next: items => this.classes.set(items.filter(item => item.enabled)),
        error: (error: unknown) => this.error.set(apiError(error))
      });
      onCleanup(() => classes.unsubscribe());
    });
  }

  protected can(action: Action): boolean {
    const id = this.year()?.establishmentId;
    return !!id && this.license.canUse(`can_remote_session_${action}`, 'LEARNING_CONTENT', id);
  }

  /** Planifier demande aussi de lire les classes, les matières et leur affectation. */
  protected canEdit(action: 'create' | 'update'): boolean {
    return this.can(action) && this.access.hasAllPermissions(['can_school_class_read', 'can_subject_read', 'can_class_subject_read'], this.year()!.establishmentId);
  }

  protected select(past: boolean): void {
    if (this.past() === past) return;
    this.past.set(past);
    this.load();
  }

  protected selectClass(id: string): void {
    this.classId.set(id);
    this.load();
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    const year = this.year();
    if (!year || !this.can('read')) return;
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.list({ establishmentId: year.establishmentId, academicYearId: year.id }, this.filter(), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.page.set(result); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected edit(item: RemoteSession | null): void {
    if (!this.busy() && this.canEdit(item ? 'update' : 'create')) this.editing.set({ item });
  }

  protected onSaved(created: boolean): void {
    this.editing.set(null);
    this.done(created ? 'Séance planifiée.' : 'Séance modifiée.');
  }

  protected onParticipationSaved(): void {
    this.attendance.set(null);
    this.done('Participation enregistrée.');
  }

  protected cancel(item: RemoteSession): void {
    if (this.busy() || !this.can('cancel')) return;
    this.confirmation.confirm(`Annuler la séance « ${item.title} » ? Elle restera dans la liste mais ne pourra plus être rejointe.`, () => {
      this.busy.set(true);
      this.api.cancel(item, item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.busy.set(false); this.done('Séance annulée.'); },
        error: (error: unknown) => { this.busy.set(false); this.toast.error(apiError(error)); }
      });
    }, 'Annuler la séance');
  }

  protected openReplay(item: RemoteSession): void {
    if (this.busy() || !this.can('update')) return;
    this.replayUrl = item.replayUrl ?? '';
    this.replayError.set(null);
    this.replay.set(item);
  }

  protected saveReplay(): void {
    const item = this.replay();
    if (!item || this.busy()) return;
    const url = this.replayUrl.trim();
    // Un texte vide retire l'enregistrement déjà publié.
    if (url ? !secureExternalUrl(url) : !item.replayUrl) { this.replayError.set('Le lien doit être une adresse complète commençant par https://.'); return; }
    this.busy.set(true);
    this.replayError.set(null);
    this.api.update(item, item.id, { replayUrl: url }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.replay.set(null); this.done(url ? 'Lien de l’enregistrement ajouté.' : 'Lien de l’enregistrement retiré.'); },
      error: (error: unknown) => { this.busy.set(false); this.replayError.set(apiError(error)); }
    });
  }

  private filter(): RemoteSessionFilter {
    return { schoolClassId: this.classId(), ...remoteSessionPeriod(this.past()) };
  }

  private done(message: string): void {
    this.toast.success(message);
    this.load(this.page()?.page);
  }

  private reset(): void {
    this.request?.unsubscribe();
    this.classes.set([]);
    this.classId.set('');
    this.past.set(false);
    this.page.set(null);
    this.error.set(null);
    for (const dialog of [this.editing, this.attendance, this.replay, this.viewed]) dialog.set(null);
  }
}
