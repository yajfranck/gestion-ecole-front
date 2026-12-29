import { INTL_LOCALE } from '../../../i18n/language';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubscriptionAccessService } from '../../../core/subscription-access.service';
import { SUBSCRIPTION_READ_ONLY_MESSAGE } from '../../../shared/subscription-error';
import { formatMoney } from '../../../shared/tuition';

const day = new Intl.DateTimeFormat(INTL_LOCALE, { dateStyle: 'long', timeZone: 'UTC' });

/** Avertissement affiché dans l'espace de l'école : échéance proche, retard ou lecture seule. */
@Component({
  selector: 'app-subscription-banner',
  imports: [RouterLink],
  templateUrl: './subscription-banner.component.html',
  styleUrl: './subscription-banner.component.css'
})
export class SubscriptionBannerComponent {
  protected readonly access = inject(SubscriptionAccessService);
  protected readonly notice = computed<{ text: string; blocked: boolean } | null>(() => {
    const view = this.access.current();
    const subscription = view?.subscription;
    if (!view || !subscription) return null;
    if (view.readOnly) return { text: SUBSCRIPTION_READ_ONLY_MESSAGE, blocked: true };
    const invoice = view.invoices.filter(item => item.status !== 'CANCELLED' && item.balance > 0).sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
    const due = invoice && ` Facture ${invoice.number} : ${formatMoney(invoice.balance, invoice.currency)} à payer avant le ${day.format(new Date(`${invoice.dueOn}T00:00:00Z`))}.`;
    if (subscription.status === 'PAST_DUE') return { text: `L’abonnement de l’école est en retard de paiement.${due ?? ''} Sans règlement, l’école passera en lecture seule.`, blocked: false };
    if (subscription.status === 'PENDING_PAYMENT') return { text: `L’abonnement de l’école attend son paiement.${due ?? ''}`, blocked: false };
    if (!view.dueSoon) return null;
    const end = subscription.status === 'TRIAL' ? subscription.trialEndsOn : subscription.currentPeriodEnd;
    return { text: `L’abonnement de l’école arrive à échéance${end ? ` le ${day.format(new Date(`${end}T00:00:00Z`))}` : ''}.${due ?? ''}`, blocked: false };
  });
}
