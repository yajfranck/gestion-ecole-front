import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideReceipt } from '@lucide/angular';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { StudentFeeCharge, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { OptionCardComponent } from '../../../shared/option-card/option-card.component';
import { defaultPaymentMethod, paymentDescriptionError } from '../../../shared/payment-description';
import { paymentOrderError } from '../../../shared/payment-order-error';
import { paymentRuleCode, paymentRuleError } from '../../../shared/payment-rule-error';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { StepperComponent } from '../../../shared/stepper/stepper.component';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { formatMoney } from '../../../shared/tuition';
import { OtherPaymentDescriptionComponent } from '../other-payment-description/other-payment-description.component';
import { PaymentOrderStatusComponent } from '../payment-order-status/payment-order-status.component';

/** Créances impayées de l'année et encaissement d'un règlement, affichés sous le formulaire d'encaissement. */
@Component({
  selector: 'app-outstanding-charges',
  imports: [FormsModule, FormModalComponent, LucideReceipt, OptionCardComponent, OtherPaymentDescriptionComponent, PaymentOrderStatusComponent, PermissionDirective, StepperComponent, TableActionDirective, TableActionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './outstanding-charges.component.html',
  styleUrl: './outstanding-charges.component.css'
})
export class OutstandingChargesComponent {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();

  private readonly tuitionService = inject(TuitionService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = inject(WorkspaceAccessService);

  protected readonly outstandingCharges = signal<StudentFeeCharge[]>([]);
  protected readonly paymentMethods = signal<TuitionPaymentMethod[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Élève dont on encaisse un règlement ; la fenêtre reste ouverte même en changeant de frais. */
  protected readonly paymentStudentId = signal<string | null>(null);
  protected readonly paymentChargeId = signal<string | null>(null);
  /** Le frais à régler est choisi avant que le formulaire de paiement apparaisse. */
  protected readonly paymentStep = signal<'fee' | 'payment'>('fee');
  protected readonly paymentSteps = [{ label: 'Frais à régler', shortLabel: 'Frais' }, { label: 'Paiement' }];
  protected readonly savingChargeId = signal<string | null>(null);
  protected readonly paymentError = signal<string | null>(null);
  private revision = 0;

  /** Créances impayées de l'élève en cours d'encaissement, choix de l'étape 1. */
  protected readonly studentCharges = computed(() => {
    const student = this.paymentStudentId();
    return student ? this.outstandingCharges().filter((charge) => charge.studentId === student) : [];
  });

  protected readonly selectedCharge = computed(() => {
    const id = this.paymentChargeId();
    return id ? this.studentCharges().find((charge) => charge.id === id) ?? null : null;
  });

  /** Le modèle de paiement de la créance a exigé une dérogation. */
  protected readonly derogationRequired = signal(false);
  protected derogationReason = '';
  protected paymentAmount: number | null = null;
  protected paymentMethodCode = '';
  protected paymentReference = '';
  protected paymentDescription = '';

  constructor() {
    this.toast.connect(this.paymentError, 'error');
    // Un changement d'établissement ou d'année vide les créances avant tout nouvel appel.
    effect(() => {
      this.establishmentId();
      this.academicYearId();
      untracked(() => this.reload());
    });
  }

  /** Recharge les créances et les moyens de paiement du périmètre courant. */
  reload(): void {
    const version = ++this.revision;
    this.outstandingCharges.set([]);
    this.closePayment();
    this.paymentError.set(null);
    this.loadError.set(null);
    const school = this.establishmentId();
    const year = this.academicYearId();

    if (this.access.hasPermission('can_tuition_read', school)) {
      this.tuitionService.getPaymentMethods(school).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (methods) => { if (version === this.revision) this.paymentMethods.set(methods); },
        error: () => { if (version === this.revision) this.paymentMethods.set([]); }
      });
    } else {
      this.paymentMethods.set([]);
    }

    if (!this.access.hasPermission('can_tuition_outstanding_read', school)) {
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.tuitionService.getOutstandingCharges(school, year).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (charges) => {
        if (version !== this.revision) return;
        this.outstandingCharges.set(charges);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        if (version !== this.revision) return;
        this.loadError.set(this.errorFor(error, 'Impossible de charger les soldes impayés.'));
        this.isLoading.set(false);
      }
    });
  }

  /** Ouvre l'encaissement sur le choix du frais, la créance cliquée étant proposée par défaut. */
  protected startPayment(charge: StudentFeeCharge): void {
    if (charge.paymentEligibility?.blocked) return;
    if (!this.access.hasAllPermissions(['can_payment_record', 'can_tuition_read'], this.establishmentId())) return;
    this.paymentStudentId.set(charge.studentId);
    this.paymentStep.set('fee');
    this.paymentMethodCode = defaultPaymentMethod(this.paymentMethods());
    this.selectFee(charge);
  }

  /** Change le frais retenu : le montant proposé suit toujours le solde de ce frais. */
  protected selectFee(charge: StudentFeeCharge): void {
    if (charge.paymentEligibility?.blocked) return;
    this.paymentChargeId.set(charge.id);
    this.paymentAmount = charge.balance;
    this.paymentReference = '';
    this.paymentDescription = '';
    this.derogationReason = '';
    this.derogationRequired.set(false);
    this.paymentError.set(null);
  }

  /** Passe au formulaire de paiement une fois le frais choisi. */
  protected confirmFee(): void {
    if (!this.selectedCharge()) { this.paymentError.set('Choisissez le frais à régler.'); return; }
    this.paymentError.set(null);
    this.paymentStep.set('payment');
  }

  /** Revient au choix du frais sans fermer la fenêtre. */
  protected backToFee(): void {
    if (this.savingChargeId()) return;
    this.paymentError.set(null);
    this.paymentStep.set('fee');
  }

  protected cancelPayment(): void {
    this.closePayment();
    this.paymentError.set(null);
  }

  private closePayment(): void {
    this.paymentStudentId.set(null);
    this.paymentChargeId.set(null);
    this.paymentStep.set('fee');
  }

  /** Résumé d'une créance proposée à l'étape 1 : solde, échéance et blocage éventuel. */
  protected chargeSummary(charge: StudentFeeCharge): string {
    const parts = [`Solde ${this.formatAmount(charge.balance, charge.currency)}`, `échéance ${charge.dueDate}`];
    if (charge.overdue) parts.push('en retard');
    const blocking = charge.paymentEligibility?.blocked ? charge.paymentEligibility.blockingFees : [];
    if (blocking.length) parts.push(`🔒 réglez d’abord ${blocking.map((fee) => fee.name).join(', ')}`);
    return parts.join(' · ');
  }

  protected recordPayment(charge: StudentFeeCharge): void {
    if (charge.paymentEligibility?.blocked) return;
    if (!this.access.hasAllPermissions(['can_payment_record', 'can_tuition_read'], this.establishmentId())) return;
    const descriptionError = paymentDescriptionError(this.paymentMethodCode, this.paymentDescription);
    if (descriptionError) { this.paymentError.set(descriptionError); return; }
    const amount = Number(this.paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > charge.balance || !this.paymentMethodCode) {
      this.paymentError.set('Le montant doit être positif, ne pas dépasser le solde et utiliser un moyen configuré.');
      return;
    }
    const reference = this.paymentReference.trim();
    if (reference.length > 120) {
      this.paymentError.set('La référence ne peut pas dépasser 120 caractères.');
      return;
    }

    const derogation = this.derogationReason.trim();
    if (this.derogationRequired() && (!derogation || !this.access.hasPermission('can_payment_schedule_override', this.establishmentId()))) {
      this.paymentError.set(derogation ? 'Votre compte ne permet pas d’accorder une dérogation.' : 'Renseignez le motif de la dérogation.');
      return;
    }

    const version = this.revision;
    this.paymentError.set(null);
    this.savingChargeId.set(charge.id);
    this.tuitionService.recordPayment(this.establishmentId(), this.academicYearId(), charge.studentId, charge.id, {
      amount,
      paymentMethodCode: this.paymentMethodCode,
      ...(this.paymentMethodCode === 'OTHER' ? { description: this.paymentDescription.trim() } : {}),
      ...(reference ? { reference } : {}),
      ...(this.derogationRequired() ? { derogationReason: derogation } : {})
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (payment) => {
        if (version !== this.revision) return;
        this.savingChargeId.set(null);
        this.closePayment();
        this.toast.success(`Paiement enregistré. Reçu ${payment.receiptNumber}.`);
        this.reload();
      },
      error: (error: unknown) => {
        if (version !== this.revision) return;
        if (paymentRuleCode(error) === 'PAYMENT_DEROGATION_REQUIRED') this.derogationRequired.set(true);
        this.paymentError.set(this.errorFor(error, 'Impossible d’enregistrer le paiement.', true));
        this.savingChargeId.set(null);
      }
    });
  }

  protected studentName(charge: StudentFeeCharge): string {
    return `${charge.studentFirstName} ${charge.studentLastName}`;
  }

  protected formatAmount(amount: number, currency: string): string {
    return formatMoney(amount, currency);
  }

  private errorFor(error: unknown, fallback: string, payment = false): string {
    const blocked = paymentOrderError(error) ?? paymentRuleError(error);
    if (blocked) return blocked;
    if (error instanceof HttpErrorResponse) {
      if (error.error?.code === 'PAYMENT_DESCRIPTION_REQUIRED') return 'Une description est obligatoire pour le moyen de paiement Autre.';
      if (error.status === 400) return payment
        ? 'Montant ou moyen de paiement invalide. Vérifiez le solde et le mode choisi.'
        : 'Certaines données sont invalides. Vérifiez les champs puis réessayez.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire.';
      if (error.status === 404) return 'L’établissement, l’année ou l’élément demandé est introuvable.';
      if (error.status === 409) return payment
        ? 'Le paiement dépasse le solde restant. Actualisez les créances.'
        : 'Un conflit empêche cette opération. Actualisez les créances puis réessayez.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return fallback;
  }
}
