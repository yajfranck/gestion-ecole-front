import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { PaymentEligibility } from '../../../models/tuition/payment-order.model';

@Component({ selector: 'app-payment-order-status', imports: [CurrencyPipe], changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-order-status.component.html', styleUrl: './payment-order-status.component.css' })
export class PaymentOrderStatusComponent { readonly eligibility = input<PaymentEligibility | undefined>(); }
