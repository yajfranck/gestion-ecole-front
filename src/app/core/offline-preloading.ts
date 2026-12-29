import { inject, Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { EMPTY, Observable } from 'rxjs';
import { WorkspaceAccessService } from './workspace-access.service';

/** Télécharge d'avance les écrans utilisables sans réseau, seulement pour les comptes qui y saisissent. */
@Injectable({ providedIn: 'root' })
export class OfflinePreloading implements PreloadingStrategy {
  private readonly access = inject(WorkspaceAccessService);

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const permission: unknown = route.data?.['offline'];
    return typeof permission === 'string' && this.access.has(permission) ? load() : EMPTY;
  }
}
