import { Component, computed, DestroyRef, DOCUMENT, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaymentChangeAlertService } from '../../../service/payment-change-alert-service/payment-change-alert.service';

const REFRESH_INTERVAL_MS = 60_000;

/** Raccourci de l'en-tête vers les demandes de la caisse, avec le nombre à valider. */
@Component({
  selector: 'app-payment-change-indicator',
  imports: [RouterLink],
  templateUrl: './payment-change-indicator.component.html',
  styleUrl: './payment-change-indicator.component.css'
})
export class PaymentChangeIndicatorComponent {
  protected readonly alerts = inject(PaymentChangeAlertService);
  protected readonly label = computed(() => {
    const count = this.alerts.count();
    return count ? `Demandes à valider : ${count} en attente` : 'Demandes à valider';
  });

  constructor() {
    const document = inject(DOCUMENT);
    // Un onglet en arrière-plan n'interroge pas le serveur ; il se met à jour dès qu'il est rouvert.
    const refresh = () => { if (!document.hidden) this.alerts.refresh(); };
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    inject(DestroyRef).onDestroy(() => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); });
  }
}
