import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Motif obligatoire d'une action sensible sur un abonnement, une facture ou un paiement. */
@Component({
  selector: 'app-subscription-reason-form',
  imports: [FormsModule],
  templateUrl: './subscription-reason-form.component.html',
  styleUrl: './subscription-reason-form.component.css'
})
export class SubscriptionReasonFormComponent {
  readonly explanation = input.required<string>();
  readonly action = input.required<string>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly confirmed = output<string>();
  readonly cancelled = output<void>();
  protected readonly reason = signal('');

  protected submit(): void {
    const reason = this.reason().trim();
    if (reason && !this.busy()) this.confirmed.emit(reason);
  }
}
