import { effect, inject, Injectable, Injector, signal, untracked } from '@angular/core';
import { Campus } from '../models/campus/campus.model';
import { CampusService } from '../service/campus-service/campus.service';
import { WorkspaceContextService } from '../shared/workspace-context.service';
import { LicenseAccessService } from './license-access.service';
import { WorkspaceAccessService } from './workspace-access.service';

/**
 * Option « plusieurs campus » de l'établissement ouvert. Un administrateur d'école ne peut pas lire
 * le contenu des offres de licence : seule la réponse du serveur à la liste des campus tranche.
 * Tant qu'elle n'est pas positive, tout ce qui concerne les campus reste masqué.
 */
@Injectable({ providedIn: 'root' })
export class CampusAccessService {
  private readonly access = inject(WorkspaceAccessService);
  private readonly injector = inject(Injector);
  private readonly workspace = inject(WorkspaceContextService);
  private readonly state = signal<{ establishmentId: string; campuses: Campus[] } | null>(null);
  private readonly version = signal(0);

  constructor() {
    effect((onCleanup) => {
      this.version();
      const id = this.workspace.current()?.establishmentId;
      if (!id || !this.access.hasPermission('can_campus_read', id)) { this.state.set(null); return; }
      // Services créés seulement pour un compte autorisé : ce contrôle est injecté dans de nombreux écrans.
      const { license, api } = untracked(() => ({ license: this.injector.get(LicenseAccessService), api: this.injector.get(CampusService) }));
      if (license.loading() || license.decision('MULTI_CAMPUS', id) === 'blocked') { this.state.set(null); return; }
      const subscription = api.list(id, false, true).subscribe({
        next: campuses => this.state.set({ establishmentId: id, campuses }),
        error: () => this.state.set(null)
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  available(establishmentId: string): boolean {
    return !!establishmentId && this.state()?.establishmentId === establishmentId;
  }

  /** Campus actifs, proposés au rattachement d'une salle. */
  campuses(establishmentId: string): Campus[] {
    const state = this.state();
    return state?.establishmentId === establishmentId ? state.campuses : [];
  }

  /** À appeler après une création, une modification ou un archivage. */
  refresh(): void { this.version.update(value => value + 1); }
}
