import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { CASH_CLOSING_ERRORS, CASH_METHOD, CashClosing, OpenCashDesk, OpenCashLine } from '../../../models/cash-closing/cash-closing.model';
import { Page } from '../../../models/page/page.model';
import { CashClosingService } from '../../../service/cash-closing-service/cash-closing.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError, apiErrorCode } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { serverPages } from '../../../shared/pagination/server-pages';

/** Le caissier compte et signe sa caisse ; une autre personne contresigne. */
@Component({
  selector: 'app-cash-closing',
  imports: [DatePipe, FormsModule, MoneyPipe, PaginationComponent],
  templateUrl: './cash-closing.component.html',
  styleUrl: './cash-closing.component.css'
})
export class CashClosingComponent {
  private readonly api = inject(CashClosingService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  protected readonly cashMethod = CASH_METHOD;
  protected readonly canClose = computed(() => this.access.hasPermission('can_payment_closing_create', this.establishmentId()));
  protected readonly canReadAll = computed(() => this.access.hasPermission('can_payment_closing_read', this.establishmentId()));
  protected readonly canVerify = computed(() => this.access.hasPermission('can_payment_closing_verify', this.establishmentId()));
  protected readonly desk = signal<OpenCashDesk | null>(null);
  protected readonly deskError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** Saisies par ligne ; vide tant que le montant n'est pas compté. */
  protected readonly counted = signal<Record<string, number | null>>({});
  protected readonly floats = signal<Record<string, number | null>>({});
  protected readonly comment = signal('');
  private readonly attempt = signal(0);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly invalidPeriod = computed(() => !!this.from() && !!this.to() && this.to() < this.from());
  protected readonly closings = serverPages<{ search?: string; from: string; to: string }, Page<CashClosing>>({
    scope: () => (this.canReadAll() || this.canClose()) && !this.invalidPeriod() ? this.establishmentId() : null,
    filters: () => ({ from: this.from(), to: this.to() }),
    load: (filters, page) => this.api.search(this.establishmentId(), filters, page)
  });
  protected readonly listError = computed(() => this.closings.error() ? apiError(this.closings.error()) : null);
  protected readonly allCounted = computed(() => (this.desk()?.lines ?? []).every(line => this.counted()[this.key(line)] != null));
  protected readonly hasDifference = computed(() => (this.desk()?.lines ?? []).some(line => !!this.difference(line)));

  constructor() {
    effect(onCleanup => {
      this.attempt();
      const establishmentId = this.establishmentId();
      if (!this.canClose()) { this.desk.set(null); return; }
      const request = this.api.current(establishmentId).subscribe({
        next: desk => { this.desk.set(desk); this.deskError.set(null); },
        error: (error: unknown) => { this.desk.set(null); this.deskError.set(apiError(error)); }
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected key(line: OpenCashLine): string { return `${line.paymentMethodCode}:${line.currency}`; }

  protected setCounted(line: OpenCashLine, value: number | null): void { this.counted.update(all => ({ ...all, [this.key(line)]: value })); }

  protected setFloat(line: OpenCashLine, value: number | null): void { this.floats.update(all => ({ ...all, [this.key(line)]: value })); }

  protected expected(line: OpenCashLine): number { return line.expected + (this.floats()[this.key(line)] ?? 0); }

  /** Null tant que le montant n'est pas compté ; arrondi au centime. */
  protected difference(line: OpenCashLine): number | null {
    const counted = this.counted()[this.key(line)];
    return counted == null ? null : Math.round((counted - this.expected(line)) * 100) / 100;
  }

  protected refresh(): void { this.attempt.update(value => value + 1); }

  protected close(): void {
    const desk = this.desk(), comment = this.comment().trim();
    if (!desk?.lines.length || this.busy()) return;
    const amounts = desk.lines.flatMap(line => [this.counted()[this.key(line)], this.floats()[this.key(line)] ?? 0]);
    if (amounts.some(amount => amount == null || !(amount >= 0))) { this.formError.set('Saisissez chaque montant compté, zéro compris.'); return; }
    if (this.hasDifference() && !comment) { this.formError.set(CASH_CLOSING_ERRORS['DIFFERENCE_COMMENT_REQUIRED']); return; }
    this.formError.set(null);
    this.confirmation.confirm('Signer cette clôture ? Elle ne pourra plus être modifiée.', () => {
      this.busy.set(true);
      this.api.close(this.establishmentId(), {
        lines: desk.lines.map(line => ({ paymentMethodCode: line.paymentMethodCode, currency: line.currency, expected: line.expected,
          openingFloat: this.floats()[this.key(line)] ?? 0, counted: this.counted()[this.key(line)]! })),
        comment: comment || null
      }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.busy.set(false); this.counted.set({}); this.floats.set({}); this.comment.set('');
          this.toast.success('Caisse clôturée et signée.');
          this.refresh(); this.closings.reload();
        },
        error: (error: unknown) => { this.busy.set(false); this.formError.set(this.message(error)); if (apiErrorCode(error) === 'CASH_MOVED') this.refresh(); }
      });
    }, 'Signer la clôture');
  }

  protected verifiable(closing: CashClosing): boolean { return !closing.verifiedAt && !closing.own && this.canVerify(); }

  protected verify(closing: CashClosing): void {
    this.confirmation.confirm(`Contresigner la clôture de ${closing.cashier} ?`, () => {
      if (this.busy()) return;
      this.busy.set(true);
      this.api.verify(this.establishmentId(), closing.id, null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.busy.set(false); this.toast.success('Clôture contresignée.'); this.closings.reload(); },
        error: (error: unknown) => { this.busy.set(false); this.toast.error(this.message(error)); this.closings.reload(); }
      });
    }, 'Contresigner');
  }

  private message(error: unknown): string { return CASH_CLOSING_ERRORS[apiErrorCode(error) ?? ''] ?? apiError(error); }
}
