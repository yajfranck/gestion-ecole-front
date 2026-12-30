import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { COLLECT_FEE_PERMISSION, FEATURE_PERMISSIONS } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { Enrollment } from '../../../models/enrollment/enrollment.model';
import { paymentChangeMessage } from '../../../models/payment-change/payment-change.model';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { CollectFeeRequest, CollectionInstallment, CollectionOption, FeeCollectionForm, FeeCollectionResult } from '../../../models/tuition/fee-collection.model';
import type { BlockingFee } from '../../../models/tuition/payment-order.model';
import type { TuitionFeeType, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { FeeCollectionService } from '../../../service/fee-collection-service/fee-collection.service';
import { PaymentChangeService } from '../../../service/payment-change-service/payment-change.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { defaultPaymentMethod, paymentDescriptionError } from '../../../shared/payment-description';
import { PaymentOperation } from '../../../shared/payment-operation';
import { deferralApprovalNeeded, paymentRuleCode } from '../../../shared/payment-rule-error';
import { StudentAutocompleteComponent } from '../../../shared/student-autocomplete/student-autocomplete.component';
import { CURRENCY_OPTIONS, formatMoney, validTuitionAmount } from '../../../shared/tuition';
import { EnrollmentJourneyComponent } from '../../enrollment/enrollment-journey/enrollment-journey.component';
import { OtherPaymentDescriptionComponent } from '../other-payment-description/other-payment-description.component';
import { PaymentOrderStatusComponent } from '../payment-order-status/payment-order-status.component';
import { PaymentReceiptDownloadComponent } from '../payment-receipt-download/payment-receipt-download.component';

/** Frais « Autres » saisi au moment de l'encaissement, absent du catalogue. */
const CUSTOM_FEE = 'custom';

/** Encaissement de tout type de frais : le formulaire suit le type choisi et son modèle de paiement. */
@Component({
  selector: 'app-fee-collection',
  imports: [DatePipe, FormsModule, DialogComponent, EnrollmentJourneyComponent, OtherPaymentDescriptionComponent, PaymentOrderStatusComponent,
    PaymentReceiptDownloadComponent, StudentAutocompleteComponent],
  templateUrl: './fee-collection.component.html',
  styleUrl: './fee-collection.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FeeCollectionComponent {
  private readonly api = inject(FeeCollectionService);
  private readonly changeApi = inject(PaymentChangeService);
  private readonly enrollmentApi = inject(EnrollmentService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly operation = new PaymentOperation();
  protected readonly access = inject(WorkspaceAccessService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly classes = input<SchoolClass[]>([]);
  readonly students = input<Student[]>([]);
  readonly feeTypes = input<TuitionFeeType[]>([]);
  readonly paymentMethods = input<TuitionPaymentMethod[]>([]);
  /**
   * Élève imposé (bouton « Encaisser » d'une ligne d'élève) : seul le type de frais reste à choisir,
   * puis l'éligibilité de l'élève à ce type est expliquée avant tout formulaire.
   */
  readonly fixedStudent = input<Student | null>(null);
  /** Type de frais et classe envisagée d'un élève venu d'une demande d'admission, pas encore inscrit. */
  readonly initialFeeTypeId = input('');
  readonly initialClassId = input('');
  /** Un versement ou une inscription a modifié les soldes de l'année. */
  readonly collected = output<void>();
  /** L'élève n'a pas de dossier : il est créé avec sa classe dans le parcours d'inscription. */
  readonly newStudentRequested = output<void>();
  /** Type de frais choisi (vide à la réinitialisation) : la liste des créances s'y restreint. */
  readonly feeTypeChange = output<string>();

  protected readonly customFee = CUSTOM_FEE;
  protected readonly currencyOptions = CURRENCY_OPTIONS;
  protected readonly journey = viewChild(EnrollmentJourneyComponent);

  protected readonly feeTypeId = signal('');
  protected readonly form = signal<FeeCollectionForm | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly student = signal<Student | null>(null);
  /** Réponse à « L'élève a-t-il déjà un dossier ? », posée pour la préinscription et l'inscription. */
  protected readonly studentExists = signal<boolean | null>(null);
  protected readonly schoolClassId = signal('');
  protected readonly choice = signal('');
  protected readonly amount = signal<number | null>(null);
  /** Rangs cochés quand ils ne suivent pas l'ordre des échéances ; null : les tranches cochées se déduisent du montant. */
  private readonly picked = signal<readonly number[] | null>(null);
  protected readonly method = signal('');
  protected readonly reference = signal('');
  protected readonly methodDescription = signal('');
  protected readonly applyDiscount = signal(false);
  protected readonly derogationReason = signal('');
  /** Le serveur a exigé une dérogation que les montants affichés ne laissaient pas prévoir. */
  protected readonly derogationAsked = signal(false);
  protected readonly otherDescription = signal('');
  protected readonly otherAmount = signal<number | null>(null);
  protected readonly otherCurrency = signal<string>(CURRENCY_OPTIONS[0].code);
  readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<FeeCollectionResult | null>(null);
  protected readonly journeyOpen = signal(false);
  protected readonly enrollments = signal<Enrollment[]>([]);
  protected readonly enrollment = signal<Enrollment | null>(null);
  private request?: Subscription;

  protected readonly canCollect = computed(() => this.access.allows(COLLECT_FEE_PERMISSION, this.establishmentId()));
  protected readonly canCreateStudent = computed(() => this.access.allows(FEATURE_PERMISSIONS.newStudent, this.establishmentId()));
  protected readonly canEnroll = computed(() => this.access.hasAllPermissions(['can_enrollment_create', 'can_student_read', 'can_school_class_read'], this.establishmentId()));
  protected readonly canDerogate = computed(() => this.access.hasPermission('can_payment_schedule_override', this.establishmentId()));
  /** Sans habilitation, la dérogation se demande : le versement n'est enregistré qu'après accord. */
  protected readonly canRequestDerogation = computed(() => !this.canDerogate() && !this.isCustom() && this.access.hasPermission('can_payment_change_create', this.establishmentId()));
  protected readonly canCreateOtherFee = computed(() => !!this.form()?.customFeeAllowed && this.access.hasPermission('can_tuition_create', this.establishmentId()));
  protected readonly journeyStudents = computed(() => {
    const current = this.student();
    return current ? [current, ...this.students().filter(student => student.id !== current.id)] : this.students();
  });
  protected readonly isCustom = computed(() => this.choice() === CUSTOM_FEE);
  protected readonly option = computed<CollectionOption | null>(() => this.form()?.options.find(option => option.feeId === this.choice()) ?? null);
  protected readonly currency = computed(() => this.isCustom() ? this.otherCurrency() : this.option()?.currency ?? CURRENCY_OPTIONS[0].code);
  private readonly discount = computed(() => this.applyDiscount() ? this.option()?.discountProposal?.amount ?? 0 : 0);
  /** Montant maximal encaissable, remise choisie déduite. */
  protected readonly payable = computed(() => this.isCustom() ? Number(this.otherAmount() ?? 0) : Math.max(0, cents((this.option()?.balance ?? 0) - this.discount())));
  protected readonly expected = computed(() => this.isCustom() ? this.payable() : Math.min(this.payable(), this.option()?.expectedAmount ?? 0));
  /** Seuil du versement partiel : la première tranche choisie quand l'ordre n'est pas suivi. */
  protected readonly minimum = computed(() => this.outOfOrder() ? this.tranches().find(item => item.picked)!.due : this.expected());
  protected readonly belowExpected = computed(() => {
    const amount = Number(this.amount() ?? 0);
    return !this.isCustom() && amount > 0 && amount < this.minimum();
  });
  /**
   * Tranches restantes, de la plus proche à la plus lointaine : l'ordre dans lequel le serveur affecte un versement.
   * L'état coché se déduit du montant, qui reste modifiable à la main.
   */
  protected readonly tranches = computed<Tranche[]>(() => {
    const option = this.option();
    if (!option || option.installments.length < 2 && !option.paid) return [];
    const sorted = [...option.installments].sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.order - b.order);
    const payable = this.payable(), received = cents(Number(this.amount() ?? 0)), picked = this.picked();
    let owed = 0, total = 0;
    return sorted.map(item => {
      const due = cents(Math.min(cents(owed + item.amount), payable) - Math.min(owed, payable));
      owed = cents(owed + item.amount);
      if (picked && !picked.includes(item.order)) return { ...item, due, picked: false, selected: false, partial: 0 };
      const before = total;
      total = cents(total + due);
      return { ...item, due, picked: due > 0 && received > before, selected: due > 0 && received >= total, partial: received > before && received < total ? cents(received - before) : 0 };
    });
  });
  /** Tranches laissées impayées avant la dernière tranche réglée : elles exigent une dérogation. */
  protected readonly skipped = computed<Tranche[]>(() => {
    const items = this.tranches(), last = items.map(item => item.picked).lastIndexOf(true);
    return items.slice(0, Math.max(0, last)).filter(item => item.due > 0 && !item.picked);
  });
  protected readonly outOfOrder = computed(() => this.skipped().length > 0);
  protected readonly skippedLabels = computed(() => this.skipped().map(item => `« ${item.label} »`).join(', '));
  protected readonly refused = computed(() => this.belowExpected() && this.option()?.partialPaymentPolicy === 'REFUSED');
  protected readonly needsDerogation = computed(() => this.derogationAsked() || this.outOfOrder()
    || (this.belowExpected() && this.option()?.partialPaymentPolicy === 'DEROGATION_REQUIRED')
    || (this.applyDiscount() && !!this.option()?.discountProposal?.derogationRequired));

  /**
   * Motif pour lequel l'élève ne peut pas encore régler le type choisi ; null quand le formulaire peut s'afficher.
   * L'inscription requise garde son propre bloc, avec l'action « Inscrire cet élève ».
   */
  protected readonly ineligibility = computed<Ineligibility | null>(() => {
    const form = this.form(), student = this.student();
    if (!form || !student || this.loading() || form.nextStep !== 'COLLECT' || this.canCreateOtherFee()) return null;
    const type = `« ${form.feeTypeName} »`;
    if (!form.options.length) return {
      title: 'Aucun frais à encaisser pour ce type',
      detail: `Aucun frais ${type} n’est prévu pour ${fullName(student)} cette année, ni pour sa classe. Créez-le dans Finances › Gérer › Frais ou choisissez un autre type.`,
      blockingFees: []
    };
    const open = form.options.filter(option => option.balance !== 0);
    if (!open.length) return {
      title: 'Frais déjà soldés',
      detail: `Tous les frais ${type} de ${fullName(student)} sont déjà réglés pour cette année.`,
      blockingFees: []
    };
    if (open.every(option => option.paymentEligibility?.blocked)) {
      const fees = new Map(open.flatMap(option => option.paymentEligibility?.blockingFees ?? []).map(fee => [fee.chargeId, fee]));
      return {
        title: 'Paiement bloqué par l’ordre de paiement',
        detail: `${fullName(student)} doit d’abord régler des frais prioritaires avant de pouvoir payer ${type}.`,
        blockingFees: [...fees.values()]
      };
    }
    return null;
  });

  constructor() {
    effect(() => {
      this.establishmentId(); this.academicYearId(); this.fixedStudent();
      const feeType = this.initialFeeTypeId();
      untracked(() => { this.reset(); if (feeType) this.selectType(feeType); });
    });
    effect(() => {
      const first = defaultPaymentMethod(this.paymentMethods());
      untracked(() => { if (!this.method()) this.method.set(first); });
    });
  }

  protected selectType(id: string): void {
    this.feeTypeId.set(id);
    this.feeTypeChange.emit(id);
    this.studentExists.set(null);
    this.schoolClassId.set(this.initialClassId());
    this.result.set(null); this.enrollment.set(null);
    this.load();
  }

  protected answer(exists: boolean): void {
    if (!exists) { if (this.canCreateStudent()) this.newStudentRequested.emit(); return; }
    this.studentExists.set(true);
  }

  protected selectStudent(student: Student): void {
    this.student.set(student);
    this.result.set(null); this.enrollment.set(null);
    this.load();
  }

  protected changeStudent(): void {
    if (this.fixedStudent()) return;
    this.student.set(null);
    this.studentExists.set(null);
    this.schoolClassId.set('');
    this.result.set(null); this.enrollment.set(null);
    this.load();
  }

  protected selectClass(id: string): void {
    this.schoolClassId.set(id);
    this.load();
  }

  protected selectPlan(id: string): void {
    this.load(id);
  }

  protected selectFee(id: string): void {
    this.choice.set(id);
    this.picked.set(null);
    this.applyDiscount.set(false);
    this.derogationAsked.set(false); this.derogationReason.set('');
    this.error.set(null);
    this.amount.set(id === CUSTOM_FEE ? this.otherAmount() : this.expected() || null);
  }

  /** Chaque tranche se coche librement ; en laisser une impayée avant une autre demande une dérogation. */
  protected toggleTranche(tranche: Tranche, box: HTMLInputElement): void {
    const chosen = new Set(this.picked() ?? this.tranches().filter(item => item.selected).map(item => item.order));
    if (box.checked) chosen.add(tranche.order); else chosen.delete(tranche.order);
    const open = this.tranches().filter(item => item.due > 0), kept = open.filter(item => chosen.has(item.order));
    this.picked.set(kept.some((item, index) => item !== open[index]) ? kept.map(item => item.order) : null);
    this.amount.set(cents(kept.reduce((total, item) => total + item.due, 0)) || null);
    this.error.set(null);
    // Une tranche encore entamée par le montant saisi n'est pas cochée : la case suit toujours le montant.
    box.checked = this.tranches().find(item => item.order === tranche.order)?.selected ?? false;
  }

  protected setOtherAmount(amount: number | null): void {
    // Par défaut, un achat divers se règle en totalité.
    if (this.amount() === this.otherAmount()) this.amount.set(amount);
    this.otherAmount.set(amount);
  }

  protected toggleDiscount(apply: boolean): void {
    const untouched = this.amount() === this.expected() || this.picked() !== null;
    // La remise change le montant des tranches : le choix repart de la tranche attendue.
    this.picked.set(null);
    this.applyDiscount.set(apply);
    if (untouched || Number(this.amount()) > this.payable()) this.amount.set(this.expected() || null);
  }

  protected reload(): void { this.load(this.option()?.selectedPlanId ?? undefined); }

  private load(paymentPlanId?: string): void {
    this.request?.unsubscribe();
    this.loadError.set(null); this.error.set(null);
    const feeTypeId = this.feeTypeId();
    if (!feeTypeId || !this.canCollect()) { this.form.set(null); this.loading.set(false); return; }
    const previousChoice = this.choice();
    this.loading.set(true);
    this.request = this.api.form(this.establishmentId(), this.academicYearId(), {
      feeTypeId, studentId: this.student()?.id, schoolClassId: this.schoolClassId() || undefined, paymentPlanId
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: form => {
        this.form.set(form);
        this.loading.set(false);
        const open = form.options.filter(option => option.balance !== 0 && !option.paymentEligibility?.blocked);
        const kept = open.find(option => option.feeId === previousChoice);
        this.selectFee(kept?.feeId ?? (open.length === 1 && !this.canCreateOtherFee() ? open[0].feeId : open.length === 0 && this.canCreateOtherFee() ? CUSTOM_FEE : ''));
      },
      error: (error: unknown) => { this.form.set(null); this.loadError.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected submit(): void {
    const student = this.student(), form = this.form(), option = this.option();
    if (this.saving() || !student || !form || !this.canCollect() || (!option && !this.isCustom())) return;
    if (option?.paymentEligibility?.blocked || option?.selectionRequired) return;
    const problem = this.validate();
    if (problem) { this.error.set(problem); return; }
    const reference = this.reference().trim();
    const request: CollectFeeRequest = {
      studentId: student.id, feeTypeId: form.feeTypeId,
      ...(option ? { feeId: option.feeId } : { otherFee: { description: this.otherDescription().trim(), amount: Number(this.otherAmount()), currency: this.otherCurrency() } }),
      ...(option && !form.enrollmentId && form.schoolClassId ? { schoolClassId: form.schoolClassId } : {}),
      ...(option?.selectedPlanId ? { paymentPlanId: option.selectedPlanId } : {}),
      amount: Number(this.amount()), paymentMethodCode: this.method(),
      ...(reference ? { reference } : {}),
      ...(this.method() === 'OTHER' ? { description: this.methodDescription().trim() } : {}),
      ...(this.applyDiscount() ? { applyProposedDiscount: true } : {}),
      ...(this.needsDerogation() ? { derogationReason: this.derogationReason().trim() } : {}),
      ...(this.outOfOrder() ? { installmentOrders: this.tranches().filter(item => item.picked).map(item => item.order) } : {})
    };
    this.saving.set(true); this.error.set(null);
    if (this.needsDerogation() && this.canRequestDerogation()) { this.requestDerogation(request); return; }
    this.api.collect(this.establishmentId(), this.academicYearId(), request, this.operation.forRequest(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.operation.complete();
        this.saving.set(false);
        this.result.set(result);
        this.resetPayment();
        this.toast.success(`Paiement enregistré. Reçu ${result.payment.receiptNumber}.`);
        this.collected.emit();
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const code = paymentRuleCode(error);
        if (code === 'PAYMENT_DEROGATION_REQUIRED' || code === 'DISCOUNT_DEROGATION_REQUIRED' || code === 'INSTALLMENT_ORDER_DEROGATION_REQUIRED' || deferralApprovalNeeded(error)) this.derogationAsked.set(true);
        this.error.set(apiError(error));
      }
    });
  }

  private requestDerogation(request: CollectFeeRequest): void {
    this.changeApi.requestCollection(this.establishmentId(), this.academicYearId(), request, this.operation.forRequest(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: change => {
        this.operation.complete();
        this.saving.set(false);
        this.resetPayment();
        this.toast.success(paymentChangeMessage(change));
        if (change.status === 'APPLIED') this.collected.emit();
        this.load();
      },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiError(error)); }
    });
  }

  private validate(): string | null {
    if (this.isCustom()) {
      const description = this.otherDescription().trim();
      if (!description || description.length > 500) return 'Décrivez l’objet du paiement (tenue, APE…) en 500 caractères maximum.';
      if (!validTuitionAmount(Number(this.otherAmount()))) return 'Saisissez le montant du frais, positif et avec deux décimales au plus.';
    }
    const amount = Number(this.amount());
    if (!validTuitionAmount(amount)) return 'Saisissez un montant reçu positif, avec deux décimales au plus.';
    if (amount > this.payable()) return `Le montant reçu ne peut pas dépasser le solde de ${this.money(this.payable())}.`;
    const chosen = this.tranches().filter(item => item.picked).reduce((total, item) => total + item.due, 0);
    if (this.outOfOrder() && amount > cents(chosen)) return `Le montant reçu dépasse les tranches cochées (${this.money(cents(chosen))}). Cochez une autre tranche ou corrigez le montant.`;
    if (this.refused()) return `Le modèle de paiement n’accepte pas un versement inférieur à ${this.money(this.minimum())}.`;
    if (this.needsDerogation()) {
      if (!this.canDerogate() && !this.canRequestDerogation()) return 'Cette opération exige une dérogation que votre compte ne permet pas d’accorder.';
      if (!this.derogationReason().trim()) return 'Renseignez le motif de la dérogation.';
    }
    if (!this.method()) return 'Choisissez un moyen de paiement.';
    return paymentDescriptionError(this.method(), this.methodDescription());
  }

  protected startEnrollment(): void {
    if (!this.canEnroll() || !this.student()) return;
    if (!this.access.hasPermission('can_enrollment_read', this.establishmentId())) { this.enrollments.set([]); this.journeyOpen.set(true); return; }
    // Les inscriptions existantes servent à afficher les places restantes par salle.
    this.loading.set(true);
    this.enrollmentApi.getEnrollments(this.establishmentId(), this.academicYearId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: enrollments => { this.enrollments.set(enrollments); this.loading.set(false); this.journeyOpen.set(true); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(apiError(error)); }
    });
  }

  protected onEnrolled(enrollment: Enrollment): void {
    this.journeyOpen.set(false);
    this.enrollment.set(enrollment);
    this.toast.success('L’inscription a été enregistrée. Vous pouvez encaisser ses frais.');
    this.collected.emit();
    this.load();
  }

  protected onJourneyStudent(student: Student): void {
    if (this.student()?.id === student.id) this.student.set(student);
  }

  protected money(amount: number, currency = this.currency()): string { return formatMoney(amount, currency); }

  private resetPayment(): void {
    this.picked.set(null);
    this.reference.set(''); this.methodDescription.set('');
    this.otherDescription.set(''); this.otherAmount.set(null); this.amount.set(null); this.choice.set('');
  }

  private reset(): void {
    this.request?.unsubscribe();
    this.operation.complete();
    this.resetPayment();
    // Toujours émis : un formulaire recréé (retour sur l'onglet) ne doit pas laisser la liste filtrée sur un ancien type.
    this.feeTypeChange.emit('');
    this.feeTypeId.set(''); this.student.set(this.fixedStudent()); this.studentExists.set(null); this.schoolClassId.set('');
    this.form.set(null); this.result.set(null); this.enrollment.set(null); this.journeyOpen.set(false);
    this.loading.set(false); this.loadError.set(null); this.error.set(null);
  }
}

interface Tranche extends CollectionInstallment {
  /** Montant à régler, remise choisie déduite. */
  readonly due: number;
  /** Réglée, même en partie, par ce versement. */
  readonly picked: boolean;
  /** Réglée en entier : la case est cochée. */
  readonly selected: boolean;
  /** Part couverte par le montant saisi quand il n'atteint pas la tranche entière. */
  readonly partial: number;
}

function cents(value: number): number { return Math.round(value * 100) / 100; }

function fullName(student: Student): string { return `${student.firstName} ${student.lastName}`; }

interface Ineligibility { readonly title: string; readonly detail: string; readonly blockingFees: readonly BlockingFee[] }
