import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucidePlus } from '@lucide/angular';
import { Observable } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { TechnicalAdmin } from '../../../models/technical-admin/technical-admin.model';
import { TechnicalAdminService } from '../../../service/technical-admin-service/technical-admin.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { invitationNotSent, TECHNICAL_ADMIN_INVITATION_NOT_SENT } from '../../../shared/invitation-error';
import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { TechnicalAdminFormComponent } from '../technical-admin-form/technical-admin-form.component';

/** Administrateurs techniques : invités et désactivés par le seul super administrateur. */
@Component({
  selector: 'app-technical-admin-list',
  imports: [DatePipe, DialogComponent, LucidePlus, PaginationComponent, TableActionDirective, TableActionsComponent, TechnicalAdminFormComponent],
  templateUrl: './technical-admin-list.component.html',
  styleUrl: './technical-admin-list.component.css'
})
export class TechnicalAdminListComponent {
  private readonly api = inject(TechnicalAdminService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly admins = signal<TechnicalAdmin[] | null>(null);
  protected readonly pages = paginate(() => this.admins() ?? []);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly pendingId = signal<string | null>(null);
  protected readonly canCreate = computed(() => this.access.hasPlatformPermission('can_technical_admin_create'));
  protected readonly canUpdate = computed(() => this.access.hasPlatformPermission('can_technical_admin_update'));

  constructor() { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: admins => { this.admins.set(admins); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  /** L'e-mail n'est pas parti, ou le lien a dépassé 48 heures. */
  protected invitationInvalid(admin: TechnicalAdmin): boolean {
    return admin.status === 'INVITED' && (!admin.invitationExpiresAt || Date.parse(admin.invitationExpiresAt) <= Date.now());
  }

  protected onSaved(email: string | null): void {
    this.creating.set(false);
    if (email) this.toast.success(`Invitation envoyée à ${email}.`);
    else this.toast.error(TECHNICAL_ADMIN_INVITATION_NOT_SENT);
    this.load();
  }

  protected resend(admin: TechnicalAdmin): void {
    this.confirmation.confirm(`Renvoyer une invitation à ${admin.email} ? Le lien envoyé précédemment ne fonctionnera plus.`,
      () => this.run(admin, this.api.resendInvitation(admin.id), `Invitation envoyée à ${admin.email}.`), 'Renvoyer l’invitation');
  }

  protected deactivate(admin: TechnicalAdmin): void {
    const name = this.name(admin);
    this.confirmation.confirm(admin.activated ? `Désactiver ${name} ? Son accès à la plateforme sera coupé immédiatement.`
      : `Désactiver ${name} ? Le lien d’invitation ne fonctionnera plus.`,
      () => this.run(admin, this.api.deactivate(admin.id), `${name} a été désactivé.`), 'Désactiver un administrateur technique');
  }

  protected reactivate(admin: TechnicalAdmin): void {
    const name = this.name(admin);
    this.confirmation.confirm(admin.activated ? `Réactiver ${name} ? Son accès à la plateforme sera rétabli avec son mot de passe actuel.`
      : `Réactiver ${name} ? Renvoyez ensuite l’invitation si le lien a expiré.`,
      () => this.run(admin, this.api.reactivate(admin.id), `${name} a été réactivé.`), 'Réactiver un administrateur technique');
  }

  protected name(admin: TechnicalAdmin): string { return `${admin.firstName} ${admin.lastName}`; }

  private run(admin: TechnicalAdmin, request: Observable<unknown>, message: string): void {
    if (this.pendingId()) return;
    this.pendingId.set(admin.id);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.pendingId.set(null); this.toast.success(message); this.load(); },
      error: (error: unknown) => {
        this.pendingId.set(null);
        this.toast.error(invitationNotSent(error) ? 'L’e-mail n’a pas pu être envoyé. Réessayez.' : apiError(error));
        this.load();
      }
    });
  }
}
