import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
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
  TuitionFeeScope,
  TuitionFeeType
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
import { newFeePayment, previewFeePayment } from '../../../shared/fee-payment';
import { subscriptionError } from '../../../shared/subscription-error';

const DEFAULT_CURRENCY = 'XOF';
const LAST_STEP = 3;

@Component({
  selector: 'app-tuition-fee-wizard',
  imports: [DeferralApprovalComponent, FeePaymentEditorComponent, FormsModule, DatePipe, DialogComponent, StepperComponent, OptionCardComponent, LucideSchool, LucideUsers, LucideUser, LucideTriangleAlert],
  templateUrl: './tuition-fee-wizard.component.html',
  styleUrl: './tuition-fee-wizard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TuitionFeeWizardComponent {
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
  readonly created = output<FeeCreationResponse>();
  readonly feeTypeCreated = output<TuitionFeeType>();
  readonly closed = output<void>();

  protected readonly currencyOptions = CURRENCY_OPTIONS;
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
  protected readonly usesModel = computed(() => this.typePlans().length > 0 && !this.ownRules());
  /** Le frais porte son propre règlement au lieu de suivre un modèle ou les règles existantes. */
  protected readonly ownTerms = computed(() => this.canConfigurePayments() && !this.usesModel());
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

  protected readonly selectedFeeType = computed(() => this.feeTypes().find(type => type.id === this.feeTypeId()) ?? null);
  protected readonly selectedStudent = computed(() => this.students().find(student => student.id === this.studentId()) ?? null);
  protected readonly selectedClasses = computed(() => this.classes().filter(item => this.selectedClassIds().includes(item.id)));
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

  protected isValid(step: number): boolean {
    if (step === 1) {
      if (!this.name().trim() || this.name().trim().length > 120 || !this.selectedFeeType()
        || !this.validAmount() || (this.descriptionRequired() && !this.description().trim()) || this.description().trim().length > 500 || !this.currencyOptions.some(option => option.code === this.currency())) return false;
      if (this.scope() === 'SCHOOL_CLASS') return this.selectedClassIds().length > 0
        && this.selectedClassIds().every(id => this.classes().some(item => item.id === id));
      if (this.scope() === 'STUDENT') return !!this.selectedStudent();
      return this.scope() === 'ACADEMIC_YEAR';
    }
    if (step === 2) return !this.paymentPreview().error && (this.ownTerms() || this.paymentDraft().mode === 'FULL');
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
    if (this.isSaving()) return;
    this.scope.set(scope);
  }

  protected toggleClass(id: string, checked: boolean): void {
    if (this.isSaving() || !this.classes().some(item => item.id === id)) return;
    this.selectedClassIds.update(ids => checked ? [...new Set([...ids, id])] : ids.filter(item => item !== id));
  }

  protected toggleAllClasses(): void {
    if (this.isSaving()) return;
    const all = this.classes().map(item => item.id);
    this.selectedClassIds.set(this.selectedClassIds().length === all.length ? [] : all);
  }

  protected setOwnRules(own: boolean): void {
    if (this.isSaving()) return;
    this.ownRules.set(own);
    // Seule la date limite reste utile lorsque le modèle fixe les tranches.
    if (!own) this.useModelRules();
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

  protected requestClose(): void {
    if (this.isSaving()) return;
    if (!this.hasInput()) { this.closed.emit(); return; }
    this.confirmation.confirm('Abandonner la création de ce frais ? La saisie sera perdue.', () => this.closed.emit(), 'Abandonner la saisie');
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
      if (error.status === 400) return 'Certaines données sont invalides. Vérifiez les champs puis réessayez.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire.';
      if (error.status === 404) return 'L’établissement, l’année, la classe ou l’élève demandé est introuvable.';
      if (error.status === 409) return 'Un frais de même nom existe déjà pour cette année. Choisissez un autre nom.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return 'Impossible de créer ce frais.';
  }
}
