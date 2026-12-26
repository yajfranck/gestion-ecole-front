import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Announcement, ANNOUNCEMENT_AUDIENCE_LABELS, ANNOUNCEMENT_STATUS_LABELS, AnnouncementStatus } from '../../../models/communication/announcement.model';
import { Page } from '../../../models/page/page.model';
import { AnnouncementService } from '../../../service/announcement-service/announcement.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { AnnouncementFormComponent } from '../announcement-form/announcement-form.component';

/** Gestion des annonces d'une école, du brouillon à l'archivage. */
@Component({
  selector: 'app-announcement-list',
  imports: [DatePipe, FormsModule, DialogComponent, PaginationComponent, TableActionDirective, TableActionsComponent, AnnouncementFormComponent],
  templateUrl: './announcement-list.component.html',
  styleUrl: './announcement-list.component.css'
})
export class AnnouncementListComponent {
  private readonly api = inject(AnnouncementService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly summary = inject(CommunicationSummaryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  protected readonly establishmentId = computed(() => this.params()?.get('establishmentId') ?? '');
  protected readonly status = signal<AnnouncementStatus | ''>('');
  protected readonly page = signal<Page<Announcement> | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly toast = inject(ToastService);
  protected readonly editing = signal<{ item: Announcement | null } | null>(null);
  protected readonly viewed = signal<Announcement | null>(null);
  protected readonly statusLabels = ANNOUNCEMENT_STATUS_LABELS;
  protected readonly statuses = Object.entries(ANNOUNCEMENT_STATUS_LABELS) as [AnnouncementStatus, string][];
  protected readonly tones = { DRAFT: 'status-warning', PUBLISHED: 'status-success', ARCHIVED: 'status-neutral' };
  private request: Subscription | null = null;

  constructor() {
    effect(() => {
      this.establishmentId();
      untracked(() => { this.page.set(null); this.editing.set(null); this.viewed.set(null); this.load(); });
    });
  }

  protected can(action: 'read' | 'create' | 'update' | 'publish' | 'archive'): boolean {
    return this.access.hasPermission(`can_announcement_${action}`, this.establishmentId());
  }

  protected audience(item: Announcement): string {
    const count = item.schoolClassIds.length;
    return count ? `Tuteurs de ${count} classe${count > 1 ? 's' : ''}` : ANNOUNCEMENT_AUDIENCE_LABELS[item.audience];
  }

  protected expired(item: Announcement): boolean {
    return item.status === 'PUBLISHED' && !!item.expiresAt && Date.parse(item.expiresAt) <= Date.now();
  }

  protected filter(status: AnnouncementStatus | ''): void {
    this.status.set(status);
    this.load();
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    if (!this.establishmentId() || !this.can('read')) return;
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.list(this.establishmentId(), this.status(), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.page.set(result); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected edit(item: Announcement | null): void {
    if (this.busy() || !this.can(item ? 'update' : 'create')) return;
    this.viewed.set(null);
    this.editing.set({ item });
  }

  protected onSaved(created: boolean): void {
    this.editing.set(null);
    this.toast.success(created ? 'Brouillon créé. Publiez-le pour l’envoyer aux destinataires.' : 'Brouillon enregistré.');
    this.load(created ? 0 : this.page()?.page);
  }

  protected publish(item: Announcement): void {
    this.transition(item, 'publish', `Publier « ${item.title} » pour : ${this.audience(item)} ? L’annonce sera visible immédiatement et ne pourra plus être modifiée.`, 'Annonce publiée.');
  }

  protected archive(item: Announcement): void {
    this.transition(item, 'archive', `Archiver « ${item.title} » ? Les destinataires ne la verront plus.`, 'Annonce archivée.');
  }

  private transition(item: Announcement, action: 'publish' | 'archive', question: string, message: string): void {
    if (this.busy() || !this.can(action)) return;
    this.confirmation.confirm(question, () => {
      this.busy.set(true);
      this.api.transition(item.establishmentId, item.id, action).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.busy.set(false);
          this.viewed.set(null);
          this.toast.success(message);
          this.summary.refresh();
          this.load(this.page()?.page);
        },
        error: (error: unknown) => { this.busy.set(false); this.toast.error(apiError(error)); }
      });
    }, action === 'publish' ? 'Publier l’annonce' : 'Archiver l’annonce');
  }
}
