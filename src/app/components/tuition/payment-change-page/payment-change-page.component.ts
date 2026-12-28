import { Component, inject } from '@angular/core';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { PaymentChangeReviewComponent } from '../payment-change-review/payment-change-review.component';

/** Page ouverte depuis l'alerte de l'en-tête : les demandes ne dépendent pas d'une année scolaire. */
@Component({
  selector: 'app-payment-change-page',
  imports: [PaymentChangeReviewComponent],
  templateUrl: './payment-change-page.component.html',
  styleUrl: './payment-change-page.component.css'
})
export class PaymentChangePageComponent {
  protected readonly workspace = inject(WorkspaceContextService).current;
}
