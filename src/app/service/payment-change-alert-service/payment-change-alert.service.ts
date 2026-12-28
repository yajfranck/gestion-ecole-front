import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import type { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { WorkspaceContextService } from '../../shared/workspace-context.service';
import { PaymentChangeService } from '../payment-change-service/payment-change.service';
import { ToastService } from '../toast-service/toast.service';

/** Prévient l'administrateur ou son délégué des demandes de la caisse, sur toutes les pages. */
@Injectable({ providedIn: 'root' })
export class PaymentChangeAlertService {
  private readonly api = inject(PaymentChangeService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(WorkspaceContextService);
  private readonly toast = inject(ToastService);

  /** École ouverte, sinon la première dont le compte valide les demandes. */
  readonly school = computed<string | null>(() => [this.context.current()?.establishmentId, ...Object.keys(this.access.establishmentPermissions?.() ?? {})]
    .find(id => !!id && this.access.hasPermission('can_payment_change_review', id)) ?? null);
  readonly count = signal(0);
  private request: Subscription | null = null;

  constructor() {
    effect(() => {
      this.school();
      untracked(() => { this.count.set(0); this.refresh(); });
    });
  }

  refresh(): void {
    this.request?.unsubscribe();
    const school = this.school();
    if (!school) return;
    this.request = this.api.pendingCount(school).subscribe({
      next: count => {
        if (count > this.count()) this.toast.info(count > 1 ? `${count} demandes de la caisse attendent votre validation.` : 'Une demande de la caisse attend votre validation.', { title: 'Double validation' });
        this.count.set(count);
      },
      // L'alerte est accessoire : en cas d'échec, la dernière valeur connue reste affichée.
      error: () => undefined
    });
  }
}
