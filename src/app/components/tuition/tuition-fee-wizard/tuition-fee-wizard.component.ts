import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideSchool, LucideTriangleAlert, LucideUser, LucideUsers } from '@lucide/angular';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student } from '../../../models/student/student.model';
import {
  CreateTuitionFeeRequest,
  FeeCreationResponse,
  OTHER_FEE_TYPE_CODE,
  TuitionFee,
  TuitionFeeScope,
  TuitionFeeType,
  UpdateTuitionFeeRequest
} from '../../../models/tuition/tuition.model';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { OptionCardComponent } from '../../../shared/option-card/option-card.component';
import { StepperComponent, StepperStep } from '../../../shared/stepper/stepper.component';
import { DeferralApprovalComponent } from '../../../shared/deferral-approval/deferral-approval.component';
import { DEFERRAL_APPROVAL_MESSAGE, deferralApprovalNeeded } from '../../../shared/payment-rule-error';
import { CURRENCY_OPTIONS, formatMoney, validTuitionAmount } from '../../../shared/tuition';

import { FeePaymentEditorComponent } from '../fee-payment-editor/fee-payment-editor.component';
import type { PaymentPlan } from '../../../models/payment-schedule/payment-schedule.model';
import { paymentModelSummary } from '../../../shared/payment-model';
import { feePaymentFromTerms, newFeePayment, previewFeePayment } from '../../../shared/fee-payment';
import { subscriptionError } from '../../../shared/subscription-error';

const DEFAULT_CURRENCY = 'XOF';
const LAST_STEP = 3;

/** Création d'un frais, ou modification de celui reçu dans `fee` avec les mêmes champs. */
@Component({
  selector: 'app-tuition-fee-wizard',
  imports: [DeferralApprovalComponent, FeePaymentEditorComponent, FormsModule, DatePipe, DialogComponent, StepperComponent, OptionCardComponent, LucideSchool, LucideUsers, LucideUser, LucideTriangleAlert],
  templateUrl: './tuition-fee-wizard.component.html',
  styleUrl: './tuition-fee-wizard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TuitionFeeWizardComponent implements OnInit {
  protected readonly access = inject(WorkspaceAccessService);
  private readonly tuition = inject(TuitionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmation = inject(ConfirmationDialogService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly academicYearStartsOn = input('');
  readonly academicYearEndsOn = input('');
  readonly classes = input<SchoolClass[]>([]);
  readonly students = input<Student[]>([]);
  readonly feeTypes = input<TuitionFeeType[]>([]);
  readonly paymentPlans = input<PaymentPlan[]>([]);
  /** Frais à modifier ; absent pour une création. */
  readonly fee = input<TuitionFee | null>(null);
  readonly updated = output<FeeCreationResponse>();
  readonly created = output<FeeCreationResponse>();
  readonly feeTypeCreated = output<TuitionFeeType>();
  readonly closed = output<void>();

  /** Un frais déjà dû garde son tarif, son type, sa portée et son règlement ; sans indication du serveur, il est traité comme dû. */
  protected readonly locked = computed(() => !!this.fee() && this.fee()!.billed !== false);
  protected readonly currencyOptions = computed<readonly { code: string; label: string }[]>(() => {
    const current = this.fee()?.currency;
    return !current || CURRENCY_OPTIONS.some(option => option.code === current) ? CURRENCY_OPTIONS : [...CURRENCY_OPTIONS, { code: current, label: current }];
  });
  /** Types proposés, avec celui du frais modifié même s'il a été désactivé depuis. */
  protected readonly typeOptions = computed<TuitionFeeType[]>(() => {
    const fee = this.fee();
    return !fee || this.feeTypes().some(type => type.id === fee.feeTypeId) ? this.feeTypes()
      : [...this.feeTypes(), { id: fee.feeTypeId, establishmentId: fee.establishmentId, code: fee.feeTypeCode, name: fee.feeTypeName, enabled: false, createdAt: '', updatedAt: '' } as TuitionFeeType];
  });
  protected readonly step = signal(1);
  protected readonly name = signal('');
  protected readonly feeTypeId = signal('');
  private readonly autoFeeTypeId = signal('');
  protected readonly amount = signal<number | null>(null);
  protected readonly currency = signal<string>(DEFAULT_CURRENCY);
  protected readonly paymentDraft = signal(newFeePayment());
  protected readonly paymentPreview = computed(() => previewFeePayment(this.paymentDraft(), this.amount(), this.academicYearStartsOn(), this.academicYearEndsOn()));
  protected readonly canConfigurePayments = computed(() => this.access.hasPermission('can_payment_plan_create', this.establishmentId()));
  protected readonly planSummary = paymentModelSummary;
  protected readonly description = signal('');
  protected readonly descriptionRequired = computed(() => this.selectedFeeType()?.code === OTHER_FEE_TYPE_CODE);
  /** Modèles du type de frais ; un règlement propre au frais les remplacerait tous. */
  protected readonly typePlans = computed(() => this.paymentPlans().filter(plan => plan.enabled && !plan.feeId && plan.feeTypeId === this.feeTypeId()
    && (!plan.academicYearId || plan.academicYearId === this.academicYearId())));
  private readonly ownRules = signal(false);
  /** Règlements enregistrés pour le frais modifié. */
  private readonly feePlans = computed(() => { const id = this.fee()?.id; return id ? this.paymentPlans().filter(plan => plan.enabled && plan.feeId === id) : []; });
  /** Le règlement actuel ne peut pas être ressaisi ici : on propose de le garder tel quel. */
  protected readonly keepOffered = signal(false);
  protected readonly keepsRules = signal(false);
  protected readonly canFollowModel = computed(() => !this.feePlans().length || this.access.hasPermission('can_payment_plan_delete', this.establishmentId()));
  protected readonly usesModel = computed(() => this.typePlans().length > 0 && !this.ownRules() && !this.keepsRules());
  private readonly rule = computed(() => this.keepsRules() ? 'KEEP' : this.usesModel() ? 'MODEL' : 'OWN');
  /** Le frais porte son propre règlement au lieu de suivre un modèle ou les règles existantes. */
  protected readonly ownTerms = computed(() => !this.locked() && this.canConfigurePayments() && !this.usesModel() && !this.keepsRules());
  protected readonly scope = signal<TuitionFeeScope>('ACADEMIC_YEAR');
  protected readonly selectedClassIds = signal<string[]>([]);
  protected readonly studentId = signal('');
  protected readonly isSaving = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Le serveur a demandé l'approbation du report pour les élèves déjà inscrits. */
  protected readonly deferralAsked = signal(false);
  protected readonly deferralReason = signal('');
  protected readonly canApproveDeferral = computed(() => this.access.hasPermission('can_payment_schedule_override', this.establishmentId()));

  protected readonly creatingType = signal(false);
  protected readonly newTypeCode = signal('');
  protected readonly newTypeName = signal('');
  protected readonly isSavingType = signal(false);
  protected readonly typeError = signal<string | null>(null);

  protected readonly selectedFeeType = computed(() => this.typeOptions().find(type => type.id === this.feeTypeId()) ?? null);
  protected readonly selectedStudent = computed(() => this.students().find(student => student.id === this.studentId()) ?? null);
  protected readonly selectedClasses = computed(() => this.classes().filter(item => this.selectedClassIds().includes(item.id)));
  /** Élèves inscrits que la modification rend redevables. */
  protected readonly newlyConcerned = computed(() => {
    const fee = this.fee();
    if (!fee || this.scope() === 'STUDENT') return fee && fee.studentId !== this.studentId() ? 1 : 0;
    if (fee.scope === 'ACADEMIC_YEAR') return 0;
    return (this.scope() === 'SCHOOL_CLASS' ? this.selectedClasses() : this.classes()).filter(item => !fee.schoolClassIds.includes(item.id))
      .reduce((total, item) => total + item.enrolledStudentCount, 0);
  });
  private initial = { input: '', draft: '', rule: '' };
  protected readonly validAmount = computed(() => {
    const value = this.amount();
    return value !== null && validTuitionAmount(Number(value));
  });
  protected readonly impactStudents = computed(() => {
    const scope = this.scope();
    if (scope === 'STUDENT') return this.studentId() ? 1 : 0;
    const concerned = scope === 'SCHOOL_CLASS' ? this.selectedClasses() : this.classes();
    return concerned.reduce((total, item) => total + item.enrolledStudentCount, 0);
  });
  protected readonly impactTotal = computed(() => this.impactStudents() * (this.paymentPreview().total || Number(this.amount() ?? 0)));
  protected readonly reachableStep = computed(() => {
    for (let step = 1; step < LAST_STEP; step++) if (!this.isValid(step)) return step;
    return LAST_STEP;
  });
  protected readonly steps = computed<StepperStep[]>(() => ['Tarif et élèves concernés', 'Règlement', 'Vérification']
    .map((label, index) => ({ label, disabled: this.isSaving() || index + 1 > this.reachableStep() })));
  protected readonly canCreateType = computed(() => this.access.hasPermission('can_tuition_fee_type_create', this.establishmentId()));
  protected readonly canCreateFee = computed(() => this.access.hasAllPermissions(['can_tuition_create', 'can_tuition_fee_type_read'], this.establishmentId()));

  constructor() {
    effect(() => {
      const types = this.feeTypes();
      untracked(() => {
        if (!this.feeTypeId() && types.length === 1) {
          this.feeTypeId.set(types[0].id);
          // Présélection automatique : elle ne compte pas comme une saisie à protéger.
          this.autoFeeTypeId.set(types[0].id);
        }
      });
    });
  }

  ngOnInit(): void {
    const fee = this.fee();
    if (!fee) return;
    this.name.set(fee.name);
    this.feeTypeId.set(fee.feeTypeId);
    this.description.set(fee.description ?? '');
    this.amount.set(fee.amount);
    this.currency.set(fee.currency);
    this.scope.set(fee.scope);
    this.selectedClassIds.set([...fee.schoolClassIds]);
    this.studentId.set(fee.studentId ?? '');
    const plans = this.feePlans();
    const own = plans.length === 1 && plans[0].defaultPlan && !plans[0].enrollmentType && !plans[0].schoolClassId && !plans[0].schoolClassIds?.length && !plans[0].studentIds?.length ? plans[0] : null;
    const draft = own ? feePaymentFromTerms(own.terms, fee.dueDate, fee.amount, this.academicYearStartsOn(), this.academicYearEndsOn()) : null;
    this.paymentDraft.set(draft ?? { ...newFeePayment(), dueDate: fee.dueDate });
    this.ownRules.set(!!draft);
    // Règlement illisible, trop détaillé pour ce formulaire ou non modifiable par ce compte : il est conservé.
    const keeps = !this.access.hasPermission('can_payment_plan_read', this.establishmentId()) || plans.length > 0 && (!draft || !this.canConfigurePayments());
    this.keepOffered.set(keeps);
    this.keepsRules.set(keeps);
    this.initial = { input: this.inputState(), draft: JSON.stringify(this.paymentDraft()), rule: this.rule() };
  }

  private inputState(): string {
    return JSON.stringify([this.name(), this.feeTypeId(), this.description(), this.amount(), this.currency(), this.scope(), this.selectedClassIds(), this.studentId(), this.rule(), this.paymentDraft()]);
  }

  /** Classe déjà facturée : elle ne se retire plus. */
  protected lockedClass(id: string): boolean { return this.locked() && this.fee()!.schoolClassIds.includes(id); }

  protected isValid(step: number): boolean {
    if (step === 1) {
      if (!this.name().trim() || this.name().trim().length > 120 || !this.selectedFeeType()
        || !this.validAmount() || (this.descriptionRequired() && !this.description().trim()) || this.description().trim().length > 500 || !this.currencyOptions().some(option => option.code === this.currency())) return false;
      if (this.scope() === 'SCHOOL_CLASS') return this.selectedClassIds().length > 0
        && this.selectedClassIds().every(id => this.classes().some(item => item.id === id) || !!this.fee()?.schoolClassIds.includes(id));
      if (this.scope() === 'STUDENT') return !!this.selectedStudent() || !!this.studentId() && this.studentId() === this.fee()?.studentId;
      return this.scope() === 'ACADEMIC_YEAR';
    }
    if (step === 2) return this.locked() || !this.paymentPreview().error && (this.ownTerms() || this.paymentDraft().mode === 'FULL');
    return true;
  }

  protected goTo(step: number): void {
    if (this.isSaving() || step > this.reachableStep()) return;
    this.step.set(step);
  }

  protected next(): void {
    if (this.isSaving() || this.step() >= LAST_STEP || !this.isValid(this.step())) return;
    this.step.update(step => step + 1);
  }

  protected previous(): void {
    if (this.isSaving() || this.step() === 1) return;
    this.step.update(step => step - 1);
  }

  protected selectScope(scope: TuitionFeeScope): void {
    if (this.isSaving() || this.locked()) return;
    this.scope.set(scope);
  }

  protected toggleClass(id: string, checked: boolean): void {
    if (this.isSaving() || this.lockedClass(id) || !this.classes().some(item => item.id === id)) return;
    this.selectedClassIds.update(ids => checked ? [...new Set([...ids, id])] : ids.filter(item => item !== id));
  }

  protected readonly allClassesSelected = computed(() => this.classes().every(item => this.selectedClassIds().includes(item.id)));

  protected toggleAllClasses(): void {
    if (this.isSaving()) return;
    const kept = this.selectedClassIds().filter(id => this.lockedClass(id));
    this.selectedClassIds.set(this.allClassesSelected() ? kept : [...new Set([...kept, ...this.classes().map(item => item.id)])]);
  }

  protected setOwnRules(own: boolean): void {
    if (this.isSaving()) return;
    this.keepsRules.set(false);
    this.ownRules.set(own);
    // Seule la date limite reste utile lorsque le modèle fixe les tranches.
    if (!own) this.useModelRules();
  }

  protected keepRules(): void {
    if (this.isSaving()) return;
    this.keepsRules.set(true);
    this.useModelRules();
  }

  protected setDueDate(dueDate: string): void { this.paymentDraft.update(draft => ({ ...draft, dueDate })); }

  private useModelRules(): void { this.paymentDraft.update(draft => ({ ...newFeePayment(), dueDate: draft.dueDate })); }

  protected selectType(id: string): void {
    this.feeTypeId.set(id);
    if (this.usesModel()) this.useModelRules();
    // Choisir un type existant abandonne la création en cours : sans cela le
    // formulaire de nouveau type reste ouvert sous le sélecteur.
    this.cancelTypeForm();
  }

  protected openTypeForm(): void {
    if (!this.canCreateType()) return;
    this.newTypeCode.set('');
    this.newTypeName.set('');
    this.typeError.set(null);
    this.creatingType.set(true);
  }

  protected cancelTypeForm(): void {
    if (this.isSavingType()) return;
    this.creatingType.set(false);
    this.typeError.set(null);
  }

  protected saveType(): void {
    if (!this.canCreateType() || this.isSavingType()) return;
    const code = this.newTypeCode().trim().toUpperCase();
    const name = this.newTypeName().trim();
    if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(code) || !name || name.length > 100) {
      this.typeError.set('Saisissez un code valide et un libellé de 100 caractères maximum.');
      return;
    }
    if (this.feeTypes().some(type => type.code === code)) {
      this.typeError.set('Ce code de type de frais existe déjà.');
      return;
    }
    this.typeError.set(null);
    this.isSavingType.set(true);
    this.tuition.createTuitionFeeType(this.establishmentId(), { code, name }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: type => {
        this.feeTypeCreated.emit(type);
        this.feeTypeId.set(type.id);
        this.isSavingType.set(false);
        this.creatingType.set(false);
      },
      error: (error: unknown) => {
        this.typeError.set(this.typeErrorFor(error));
        this.isSavingType.set(false);
      }
    });
  }

  protected submit(): void {
    if (this.isSaving() || ![1, 2, 3].every(step => this.isValid(step))) return;
    if (!this.canCreateFee() || (this.deferralAsked() && !this.deferralReason().trim())) return;
    const scope = this.scope();
    const fee = this.fee();
    if (fee) { this.update(fee); return; }
    const request: CreateTuitionFeeRequest = {
      name: this.name().trim(),
      feeTypeId: this.feeTypeId(),
      amount: Number(this.amount()),
      currency: this.currency(),
      dueDate: this.paymentPreview().dueDate,
      ...(this.description().trim() ? { description: this.description().trim() } : {}),
      ...(this.ownTerms() ? { paymentTerms: this.paymentPreview().terms! } : {}),
      ...(this.deferralAsked() ? { deferralApprovalReason: this.deferralReason().trim() } : {}),
      ...(scope === 'SCHOOL_CLASS' ? { schoolClassIds: [...this.selectedClassIds()] } : {}),
      ...(scope === 'STUDENT' ? { studentId: this.studentId() } : {})
    };
    this.isSaving.set(true);
    this.error.set(null);
    this.tuition.createTuitionFee(this.establishmentId(), this.academicYearId(), request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.isSaving.set(false);
        this.created.emit(result);
      },
      error: (error: unknown) => {
        if (deferralApprovalNeeded(error)) this.deferralAsked.set(true);
        this.error.set(this.feeErrorFor(error));
        if (error instanceof HttpErrorResponse && error.status === 409) this.step.set(1);
        this.isSaving.set(false);
      }
    });
  }

  private update(fee: TuitionFee): void {
    const rulesChanged = !this.locked() && (this.rule() !== this.initial.rule || JSON.stringify(this.paymentDraft()) !== this.initial.draft);
    const request: UpdateTuitionFeeRequest = {
      name: this.name().trim(),
      feeTypeId: this.feeTypeId(),
      description: this.description().trim() || null,
      amount: Number(this.amount()),
      currency: this.currency(),
      dueDate: rulesChanged ? this.paymentPreview().dueDate : fee.dueDate,
      schoolClassIds: this.scope() === 'SCHOOL_CLASS' ? [...this.selectedClassIds()] : [],
      studentId: this.scope() === 'STUDENT' ? this.studentId() : null,
      ...(rulesChanged && this.ownTerms() ? { paymentTerms: this.paymentPreview().terms! } : {}),
      ...(!this.locked() && this.usesModel() && this.feePlans().length ? { removePaymentTerms: true } : {}),
      ...(this.deferralAsked() ? { deferralApprovalReason: this.deferralReason().trim() } : {})
    };
    this.isSaving.set(true);
    this.error.set(null);
    this.tuition.updateTuitionFee(fee.establishmentId, fee.academicYearId, fee.id, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.isSaving.set(false); this.updated.emit(result); },
      error: (error: unknown) => {
        this.isSaving.set(false);
        if (deferralApprovalNeeded(error)) this.deferralAsked.set(true);
        this.error.set(this.feeErrorFor(error));
      }
    });
  }

  protected requestClose(): void {
    if (this.isSaving()) return;
    if (!this.hasInput()) { this.closed.emit(); return; }
    this.confirmation.confirm(this.fee() ? 'Abandonner la modification de ce frais ? La saisie sera perdue.' : 'Abandonner la création de ce frais ? La saisie sera perdue.', () => this.closed.emit(), 'Abandonner la saisie');
  }

  protected formatAmount(amount: number): string {
    return formatMoney(amount, this.currency());
  }

  protected scopeSummary(): string {
    const scope = this.scope();
    if (scope === 'STUDENT') {
      const student = this.selectedStudent();
      return student ? `${student.firstName} ${student.lastName} · ${student.studentNumber}` : '—';
    }
    if (scope === 'SCHOOL_CLASS') {
      const classes = this.selectedClasses();
      return `${classes.map(item => item.name).join(', ')} (${classes.length} classe${classes.length > 1 ? 's' : ''})`;
    }
    return 'Toute l’année scolaire';
  }

  private hasInput(): boolean {
    if (this.fee()) return this.inputState() !== this.initial.input;
    return this.step() > 1 || !!this.name().trim() || this.amount() !== null || !!this.description().trim()
      || this.feeTypeId() !== this.autoFeeTypeId() || this.currency() !== DEFAULT_CURRENCY
      || this.scope() !== 'ACADEMIC_YEAR' || this.selectedClassIds().length > 0 || !!this.studentId()
      || JSON.stringify(this.paymentDraft()) !== JSON.stringify(newFeePayment());
  }

  private typeErrorFor(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Le code ou le libellé du type de frais est invalide.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire pour gérer les types de frais.';
      if (error.status === 409) return 'Ce code de type de frais est déjà utilisé.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return 'Impossible de créer ce type de frais.';
  }

  private feeErrorFor(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.error?.code === 'FEE_DESCRIPTION_REQUIRED') return 'Décrivez l’objet de ce frais de type Autres (tenue, APE…).';
      if (deferralApprovalNeeded(error)) return DEFERRAL_APPROVAL_MESSAGE;
      if (error.error?.code === 'FEE_ALREADY_BILLED') return 'Un élève doit maintenant ce frais : seuls son nom, sa description et l’ajout de classes restent modifiables. Fermez cette fenêtre puis actualisez la liste.';
      if (error.status === 400 && this.fee()) return 'Modification refusée. Vérifiez l’échéance et que le montant correspond aux tranches du règlement conservé.';
      if (error.status === 400) return 'Certaines données sont invalides. Vérifiez les champs puis réessayez.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire.';
      if (error.status === 404) return 'L’établissement, l’année, la classe ou l’élève demandé est introuvable.';
      if (error.status === 409) return 'Un frais de même nom existe déjà pour cette année. Choisissez un autre nom.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return this.fee() ? 'Impossible de modifier ce frais.' : 'Impossible de créer ce frais.';
  }
}
