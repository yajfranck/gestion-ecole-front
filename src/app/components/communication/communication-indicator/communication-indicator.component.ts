import { Component, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { NotificationService } from '../../../service/notification-service/notification.service';

/** Cloche de l'en-tête : seul accès aux notifications, avec le nombre à traiter. */
@Component({
  selector: 'app-communication-indicator',
  // Retour sur l'onglet : un message a pu être lu ailleurs, par exemple sur le téléphone.
  host: { '(window:focus)': 'communication.refreshOnNavigation()' },
  imports: [RouterLink],
  templateUrl: './communication-indicator.component.html',
  styleUrl: './communication-indicator.component.css'
})
export class CommunicationIndicatorComponent {
  protected readonly communication = inject(CommunicationSummaryService);
  protected readonly count = inject(NotificationService).count;
  protected readonly label = computed(() => this.count() ? `Notifications : ${this.count()} en attente` : 'Notifications');

  constructor() {
    effect(() => { if (this.communication.allowed()) untracked(() => this.communication.refreshOnNavigation()); });
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd) this.communication.refreshOnNavigation();
    });
  }
}
