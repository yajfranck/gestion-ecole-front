import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import type { GuardianChild } from '../../../models/guardian/guardian.model';
import type { PaymentNotification } from '../../../models/payment-schedule/payment-schedule.model';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { apiError } from '../../../shared/api-error';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-guardian-payment-notifications',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guardian-payment-notifications.component.html',
  styleUrl: './guardian-payment-notifications.component.css'
})
export class GuardianPaymentNotificationsComponent {
  readonly children = input<readonly GuardianChild[]>([]);
  private readonly api = inject(PaymentScheduleService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = signal<PaymentNotification[]>([]);
  protected readonly loading = signal(false);
  /** Au moins une page reçue : sans elle, l'absence de rappel n'est pas établie. */
  protected readonly loaded = signal(false);
  protected readonly hasMore = signal(false);
  protected readonly error = signal<string | null>(null);
  private nextPage = 0;
  private request: Subscription | null = null;
  protected readonly alerts = computed(() => this.notifications().flatMap(notification => {
    const child = this.children().find(item => item.id === notification.studentId);
    return child ? [{ ...notification, name: `${child.firstName} ${child.lastName}` }] : [];
  }));

  constructor() {
    effect(() => { if (this.children().length) untracked(() => this.reload()); });
  }

  private reload(): void {
    this.request?.unsubscribe();
    this.notifications.set([]);
    this.loaded.set(false);
    this.hasMore.set(false);
    this.nextPage = 0;
    this.loading.set(false);
    this.loadNext();
  }

  /** Page suivante, ou la même après une erreur ; les rappels déjà affichés restent. */
  protected loadNext(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.guardianNotifications(this.nextPage, PAGE_SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        // Un rappel créé entre deux lectures décale les pages : ne pas le répéter.
        this.notifications.update(current => [...current, ...items.filter(item => !current.some(known => known.id === item.id))]);
        this.nextPage++;
        this.hasMore.set(items.length === PAGE_SIZE);
        this.loaded.set(true);
        this.loading.set(false);
      },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }
}
