import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { SubscriptionAccessService } from '../../../core/subscription-access.service';
import { BILLING_PERIOD_LABELS, SUBSCRIPTION_STATUS_LABELS, subscriptionTone } from '../../../models/subscription/subscription.model';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { SaasInvoiceListComponent } from '../saas-invoice-list/saas-invoice-list.component';
import { SubscriptionUsageComponent } from '../subscription-usage/subscription-usage.component';

/** Abonnement de l'école au logiciel, consulté par l'école sans action possible. */
@Component({
  selector: 'app-subscription-overview',
  imports: [DatePipe, MoneyPipe, SaasInvoiceListComponent, SubscriptionUsageComponent],
  templateUrl: './subscription-overview.component.html',
  styleUrl: './subscription-overview.component.css'
})
export class SubscriptionOverviewComponent {
  protected readonly access = inject(SubscriptionAccessService);
  protected readonly labels = SUBSCRIPTION_STATUS_LABELS;
  protected readonly periods = BILLING_PERIOD_LABELS;
  protected readonly tone = subscriptionTone;
}
