import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Subscription, SubscriptionQuotas } from '../../../models/subscription/subscription.model';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { apiError } from '../../../shared/api-error';

/** Limites d'un abonnement en cours ; un champ vide signifie illimité. */
@Component({
  selector: 'app-subscription-quota-form',
  imports: [FormsModule],
  templateUrl: './subscription-quota-form.component.html',
  styleUrl: './subscription-quota-form.component.css'
})
export class SubscriptionQuotaFormComponent {
  private readonly api = inject(SubscriptionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly subscription = input.required<Subscription>();
  readonly saved = output<Subscription>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly quotas = signal<SubscriptionQuotas>({ maxActiveStudents: null, maxStaff: null, maxCampuses: null });
  protected readonly rows = computed(() => {
    const { usage } = this.subscription();
    const quotas = this.quotas();
    const rows: { key: keyof SubscriptionQuotas; label: string; used: number }[] = [
      { key: 'maxActiveStudents', label: 'Élèves inscrits', used: usage.activeStudents },
      { key: 'maxStaff', label: 'Employés', used: usage.staff },
      { key: 'maxCampuses', label: 'Campus', used: usage.campuses }
    ];
    return rows.map(row => {
      const value = quotas[row.key];
      return { ...row, value, below: value !== null && value < row.used };
    });
  });

  constructor() {
    effect(() => {
      const { maxActiveStudents, maxStaff, maxCampuses } = this.subscription();
      untracked(() => this.quotas.set({ maxActiveStudents, maxStaff, maxCampuses }));
    });
  }

  protected change(key: keyof SubscriptionQuotas, value: number | null): void {
    this.quotas.update(quotas => ({ ...quotas, [key]: value }));
  }

  protected save(): void {
    if (this.saving() || !this.access.hasPlatformPermission('can_subscription_update')) return;
    const quotas = this.quotas();
    if (Object.values(quotas).some(value => value !== null && (!Number.isInteger(value) || value < 0 || value > 2_147_483_647))) {
      this.error.set('Une limite doit être un nombre entier, 0 au minimum. Laissez vide pour illimité.');
      return;
    }
    this.setSaving(true);
    this.error.set(null);
    this.api.updateQuotas(this.subscription().id, quotas).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: subscription => { this.setSaving(false); this.saved.emit(subscription); },
      error: (error: unknown) => { this.setSaving(false); this.error.set(apiError(error)); }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
