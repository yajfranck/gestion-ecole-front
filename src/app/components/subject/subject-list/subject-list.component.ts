import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { ToastService } from '../../../service/toast-service/toast.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { SubjectFormComponent } from '../subject-form/subject-form.component';
import { Subject } from '../../../models/subject/subject.model';
import { SubjectService } from '../../../service/subject-service/subject.service';
import { subscriptionError } from '../../../shared/subscription-error';

@Component({
  selector: 'app-subject-list',
  imports: [PaginationComponent, TableActionDirective, TableActionsComponent, FormModalComponent, PermissionDirective, SubjectFormComponent, FormsModule, NgTemplateOutlet],
  templateUrl: './subject-list.component.html',
  styleUrl: './subject-list.component.css'
})
export class SubjectListComponent implements OnInit {
  private readonly toast = inject(ToastService);

  constructor() {
    this.toast.connect(this.successMessage, 'success');
  }

  private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly subjectService = inject(SubjectService);

  private readonly destroyRef = inject(DestroyRef);

  readonly establishmentId = input.required<string>();

  protected readonly pageSize = DEFAULT_PAGE_SIZE;
  protected readonly subjects = signal<Subject[]>([]);
  protected readonly pageInfo = signal({ page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
  /** Saisie en cours ; `searchTerm` n'est envoyé au serveur qu'au clic sur Rechercher (ou Entrée). */
  protected readonly searchDraft = signal('');
  protected readonly searchTerm = signal('');
  private request?: Subscription;
  private revision = 0;
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly archivingId = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  /** Fenêtre de création ouverte depuis le bouton « Ajouter une matière » de l'en-tête. */
  protected readonly createOpen = signal(false);
  /** Bouton qui a ouvert la création : le focus y revient à la fermeture. */
  protected createFocus: HTMLElement | null = null;
  protected readonly loadError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly editingSubject = computed(() => this.subjects().find(subject => subject.id === this.editingId()) ?? null);

  ngOnInit(): void {
    this.load();
  }

  /** Page de matières lue côté serveur, avec la recherche courante (nom ou code). */
  protected load(page = this.pageInfo().page): void {
    const version = ++this.revision;
    this.request?.unsubscribe();
    if (!this.access.hasPermission('can_subject_read', this.establishmentId())) { this.isLoading.set(false); return; }
    this.isLoading.set(true);
    this.loadError.set(null);
    const school = this.establishmentId();
    this.request = this.subjectService.getSubjectsPage(school, page, this.pageSize, this.searchTerm()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (version !== this.revision) return;
        // Une page vidée par un archivage renvoie à la précédente.
        if (!result.content.length && result.page > 0) { this.load(result.page - 1); return; }
        this.subjects.set(result.content.filter(subject => subject.establishmentId === school));
        this.pageInfo.set({ page: result.page, first: result.first, last: result.last, totalElements: result.totalElements, totalPages: result.totalPages });
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        if (version !== this.revision) return;
        this.loadError.set(this.errorMessage(error));
        this.isLoading.set(false);
      }
    });
  }

  protected submitSearch(): void {
    this.searchTerm.set(this.searchDraft().trim());
    this.load(0);
  }

  protected clearSearch(): void {
    this.searchDraft.set('');
    this.searchTerm.set('');
    this.load(0);
  }

  protected startEditing(subject: Subject): void {
    if (!this.access.hasPermission('can_subject_update', this.establishmentId())) return;
    this.createFocus = null;
    this.editingId.set(subject.id);
    this.successMessage.set(null);
  }

  protected openCreate(trigger: HTMLElement | null = null): void {
    if (!this.access.hasPermission('can_subject_create', this.establishmentId()) || this.isSaving()) return;
    this.createFocus = trigger;
    this.editingId.set(null);
    this.successMessage.set(null);
    this.createOpen.set(true);
  }

  protected cancelEditing(): void {
    this.editingId.set(null);
    this.createOpen.set(false);
  }

  protected onSaved(subjects: Subject[]): void {
    const editing = !!this.editingId();
    this.successMessage.set(editing
      ? `La matière « ${subjects[0].name} » a été modifiée.`
      : subjects.length === 1 ? `La matière « ${subjects[0].name} » a été créée.`
      : `${subjects.length} matières ont été créées.`);
    this.editingId.set(null);
    this.createOpen.set(false);
    this.load();
  }

  protected archive(subject: Subject): void {
    if (!this.access.hasPermission('can_subject_delete', this.establishmentId())) return;

    if (this.archivingId()) return;
    this.confirmation.confirm(`Archiver la matière « ${subject.name} » ?`, () => {

    this.archivingId.set(subject.id);
    this.successMessage.set(null);
    this.subjectService.archiveSubject(this.establishmentId(), subject.id).subscribe({
      next: () => {
        this.archivingId.set(null);
        if (this.editingId() === subject.id) this.cancelEditing();
        this.successMessage.set(`La matière « ${subject.name} » a été archivée.`);
        this.load();
      },
      error: (error: unknown) => {
        this.toast.error(this.errorMessage(error, true));
        this.archivingId.set(null);
      }
    });

    });
  }

  private errorMessage(error: unknown, archiving = false): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Vérifiez le code et le nom de la matière.';
      if (error.status === 403) return 'Votre compte ne dispose pas de l’autorisation nécessaire pour cette opération.';
      if (error.status === 404) return 'Cette matière est absente ou inaccessible.';
      if (error.status === 409) {
        return archiving
          ? 'Cette matière est utilisée par une classe active : retirez-la d’abord de ces classes.'
          : 'Ce code de matière existe déjà.';
      }
    }
    return 'Impossible de traiter les matières. Vérifiez le serveur puis réessayez.';
  }
}
