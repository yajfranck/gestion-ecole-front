import { Component, computed, input } from '@angular/core';
import { Subscription } from '../../../models/subscription/subscription.model';

/** Consommation des quotas de l'abonnement ; une limite absente signifie illimité. */
@Component({
  selector: 'app-subscription-usage',
  templateUrl: './subscription-usage.component.html',
  styleUrl: './subscription-usage.component.css'
})
export class SubscriptionUsageComponent {
  readonly subscription = input.required<Subscription>();
  protected readonly rows = computed(() => {
    const { usage, maxActiveStudents, maxStaff, maxCampuses } = this.subscription();
    return [
      { label: 'Élèves inscrits', used: usage.activeStudents, max: maxActiveStudents },
      { label: 'Employés actifs', used: usage.staff, max: maxStaff },
      { label: 'Campus actifs', used: usage.campuses, max: maxCampuses }
    ].map(row => ({ ...row, reached: row.max !== null && row.used >= row.max }));
  });
}
