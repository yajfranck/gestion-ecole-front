import { serverPages } from '../../../shared/pagination/server-pages';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { ToastService } from '../../../service/toast-service/toast.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal, viewChild, ElementRef, DestroyRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { ClassStudentsView, SchoolClassDetailComponent } from '../school-class-detail/school-class-detail.component';
import { SchoolClassFormComponent } from '../school-class-form/school-class-form.component';
import { SchoolClassGridComponent } from '../school-class-grid/school-class-grid.component';
import { ClassSubjectManagerComponent } from '../../subject/class-subject-manager/class-subject-manager.component';
import { ClassroomManagerComponent } from '../../classroom/classroom-manager/classroom-manager.component';
import { Classroom } from '../../../models/classroom/classroom.model';
import { schoolClassCapacity } from '../../../shared/school-class-capacity';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { subscriptionError } from '../../../shared/subscription-error';

type ClassPanel = 'subjects' | 'rooms' | 'students';

@Component({
  selector: 'app-school-class-manager',
  imports: [PaginationComponent, TableActionDirective, TableActionsComponent, FormModalComponent, FormsModule, DialogComponent, SchoolClassDetailComponent, SchoolClassFormComponent, SchoolClassGridComponent, ClassSubjectManagerComponent, ClassroomManagerComponent],
  templateUrl: './school-class-manager.component.html',
  styleUrl: './school-class-manager.component.css'
})
export class SchoolClassManagerComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.toast.connect(this.successMessage, 'success');
  }

  private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly workspace = inject(WorkspaceContextService);
  private readonly academicYearService = inject(AcademicYearService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly initialClassId = input<string | null>(null);

  protected readonly isSaving = signal(false);
  protected readonly archivingId = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly createOpen = signal(false);
  protected readonly createTrigger = viewChild<ElementRef<HTMLButtonElement>>('createTrigger');
  protected readonly searchTerm = signal('');
  protected readonly selectedSeries = signal('');
  protected readonly seriesOptions = signal<string[]>([]);
  /** Une classe demandée par le lien est d'abord identifiée, pour que la recherche la montre. */
  private readonly ready = signal(false);
  /** Recherche et pagination côté serveur : seule la page affichée est chargée. */
  protected readonly classPages = serverPages({
    scope: () => this.ready() && this.can('read') ? `${this.establishmentId()}/${this.academicYearId()}` : null,
    filters: () => ({ search: this.searchTerm().trim(), series: this.selectedSeries() }),
    load: (filters, page) => this.academicYearService.searchClasses(this.establishmentId(), this.academicYearId(), filters, page)
  });
  protected readonly classes = this.classPages.rows;
  protected readonly classIndicators = computed(() => Object.fromEntries(this.classes().map(schoolClass => [schoolClass.id, schoolClassCapacity(schoolClass)] as const)));
  protected readonly isLoading = this.classPages.loading;
  protected readonly loadError = computed(() => this.classPages.error() ? this.errorMessage(this.classPages.error()) : null);
  protected readonly hasFilters = computed(() => !!this.searchTerm().trim() || !!this.selectedSeries());

  protected code = '';
  protected name = '';
  protected series = '';
  protected readonly isCreating = signal(false);
  protected readonly management = signal<{ kind: ClassPanel; schoolClass: SchoolClass; view: ClassStudentsView; trigger: HTMLElement | null } | null>(null);
  protected readonly panelTitles: Readonly<Record<ClassPanel, string>> = { subjects: 'Matières', rooms: 'Salles', students: 'Élèves' };
  protected readonly canReadStudents = computed(() => this.access.hasPermission('can_enrollment_read', this.establishmentId()));
  protected readonly canAssign = computed(() => this.canReadStudents() && this.access.hasPermission('can_enrollment_update', this.establishmentId()));
  private readonly subjectManager = viewChild(ClassSubjectManagerComponent);
  private readonly roomManager = viewChild(ClassroomManagerComponent);
  protected readonly managementBusy = computed(() => !!(this.subjectManager()?.busy() || this.roomManager()?.saving()));

  protected openManagement(schoolClass: SchoolClass, kind: ClassPanel, event: Event, view: ClassStudentsView = 'list'): void {
    if (this.managementBusy() || !this.can('read') || (kind === 'students' && !this.canReadStudents()) || (kind === 'subjects' && !this.access.hasPermission('can_class_subject_read', this.establishmentId()))) return;
    const target = event.currentTarget as HTMLElement | null;
    const trigger = target?.closest('app-table-actions')?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]') ?? target;
    this.management.set({ kind, schoolClass, view, trigger });
  }

  /** Relu dans la liste : le nombre change après un rattachement. */
  protected unassignedCount(schoolClass: SchoolClass): number | null | undefined {
    return (this.classes().find(item => item.id === schoolClass.id) ?? schoolClass).unassignedStudentCount;
  }

  protected closeManagement(): void { if (!this.managementBusy()) this.management.set(null); }

  protected updateClassrooms(schoolClassId: string, rooms: Classroom[]): void {
    const active = rooms.filter(room => room.enabled && room.establishmentId === this.establishmentId() && room.academicYearId === this.academicYearId() && room.schoolClassId === schoolClassId);
    this.classPages.update(page => ({ ...page, content: page.content.map(schoolClass => schoolClass.id === schoolClassId ? {
      ...schoolClass,
      classroomCount: active.length,
      totalCapacity: active.reduce((total, room) => total + room.maxStudents, 0)
    } : schoolClass) }));
  }

  protected refreshCapacity(): void {
    this.load();
  }

  protected can(action: 'read' | 'create' | 'update' | 'delete'): boolean {
    return this.access.hasPermission(`can_school_class_${action}`, this.establishmentId());
  }

  protected establishmentName(): string {
    const context = this.workspace.current();
    return context?.establishmentId === this.establishmentId() ? context.establishmentName : 'Établissement sélectionné';
  }

  protected academicYearName(): string {
    const context = this.workspace.current();
    return context?.establishmentId === this.establishmentId() && context.academicYearId === this.academicYearId()
      ? context.academicYearName ?? 'Année scolaire sélectionnée'
      : 'Année scolaire sélectionnée';
  }

  protected openCreate(): void {
    if (!this.can('create')) return;
    this.successMessage.set(null);
    this.createOpen.set(true);
  }

  protected closeCreate(): void {
    if (this.isCreating()) return;
    this.createOpen.set(false);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.selectedSeries.set('');
  }

  ngOnInit(): void {
    if (!this.can('read')) return;
    this.loadSeries();
    const initial = this.initialClassId();
    if (!initial) { this.ready.set(true); return; }
    this.academicYearService.getClass(this.establishmentId(), initial).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: schoolClass => {
        this.searchTerm.set(schoolClass.name);
        if (this.canReadStudents()) this.management.set({ kind: 'students', schoolClass, view: 'list', trigger: null });
        this.ready.set(true);
      },
      // Classe absente ou archivée : la liste complète reste utile.
      error: () => this.ready.set(true)
    });
  }

  /** Relit la page affichée, sans masquer le tableau ni fermer le panneau ouvert. */
  protected load(): void {
    this.classPages.reload();
  }

  private loadSeries(): void {
    this.academicYearService.getClassSeries(this.establishmentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: series => this.seriesOptions.set(series),
      error: () => undefined
    });
  }

  protected onCreated(classes: SchoolClass[]): void {
    this.createOpen.set(false);
    this.successMessage.set(classes.length === 1
      ? `La classe « ${classes[0].name} » a été créée. Ajoutez ses salles depuis le bouton Salles.`
      : `${classes.length} classes ont été créées. Ajoutez leurs salles depuis le bouton Salles.`);
    this.load();
    this.loadSeries();
  }

  protected startEditing(schoolClass: SchoolClass): void {
    if (!this.can('update')) return;
    this.editingId.set(schoolClass.id);
    this.code = schoolClass.code;
    this.name = schoolClass.name;
    this.series = schoolClass.series ?? '';
    this.actionError.set(null);
    this.successMessage.set(null);
  }

  protected cancelEditing(): void {
    this.editingId.set(null);
    this.actionError.set(null);
  }

  protected save(schoolClass: SchoolClass): void {
    if (!this.can('update')) return;
    const code = this.code.trim();
    const name = this.name.trim();
    if (!code || !name || this.isSaving()) return;
    if (code.length > 40 || name.length > 100 || this.series.trim().length > 100) { this.actionError.set('Vérifiez le code, le nom et la série de la classe.'); return; }

    this.isSaving.set(true);
    this.actionError.set(null);
    this.academicYearService.updateClass(this.establishmentId(), schoolClass.id, { code, name, series: this.series.trim() }).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.editingId.set(null);
        this.successMessage.set(`La classe « ${name} » a été modifiée.`);
        this.load();
        this.loadSeries();
      },
      error: (error: unknown) => {
        this.actionError.set(this.errorMessage(error));
        this.isSaving.set(false);
      }
    });
  }

  protected archive(schoolClass: SchoolClass): void {
    if (!this.can('delete')) return;

    if (this.archivingId()) return;
    this.confirmation.confirm(`Archiver la classe « ${schoolClass.name} » ?`, () => {

    this.archivingId.set(schoolClass.id);
    this.successMessage.set(null);
    this.academicYearService.archiveClass(this.establishmentId(), schoolClass.id).subscribe({
      next: () => {
        this.archivingId.set(null);
        this.successMessage.set(`La classe « ${schoolClass.name} » a été archivée.`);
        this.load();
        this.loadSeries();
      },
      error: (error: unknown) => {
        this.toast.error(error instanceof HttpErrorResponse && error.status === 409
          ? `La classe « ${schoolClass.name} » ne peut pas être archivée : elle a encore des inscriptions actives, des salles actives ou des cours dans l’emploi du temps d’une année non terminée. Retirez-les d’abord.`
          : this.errorMessage(error));
        this.archivingId.set(null);
      }
    });

    });
  }

  private errorMessage(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Vérifiez le code, le nom et la série de la classe.';
      if (error.status === 403) return 'Votre compte ne dispose pas de l’autorisation nécessaire pour cette opération.';
      if (error.status === 404) return 'Cette classe ou cette année scolaire est absente ou inaccessible.';
      if (error.status === 409) return 'Le code de classe existe déjà dans cette année scolaire.';
    }
    return 'Impossible de traiter les classes. Vérifiez le serveur puis réessayez.';
  }
}
