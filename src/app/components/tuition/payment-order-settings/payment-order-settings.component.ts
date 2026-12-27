import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { apiError } from '../../../shared/api-error';
import type { PaymentOrderConfiguration, PaymentOrderMode } from '../../../models/tuition/payment-order.model';
import type { TuitionFee } from '../../../models/tuition/tuition.model';
import { PaymentOrderService } from '../../../service/payment-order-service/payment-order.service';
import { ToastService } from '../../../service/toast-service/toast.service';

@Component({ selector: 'app-payment-order-settings', imports: [FormsModule], changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-order-settings.component.html', styleUrl: './payment-order-settings.component.css' })
export class PaymentOrderSettingsComponent {
  readonly establishmentId = input.required<string>(); readonly catalogRevision = input(''); readonly saved = output<void>();
  /** Frais de l’année, null tant qu’ils ne sont pas connus : un type classé sans frais défini ne réclame rien aux élèves. */
  readonly fees = input<readonly TuitionFee[] | null>(null);
  private readonly api = inject(PaymentOrderService); private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly access = inject(WorkspaceAccessService); private readonly destroyRef = inject(DestroyRef);
  protected readonly configuration = signal<PaymentOrderConfiguration | null>(null); protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null); private readonly toast = inject(ToastService); private revision = 0;
  constructor() { effect(() => { const school = this.establishmentId(); this.catalogRevision(); untracked(() => this.load(school)); }); }
  protected coverage(feeTypeId: string): 'NONE' | 'PARTIAL' | null {
    const fees = this.fees();
    if (!fees) return null;
    const matching = fees.filter(fee => fee.feeTypeId === feeTypeId);
    if (!matching.length) return 'NONE';
    return matching.some(fee => fee.scope === 'ACADEMIC_YEAR') ? null : 'PARTIAL';
  }
  protected load(school = this.establishmentId()): void {
    const revision = ++this.revision; this.configuration.set(null); this.error.set(null);
    this.api.get(school).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: config => { if (revision === this.revision) this.configuration.set(config); }, error: error => { if (revision === this.revision) this.error.set(apiError(error)); } });
  }
  protected setEnabled(enabled: boolean): void { this.configuration.update(c => c ? {...c, enabled} : c); }
  protected setMode(mode: PaymentOrderMode): void { this.configuration.update(c => c ? {...c, mode} : c); }
  protected setBlocking(id: string, blocking: boolean): void { this.configuration.update(c => c ? {...c, feeTypes: c.feeTypes.map(t => t.feeTypeId === id ? {...t, blocking} : t)} : c); }
  protected move(index: number, offset: number): void {
    this.configuration.update(c => { if (!c || index + offset < 0 || index + offset >= c.feeTypes.length) return c;
      const types = [...c.feeTypes]; [types[index], types[index + offset]] = [types[index + offset], types[index]];
      return {...c, feeTypes: types.map((type, i) => ({...type, priority: i + 1}))}; });
  }
  protected save(): void {
    const config = this.configuration(); const school = this.establishmentId();
    if (!config || this.busy() || !this.access.hasPermission('can_tuition_fee_type_update', school)) return;
    this.confirmation.confirm('Enregistrer cet ordre de paiement ? Les nouvelles règles s’appliqueront aux prochains versements, y compris aux frais déjà facturés.', () => {
      if (school !== this.establishmentId() || this.busy()) return;
      this.busy.set(true); this.error.set(null);
      this.api.save(school, config).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: saved => { this.busy.set(false); if (school !== this.establishmentId()) return; this.configuration.set(saved); this.toast.success('L’ordre de paiement a été enregistré.'); this.saved.emit(); }, error: error => { this.busy.set(false); if (school === this.establishmentId()) this.error.set(apiError(error)); } });
    });
  }
}
