import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Subscription as RxSubscription } from 'rxjs';
import { SchoolSubscription } from '../models/subscription/subscription.model';
import { SubscriptionService } from '../service/subscription-service/subscription.service';
import { apiError } from '../shared/api-error';
import { WorkspaceContextService } from '../shared/workspace-context.service';
import { WorkspaceAccessService } from './workspace-access.service';

/** Abonnement de l'établissement ouvert. Le serveur seul applique la lecture seule et les quotas. */
@Injectable({ providedIn: 'root' })
export class SubscriptionAccessService {
  private readonly api = inject(SubscriptionService);
  private readonly context = inject(WorkspaceContextService);
  private readonly access = inject(WorkspaceAccessService);
  readonly establishmentId = computed(() => {
    const id = this.context.current()?.establishmentId;
    return id && this.access.hasPermission('can_subscription_read', id) ? id : null;
  });
  readonly current = signal<SchoolSubscription | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private request: RxSubscription | null = null;

  constructor() {
    effect(() => {
      this.establishmentId();
      untracked(() => { this.current.set(null); this.refresh(); });
    });
  }

  refresh(): void {
    this.request?.unsubscribe();
    this.error.set(null);
    const id = this.establishmentId();
    this.loading.set(!!id);
    if (!id) return;
    this.request = this.api.forEstablishment(id).subscribe({
      next: subscription => { this.current.set(subscription); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }
}
