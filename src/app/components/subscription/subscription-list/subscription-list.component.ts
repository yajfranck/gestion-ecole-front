import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription as RxSubscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Page } from '../../../models/page/page.model';
import { BILLING_PERIOD_LABELS, Subscription, SUBSCRIPTION_STATUS_LABELS, SubscriptionStatus, subscriptionTone } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { SubscriptionDetailComponent } from '../subscription-detail/subscription-detail.component';
import { SubscriptionFormComponent } from '../subscription-form/subscription-form.component';

/** Abonnements des écoles au logiciel, gérés par la plateforme. */
@Component({
  selector: 'app-subscription-list',
  imports: [DatePipe, FormsModule, MoneyPipe, DialogComponent, PaginationComponent, TableActionDirective, TableActionsComponent, SubscriptionDetailComponent, SubscriptionFormComponent],
  templateUrl: './subscription-list.component.html',
  styleUrl: './subscription-list.component.css'
})
export class SubscriptionListComponent {
  private readonly api = inject(SubscriptionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly status = signal<SubscriptionStatus | ''>('');
  protected readonly page = signal<Page<Subscription> | null>(null);
  protected readonly selected = signal<Subscription | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly toast = inject(ToastService);
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly labels = SUBSCRIPTION_STATUS_LABELS;
  protected readonly periods = BILLING_PERIOD_LABELS;
  protected readonly statuses = Object.entries(SUBSCRIPTION_STATUS_LABELS) as [SubscriptionStatus, string][];
  protected readonly tone = subscriptionTone;
  /** La création lit aussi les écoles et le catalogue des offres. */
  protected readonly canCreate = computed(() => this.access.hasPlatformPermission('can_subscription_create') && this.access.hasAllPermissions(['can_establishment_read', 'can_license_offer_read']));
  private request: RxSubscription | null = null;

  constructor() {
    this.load();
  }

  protected filter(status: SubscriptionStatus | ''): void {
    this.status.set(status);
    this.selected.set(null);
    this.load();
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.list(this.status(), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.page.set(result); this.loading.set(false); this.syncSelected(result); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected onChanged(): void { this.load(this.page()?.page); }

  protected onCreated(subscription: Subscription): void {
    this.creating.set(false);
    this.toast.success(`Abonnement créé pour ${subscription.establishmentName}. La première facture est émise.`);
    this.status.set('');
    this.selected.set(subscription);
    this.load();
  }

  /** Après une action, l'abonnement ouvert peut sortir du filtre : le filtre est alors retiré. */
  private syncSelected(result: Page<Subscription>): void {
    const selected = this.selected();
    if (!selected) return;
    const fresh = result.content.find(item => item.id === selected.id);
    if (fresh) this.selected.set(fresh);
    else if (this.status()) { this.status.set(''); this.load(); }
  }
}
