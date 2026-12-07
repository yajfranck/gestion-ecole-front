import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FeePaymentDraft, FeePaymentItem } from '../../../models/payment-schedule/fee-payment.model';
import { PAYMENT_MODE_LABELS, type PaymentMode } from '../../../models/payment-schedule/payment-schedule.model';
import { previewFeePayment } from '../../../shared/fee-payment';

@Component({
  selector: 'app-fee-payment-editor',
  imports: [FormsModule],
  templateUrl: './fee-payment-editor.component.html',
  styleUrl: './fee-payment-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeePaymentEditorComponent {
  readonly draft = model.required<FeePaymentDraft>();
  readonly amount = input<number | null>(null);
  readonly startsOn = input('');
  readonly endsOn = input('');
  readonly canConfigure = input(true);
  protected readonly modes = Object.entries(PAYMENT_MODE_LABELS) as [PaymentMode, string][];
  protected readonly preview = computed(() => previewFeePayment(this.draft(), this.amount(), this.startsOn(), this.endsOn()));
  protected readonly detailed = computed(() => this.draft().mode === 'INSTALLMENTS' || (this.draft().mode === 'PERIODIC' && this.draft().periodicity === 'CUSTOM'));
  protected readonly valuesRequired = computed(() => this.draft().mode === 'INSTALLMENTS' || this.draft().items.some(item => item.value !== null));

  protected set<K extends keyof FeePaymentDraft>(key: K, value: FeePaymentDraft[K]): void {
    this.draft.update(draft => ({ ...draft, [key]: value }));
  }

  protected setMode(mode: PaymentMode): void {
    if (!this.canConfigure() && mode !== 'FULL') return;
    this.set('mode', mode);
    if (mode === 'INSTALLMENTS' && !this.draft().items.length) {
      this.addItem();
      this.addItem();
    }
  }

  protected addItem(): void {
    const items = this.draft().items;
    if (items.length >= 500) return;
    this.set('items', [...items, {
      id: Math.max(0, ...items.map(item => item.id)) + 1,
      label: `Versement ${items.length + 1}`, value: null, percentage: false,
      dueDate: '', requiredAtEnrollment: false,
    }]);
  }

  protected updateItem<K extends keyof FeePaymentItem>(id: number, key: K, value: FeePaymentItem[K]): void {
    this.set('items', this.draft().items.map(item => item.id === id ? { ...item, [key]: value } : item));
  }

  protected removeItem(id: number): void {
    this.set('items', this.draft().items.filter(item => item.id !== id));
  }
}
