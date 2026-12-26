import { Component, computed, input } from '@angular/core';
import { formatMoney } from '../tuition';

/** Signale un paiement annulé ou remboursé ; n'affiche rien sinon. */
@Component({
  selector: 'app-reversal-badge',
  templateUrl: './reversal-badge.component.html',
  styleUrl: './reversal-badge.component.css'
})
export class ReversalBadgeComponent {
  readonly amount = input.required<number>();
  readonly reversed = input<number | null | undefined>(0);
  readonly currency = input.required<string>();
  protected readonly full = computed(() => (this.reversed() ?? 0) >= this.amount());
  protected readonly text = computed(() => formatMoney(this.reversed() ?? 0, this.currency()));
}
