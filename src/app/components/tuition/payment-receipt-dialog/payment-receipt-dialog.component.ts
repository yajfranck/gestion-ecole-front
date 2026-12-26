import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { PaymentReceipt } from '../../../models/tuition/tuition.model';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { ReversalBadgeComponent } from '../../../shared/reversal-badge/reversal-badge.component';
import { PaymentReceiptDownloadComponent } from '../payment-receipt-download/payment-receipt-download.component';

/** Reçu d'un paiement et son PDF. */
@Component({
  selector: 'app-payment-receipt-dialog',
  imports: [DatePipe, DialogComponent, MoneyPipe, PaymentReceiptDownloadComponent, ReversalBadgeComponent],
  templateUrl: './payment-receipt-dialog.component.html',
  styleUrl: './payment-receipt-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentReceiptDialogComponent {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly receipt = input.required<PaymentReceipt>();
  readonly closed = output<void>();
}
