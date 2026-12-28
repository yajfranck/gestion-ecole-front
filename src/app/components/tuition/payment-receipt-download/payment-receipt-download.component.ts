import { HttpErrorResponse } from '@angular/common/http';
import { booleanAttribute, ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';

@Component({
  selector: 'app-payment-receipt-download',
  imports: [TableActionDirective, TableActionsComponent],
  templateUrl: './payment-receipt-download.component.html',
  styleUrl: './payment-receipt-download.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentReceiptDownloadComponent {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly paymentId = input.required<string>();
  readonly receiptNumber = input('');
  /** Dans une ligne de tableau : la commande passe dans le menu d'actions commun. */
  readonly menu = input(false, { transform: booleanAttribute });
  private readonly access = inject(WorkspaceAccessService);
  private readonly api = inject(TuitionService);
  private readonly files = inject(FileDownloadService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly allowed = computed(() => this.access.hasPermission('can_payment_receipt_read', this.establishmentId()));
  protected readonly loading = signal(false);
  private readonly toast = inject(ToastService);

  protected download(): void {
    const school = this.establishmentId();
    const year = this.academicYearId();
    const payment = this.paymentId();
    if (!this.allowed() || this.loading() || !school || !year || !payment) return;
    const sameContext = (): boolean => school === this.establishmentId() && year === this.academicYearId() && payment === this.paymentId();
    const number = (this.receiptNumber() || payment).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
    this.loading.set(true);
    this.api.downloadReceipt(school, year, payment).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: blob => {
        if (!sameContext()) return;
        try { this.files.save(blob, `recu-${number}.pdf`); }
        catch { this.toast.error('Le téléchargement du reçu a échoué. Réessayez.'); }
      },
      error: (error: unknown) => {
        if (!sameContext()) return;
        this.toast.error(error instanceof HttpErrorResponse && [403, 404].includes(error.status)
          ? apiError(error) : 'Impossible de télécharger le reçu PDF. Réessayez.');
      },
    });
  }
}
