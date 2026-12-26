import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { CampusAccessService } from '../../../core/campus-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Campus, CampusSummary } from '../../../models/campus/campus.model';
import { CampusService } from '../../../service/campus-service/campus.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { CampusFormComponent } from '../campus-form/campus-form.component';

/** Campus de l'établissement, avec l'activité de l'année scolaire ouverte. */
@Component({
  selector: 'app-campus-list',
  imports: [PaginationComponent, CampusFormComponent, DialogComponent, PermissionDirective, TableActionDirective, TableActionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campus-list.component.html',
  styleUrl: './campus-list.component.css'
})
export class CampusListComponent {
  private readonly api = inject(CampusService);
  private readonly campusAccess = inject(CampusAccessService);
  private readonly context = inject(WorkspaceContextService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  protected readonly establishmentId = computed(() => this.params()?.get('establishmentId') ?? '');
  private readonly year = computed(() => {
    const current = this.context.current();
    return current?.establishmentId === this.establishmentId() && current.academicYearId
      ? { id: current.academicYearId, name: current.academicYearName ?? '' } : null;
  });
  protected readonly yearName = computed(() => this.year()?.name ?? '');
  protected readonly campuses = signal<Campus[]>([]);
  protected readonly pages = paginate(this.campuses);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly includeArchived = signal(false);
  private readonly summary = signal<CampusSummary[] | null>(null);
  protected readonly summaryError = signal(false);
  private readonly summaryById = computed(() => new Map((this.summary() ?? []).map(item => [item.campusId, item])));
  protected readonly hasSummary = computed(() => this.summary() !== null);
  /** Salles sans campus et élèves sans salle, regroupés par le serveur. */
  protected readonly unassigned = computed(() => {
    const item = this.summaryById().get(null);
    return item && (item.classroomCount > 0 || item.enrolledCount > 0) ? item : null;
  });
  protected readonly pendingId = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly formBusy = signal(false);
  protected readonly edited = signal<Campus | null>(null);
  protected formTrigger: HTMLElement | null = null;
  private request?: Subscription;
  private summaryRequest?: Subscription;

  constructor() {
    effect(() => {
      this.establishmentId();
      untracked(() => { this.campuses.set([]); this.formOpen.set(false); this.includeArchived.set(false); this.load(); });
    });
    effect(() => { this.year(); untracked(() => this.loadSummary()); });
  }

  protected load(): void {
    this.request?.unsubscribe();
    const school = this.establishmentId();
    this.error.set(null);
    if (!this.access.hasPermission('can_campus_read', school)) { this.loading.set(false); return; }
    this.loading.set(true);
    this.request = this.api.list(school, this.includeArchived(), true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: campuses => { this.campuses.set(campuses); this.loading.set(false); },
      error: (error: unknown) => {
        this.error.set(error instanceof HttpErrorResponse && error.status === 403
          ? 'La gestion de plusieurs campus n’est pas comprise dans la licence de l’établissement. Demandez à l’administration de la plateforme une offre qui la contient.'
          : apiError(error));
        this.loading.set(false);
      }
    });
  }

  protected loadSummary(): void {
    this.summaryRequest?.unsubscribe();
    this.summary.set(null); this.summaryError.set(false);
    const year = this.year();
    const school = this.establishmentId();
    if (!year || !this.access.hasPermission('can_campus_read', school)) return;
    this.summaryRequest = this.api.summary(school, year.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => this.summary.set(items),
      error: () => this.summaryError.set(true)
    });
  }

  protected activity(campus: Campus): CampusSummary | null { return this.summaryById().get(campus.id) ?? null; }

  protected toggleArchived(checked: boolean): void { this.includeArchived.set(checked); this.load(); }

  protected openForm(campus: Campus | null, event: Event): void {
    if (!this.access.hasPermission(campus ? 'can_campus_update' : 'can_campus_create', this.establishmentId())) return;
    this.formTrigger = event.currentTarget as HTMLElement;
    this.edited.set(campus);
    this.formOpen.set(true);
  }

  protected onSaved(campus: Campus): void {
    this.toast.success(this.edited() ? `Le campus « ${campus.name} » est modifié.` : `Le campus « ${campus.name} » est créé.`);
    this.formOpen.set(false);
    this.refresh();
  }

  protected archive(campus: Campus): void {
    const school = this.establishmentId();
    if (this.pendingId() || !this.access.hasPermission('can_campus_delete', school)) return;
    this.confirmation.confirm(`Archiver le campus « ${campus.name} » ? Il ne sera plus proposé pour les salles ; les années passées restent inchangées.`, () => {
      if (this.pendingId()) return;
      this.pendingId.set(campus.id);
      this.api.archive(school, campus.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.pendingId.set(null); this.toast.success(`Le campus « ${campus.name} » est archivé.`); this.refresh(); },
        error: (error: unknown) => {
          this.pendingId.set(null);
          this.toast.error(error instanceof HttpErrorResponse && error.status === 409
            ? `Des salles d’une année scolaire non terminée sont encore rattachées à « ${campus.name} ». Dans Classes, ouvrez ces salles et changez leur campus, puis recommencez.`
            : apiError(error));
        }
      });
    }, 'Archiver un campus');
  }

  private refresh(): void { this.load(); this.loadSummary(); this.campusAccess.refresh(); }
}
