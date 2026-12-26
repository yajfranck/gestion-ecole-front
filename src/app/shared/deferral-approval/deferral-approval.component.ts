import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Motif d'approbation d'un report de paiement, commun à la création, à l'application d'un frais et à l'import. */
@Component({
  selector: 'app-deferral-approval',
  imports: [FormsModule],
  templateUrl: './deferral-approval.component.html',
  styleUrl: './deferral-approval.component.css'
})
export class DeferralApprovalComponent {
  /** Le compte peut accorder une dérogation (`can_payment_schedule_override`). */
  readonly allowed = input.required<boolean>();
  readonly required = input(true);
  readonly disabled = input(false);
  readonly reason = model('');
}
