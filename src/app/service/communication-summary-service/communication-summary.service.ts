import { HttpClient, HttpContext } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SILENT_FORBIDDEN } from '../../core/permission.interceptor';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { CommunicationSummary } from '../../models/communication/announcement.model';

/** Délai minimal entre deux lectures provoquées par la navigation. */
const NAVIGATION_INTERVAL_MS = 30_000;

/** Nombre d'annonces et de messages non lus du compte connecté. */
@Injectable({ providedIn: 'root' })
export class CommunicationSummaryService {
  private readonly http = inject(HttpClient);
  private readonly access = inject(WorkspaceAccessService);
  readonly allowed = computed(() => this.access.has('can_communication_read_self'));
  readonly summary = signal<CommunicationSummary | null>(null);
  private request: Subscription | null = null;
  private refreshedAt = 0;

  constructor() {
    effect(() => {
      if (this.allowed()) return;
      this.request?.unsubscribe();
      this.refreshedAt = 0;
      this.summary.set(null);
    });
  }

  /** À chaque changement de page, sans dépasser une lecture par intervalle. */
  refreshOnNavigation(): void {
    if (Date.now() - this.refreshedAt >= NAVIGATION_INTERVAL_MS) this.refresh();
  }

  refresh(): void {
    if (!this.allowed()) return;
    this.refreshedAt = Date.now();
    this.request?.unsubscribe();
    this.request = this.http.get<CommunicationSummary>(`${environment.apiUrl}/me/communication-summary`, { context: new HttpContext().set(SILENT_FORBIDDEN, true) }).subscribe({
      next: summary => this.summary.set(summary),
      // L'indicateur est accessoire : en cas d'échec, la dernière valeur connue reste affichée.
      error: () => undefined
    });
  }
}
