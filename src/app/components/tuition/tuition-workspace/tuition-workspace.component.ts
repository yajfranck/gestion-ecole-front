import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { PaymentOrderSettingsComponent } from '../payment-order-settings/payment-order-settings.component';
import { paymentOrderError } from '../../../shared/payment-order-error';
import { EnrollmentDialogComponent } from '../../enrollment/enrollment-dialog/enrollment-dialog.component';
import { FeeCollectionComponent } from '../fee-collection/fee-collection.component';
import { PaymentHistoryComponent } from '../payment-history/payment-history.component';
import { StudentPaymentHistoryComponent } from '../student-payment-history/student-payment-history.component';
import { PaymentScheduleWorkspaceComponent } from '../payment-schedule-workspace/payment-schedule-workspace.component';
import { TableActionDirective, TableActionIcon } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { ToastService } from '../../../service/toast-service/toast.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { DeferralApprovalComponent } from '../../../shared/deferral-approval/deferral-approval.component';
import { deferralApprovalNeeded } from '../../../shared/payment-rule-error';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { COLLECT_FEE_PERMISSION, FEATURE_PERMISSIONS, FINANCE_VIEW_PERMISSIONS } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, input, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideArrowLeft, LucidePlus } from '@lucide/angular';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student } from '../../../models/student/student.model';
import {
  CreateTuitionFeeTypeRequest,
  FeeCreationResponse,
  RenamePaymentMethodRequest,
  RenameTuitionFeeTypeRequest,
  TuitionFee,
  TuitionFeeType,
  TuitionPaymentMethod
} from '../../../models/tuition/tuition.model';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { formatMoney } from '../../../shared/tuition';
import { OutstandingChargesComponent } from '../outstanding-charges/outstanding-charges.component';
import { PaymentPlanManagerComponent } from '../payment-plan-manager/payment-plan-manager.component';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import type { PaymentPlan } from '../../../models/payment-schedule/payment-schedule.model';
import { OnlinePaymentsComponent } from '../online-payments/online-payments.component';
import { CashClosingComponent } from '../cash-closing/cash-closing.component';
import { PaymentChangeReviewComponent } from '../payment-change-review/payment-change-review.component';
import { PaymentChangeAlertService } from '../../../service/payment-change-alert-service/payment-change-alert.service';
import { TuitionFeeWizardComponent } from '../tuition-fee-wizard/tuition-fee-wizard.component';
import { subscriptionError } from '../../../shared/subscription-error';

type FinanceView = 'collections' | 'models' | 'fees' | 'history' | 'settings' | 'installments' | 'changes' | 'closings' | 'online';

/** Onglets de la page : seulement le travail quotidien. */
const DAILY_TABS: readonly { view: FinanceView; label: string }[] = [
  { view: 'collections', label: 'Encaissement' },
  { view: 'installments', label: 'Échéances' },
  { view: 'history', label: 'Historique' }
];

/** Rubriques moins fréquentes, ouvertes depuis le menu « Gérer ». */
const MANAGED_VIEWS: readonly { view: FinanceView; label: string; hint: string; group: string; icon: TableActionIcon }[] = [
  { view: 'changes', label: 'Validations', hint: 'Demandes de la caisse à approuver ou à suivre.', group: 'Caisse', icon: 'check' },
  { view: 'closings', label: 'Clôture de caisse', hint: 'Comptage et signature de la caisse.', group: 'Caisse', icon: 'receipt' },
  { view: 'online', label: 'Paiement en ligne', hint: 'Compte de l’école et versements des parents.', group: 'Caisse', icon: 'pay' },
  { view: 'fees', label: 'Frais', hint: 'Tarifs de l’année et élèves concernés.', group: 'Tarifs et réglages', icon: 'book' },
  { view: 'models', label: 'Modèles de paiement', hint: 'Tranches, versements partiels et remises.', group: 'Tarifs et réglages', icon: 'copy' },
  { view: 'settings', label: 'Configuration', hint: 'Types de frais, ordre et moyens de paiement.', group: 'Tarifs et réglages', icon: 'edit' }
];

@Component({
  selector: 'app-tuition-workspace',
  standalone: true,
  imports: [EnrollmentDialogComponent, CashClosingComponent, OnlinePaymentsComponent, PaginationComponent, DialogComponent, DeferralApprovalComponent, OutstandingChargesComponent, PaymentPlanManagerComponent, PaymentChangeReviewComponent, PaymentOrderSettingsComponent, FeeCollectionComponent, PaymentHistoryComponent, StudentPaymentHistoryComponent, TableActionDirective, TableActionsComponent, FormModalComponent, PermissionDirective, FormsModule, DatePipe, LucideArrowLeft, LucidePlus, TuitionFeeWizardComponent, PaymentScheduleWorkspaceComponent],
  templateUrl: './tuition-workspace.component.html',
  styleUrl: './tuition-workspace.component.css'
})
export class TuitionWorkspaceComponent implements OnInit {
  private readonly toast = inject(ToastService);

  constructor() {
    this.toast.connect(this.successMessage, 'success');
  }

  private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly tuitionService = inject(TuitionService);
  protected readonly alerts = inject(PaymentChangeAlertService);
  private readonly paymentSchedules = inject(PaymentScheduleService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly academicYearStartsOn = input('');
  readonly academicYearEndsOn = input('');
  readonly classes = input<SchoolClass[]>([]);
  readonly students = input<Student[]>([]);
  readonly initialStudentId = input<string | null>(null);
  /** Ouvre directement l'encaissement de l'élève initial, pour ce type de frais et cette classe envisagée. */
  readonly initialCollection = input<{ feeTypeId: string; classId: string } | null>(null);
  protected readonly availableClasses = computed(() => this.classes().filter((schoolClass) => schoolClass.enabled &&
    schoolClass.establishmentId === this.establishmentId()));

  protected readonly activeView = signal<FinanceView>('fees');
  protected readonly paymentMethods = signal<TuitionPaymentMethod[]>([]);
  protected readonly isLoadingMethods = signal(true);
  protected readonly isAddingPaymentMethod = signal(false);
  protected readonly isSavingPaymentMethod = signal(false);
  protected readonly editingPaymentMethodCode = signal<string | null>(null);
  protected readonly isRenamingPaymentMethod = signal(false);
  protected readonly deactivatingPaymentMethodCode = signal<string | null>(null);
  protected readonly methodFormError = signal<string | null>(null);
  protected readonly methodsError = signal<string | null>(null);
  protected readonly feeTypes = signal<TuitionFeeType[]>([]);
  protected readonly feeTypeRevision = computed(() => this.feeTypes().map(type => type.id).sort().join(','));
  protected readonly isLoadingFeeTypes = signal(true);
  protected readonly isSavingFeeType = signal(false);
  protected readonly feeTypeFormError = signal<string | null>(null);
  protected readonly feeTypesError = signal<string | null>(null);
  protected readonly editingFeeTypeId = signal<string | null>(null);
  protected readonly isRenamingFeeType = signal(false);
  protected readonly deactivatingFeeTypeId = signal<string | null>(null);
  protected readonly canUpdateFeeTypes = computed(() => this.access.hasPermission('can_tuition_fee_type_update', this.establishmentId()));
  protected readonly certificateFeeTypeId = signal<string | null>(null);

  protected readonly fees = signal<TuitionFee[]>([]);
  protected readonly feeTypePages = paginate(this.feeTypes);
  protected readonly methodPages = paginate(this.paymentMethods);
  protected readonly feePages = paginate(this.fees);
  protected readonly isLoadingFees = signal(true);
  protected readonly feeWizardOpen = signal(false);
  protected readonly paymentPlans = signal<PaymentPlan[]>([]);
  protected readonly applyingFeeId = signal<string | null>(null);
  /** Frais dont l'application attend l'approbation d'un report. */
  protected readonly deferralFee = signal<TuitionFee | null>(null);
  protected readonly deferralReason = signal('');
  /** Frais auquel des classes sont en cours d'ajout. */
  protected readonly extensionFee = signal<TuitionFee | null>(null);
  protected readonly addedClassIds = signal<readonly string[]>([]);
  protected readonly extending = signal(false);
  /** Élèves déjà inscrits dans les classes cochées, facturés dès l'ajout. */
  protected readonly addedStudentCount = computed(() => this.availableClasses()
    .filter(item => this.addedClassIds().includes(item.id)).reduce((total, item) => total + (item.enrolledStudentCount ?? 0), 0));
  protected readonly extensionError = signal<string | null>(null);
  protected readonly extensionDeferral = signal(false);
  protected readonly extensionReason = signal('');
  protected readonly feesError = signal<string | null>(null);

  /** Frais lus avec succès ; null sans droit de lecture, pendant le chargement ou après une erreur. */
  protected readonly knownFees = computed(() => this.isLoadingFees() || this.feesError() || !this.access.hasPermission('can_tuition_read', this.establishmentId()) ? null : this.fees());

  protected readonly successMessage = signal<string | null>(null);

  /** Élève consulté dans l'historique, gardé en changeant d'onglet. */
  protected readonly historyStudent = signal<Student | null>(null);
  protected readonly historyMode = signal<'payments' | 'student'>('payments');
  /** La liste n'est chargée qu'une fois demandée : un lien vers le dossier d'un élève n'en a pas besoin. */
  protected readonly paymentsOpened = signal(true);

  /** Encaissement sans passer par une créance : l'élève se choisit dans la fenêtre. */
  protected readonly collectPermission = COLLECT_FEE_PERMISSION;
  protected readonly collectionOpen = signal(false);
  protected readonly collectionStudent = signal<Student | null>(null);
  protected readonly collectionPrefill = computed(() => this.collectionStudent() ? this.initialCollection() : null);
  protected collectionTrigger: HTMLElement | null = null;
  protected collectedInDialog = false;
  /** Création d'un élève depuis l'encaissement : le parcours d'inscription s'ouvre dans une fenêtre. */
  protected readonly canCreateStudent = computed(() => this.access.allows(FEATURE_PERMISSIONS.newStudent, this.establishmentId()));
  protected readonly journeyOpen = signal(false);
  protected journeyTrigger: HTMLElement | null = null;
  private readonly savedStudents = signal<Student[]>([]);
  /** Élèves reçus de la page, complétés par ceux créés ici depuis son chargement. */
  protected readonly knownStudents = computed(() => {
    const saved = this.savedStudents().filter(student => student.establishmentId === this.establishmentId());
    return saved.length ? [...this.students().filter(student => !saved.some(item => item.id === student.id)), ...saved] : this.students();
  });
  private readonly outstanding = viewChild(OutstandingChargesComponent);
  protected readonly collection = viewChild(FeeCollectionComponent);

  protected feeTypeCode = '';
  protected feeTypeName = '';
  protected feeTypeEditName = '';
  protected newPaymentMethodCode = '';
  protected newPaymentMethodName = '';
  protected paymentMethodEditName = '';

  protected readonly tabs = computed(() => DAILY_TABS.filter(tab => this.canView(tab.view)));
  protected readonly managed = computed(() => MANAGED_VIEWS.filter(item => this.canView(item.view))
    .map((item, index, items) => ({ ...item, startsGroup: item.group !== items[index - 1]?.group })));
  /** Rubrique de « Gérer » affichée à la place des onglets ; `null` sur un onglet. */
  protected readonly managedView = computed(() => this.managed().find(item => item.view === this.activeView()) ?? null);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly injector = inject(Injector);

  protected canView(view: FinanceView): boolean {
    return this.access.allows(FINANCE_VIEW_PERMISSIONS[view], this.establishmentId());
  }

  ngOnInit(): void {
    const views: FinanceView[] = ['collections', 'installments', 'fees', 'models', 'history', 'changes', 'closings', 'online', 'settings'];
    this.activeView.set(views.find((view) => this.canView(view)) ?? 'settings');
    const student = this.students().find((item) => item.id === this.initialStudentId());
    if (student && this.initialCollection() && this.access.allows(COLLECT_FEE_PERMISSION, this.establishmentId())) {
      this.collectionStudent.set(student);
      this.collectionOpen.set(true);
    } else if (student && this.canView('history')) {
      this.activeView.set('history');
      this.paymentsOpened.set(false);
      this.openStudentHistory(student);
    }
    this.loadPaymentMethods();
    this.loadFeeTypes();
    this.loadFees();
  }

  protected selectView(view: FinanceView): void {
    if (!this.canView(view)) return;
    this.activeView.set(view);
  }

  /** Le bouton de retour disparaît avec sa rubrique : le focus passe au titre affiché. */
  protected backTo(view: FinanceView): void {
    this.selectView(view);
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }

  protected openPaymentHistory(): void {
    this.paymentsOpened.set(true);
    this.historyMode.set('payments');
  }

  protected openStudentHistory(student: Student): void {
    this.historyStudent.set(student);
    this.historyMode.set('student');
  }

  protected openCollection(event: Event): void {
    if (!this.access.allows(COLLECT_FEE_PERMISSION, this.establishmentId())) return;
    this.collectionTrigger = event.currentTarget as HTMLElement;
    this.collectedInDialog = false;
    this.collectionOpen.set(true);
  }

  protected startNewStudent(event: Event): void {
    if (!this.canCreateStudent()) return;
    this.journeyTrigger = event.currentTarget as HTMLElement;
    this.journeyOpen.set(true);
  }

  /** « Encaisser un frais » pour un élève sans dossier : le parcours d'inscription prend le relais. */
  protected onNewStudentRequested(): void {
    this.journeyTrigger = this.collectionTrigger;
    this.closeCollection();
    this.journeyOpen.set(true);
  }

  protected closeJourney(): void {
    this.journeyOpen.set(false);
    this.reloadCharges();
  }

  protected onStudentSaved(student: Student): void {
    this.savedStudents.update(students => [...students.filter(item => item.id !== student.id), student]);
  }

  protected reloadCharges(): void { this.outstanding()?.reload(); }

  /** Le reçu reste affiché dans la fenêtre : les listes sont relues à sa fermeture. */
  protected closeCollection(): void {
    if (this.collection()?.saving()) return;
    this.collectionOpen.set(false);
    this.collectionStudent.set(null);
    if (!this.collectedInDialog) return;
    this.outstanding()?.reload();
    this.loadFees();
  }

  protected loadPaymentMethods(): void {
    if (!this.access.hasPermission('can_tuition_read', this.establishmentId())) { this.isLoadingMethods.set(false); return; }
    this.isLoadingMethods.set(true);
    this.methodsError.set(null);
    this.tuitionService.getPaymentMethods(this.establishmentId()).subscribe({
      next: (methods) => {
        this.paymentMethods.set(methods);
        this.isLoadingMethods.set(false);
      },
      error: (error: unknown) => {
        this.methodsError.set(this.errorFor(error, 'Impossible de charger les moyens de paiement.'));
        this.isLoadingMethods.set(false);
      }
    });
  }

  protected beginAddingPaymentMethod(): void {
    if (!this.access.hasPermission('can_payment_method_update', this.establishmentId())) return;
    this.isAddingPaymentMethod.set(true);
    this.newPaymentMethodCode = '';
    this.newPaymentMethodName = '';
    this.methodFormError.set(null);
  }

  protected cancelAddingPaymentMethod(): void {
    this.isAddingPaymentMethod.set(false);
    this.methodFormError.set(null);
  }

  protected saveNewPaymentMethod(): void {
    if (!this.access.hasPermission('can_payment_method_update', this.establishmentId())) return;
    const code = this.newPaymentMethodCode.trim().toUpperCase();
    const name = this.newPaymentMethodName.trim();
    if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(code) || !name || name.length > 100 || this.isSavingPaymentMethod()) {
      this.methodFormError.set('Saisissez un code valide et un libellé de 100 caractères maximum.');
      return;
    }
    if (this.paymentMethods().some((method) => method.code === code)) {
      this.methodFormError.set('Ce code de moyen de paiement existe déjà.');
      return;
    }

    const methods = [...this.paymentMethods().map(({ code: methodCode, name: methodName }) => ({ code: methodCode, name: methodName })), { code, name }];
    this.methodFormError.set(null);
    this.isSavingPaymentMethod.set(true);
    this.tuitionService.replacePaymentMethods(this.establishmentId(), methods).subscribe({
      next: (savedMethods) => {
        this.paymentMethods.set(savedMethods);
        this.isAddingPaymentMethod.set(false);
        this.isSavingPaymentMethod.set(false);
        this.successMessage.set(`Moyen de paiement « ${name} » ajouté.`);
      },
      error: (error: unknown) => {
        this.methodFormError.set(this.errorFor(error, 'Impossible d’ajouter ce moyen de paiement.'));
        this.isSavingPaymentMethod.set(false);
      }
    });
  }

  protected startRenamingPaymentMethod(method: TuitionPaymentMethod): void {
    if (!this.access.hasPermission('can_payment_method_update', this.establishmentId())) return;
    this.editingPaymentMethodCode.set(method.code);
    this.paymentMethodEditName = method.name;
    this.methodFormError.set(null);
  }

  protected cancelRenamingPaymentMethod(): void {
    this.editingPaymentMethodCode.set(null);
    this.methodFormError.set(null);
  }

  protected renamePaymentMethod(method: TuitionPaymentMethod): void {
    if (!this.access.hasPermission('can_payment_method_update', this.establishmentId())) return;
    const name = this.paymentMethodEditName.trim();
    if (!name || name.length > 100 || this.isRenamingPaymentMethod()) {
      this.methodFormError.set('Le libellé doit contenir de 1 à 100 caractères.');
      return;
    }
    if (name === method.name) {
      this.cancelRenamingPaymentMethod();
      return;
    }

    this.methodFormError.set(null);
    this.isRenamingPaymentMethod.set(true);
    const request: RenamePaymentMethodRequest = { name };
    this.tuitionService.renamePaymentMethod(this.establishmentId(), method.code, request).subscribe({
      next: (renamed) => {
        this.paymentMethods.update((methods) => methods.map((item) => item.code === renamed.code ? renamed : item));
        this.editingPaymentMethodCode.set(null);
        this.isRenamingPaymentMethod.set(false);
        this.successMessage.set(`Moyen de paiement renommé en « ${renamed.name} ».`);
      },
      error: (error: unknown) => {
        this.methodFormError.set(this.errorFor(error, 'Impossible de renommer ce moyen de paiement.'));
        this.isRenamingPaymentMethod.set(false);
      }
    });
  }

  protected deactivatePaymentMethod(method: TuitionPaymentMethod): void {
    if (!this.access.hasPermission('can_payment_method_delete', this.establishmentId())) return;

    if (this.deactivatingPaymentMethodCode()) return;
    this.confirmation.confirm(`Désactiver « ${method.name} » ? Les reçus existants seront conservés.`, () => {

    this.deactivatingPaymentMethodCode.set(method.code);
    this.tuitionService.deactivatePaymentMethod(this.establishmentId(), method.code).subscribe({
      next: () => {
        const remainingMethods = this.paymentMethods().filter((item) => item.code !== method.code);
        this.paymentMethods.set(remainingMethods);
        this.deactivatingPaymentMethodCode.set(null);
        this.successMessage.set(`Moyen de paiement « ${method.name} » désactivé.`);
      },
      error: (error: unknown) => {
        this.toast.error(this.errorFor(error, 'Impossible de désactiver ce moyen de paiement.'));
        this.deactivatingPaymentMethodCode.set(null);
      }
    });

    });
  }

  protected loadFees(): void {
    if (!this.access.hasPermission('can_tuition_read', this.establishmentId())) { this.isLoadingFees.set(false); return; }
    this.isLoadingFees.set(true);
    this.feesError.set(null);
    this.tuitionService.getTuitionFees(this.establishmentId(), this.academicYearId()).subscribe({
      next: (fees) => {
        this.fees.set(fees);
        this.isLoadingFees.set(false);
      },
      error: (error: unknown) => {
        this.feesError.set(this.errorFor(error, 'Impossible de charger les frais de cette année.'));
        this.isLoadingFees.set(false);
      }
    });
  }

  protected loadFeeTypes(): void {
    if (!this.access.hasPermission('can_tuition_fee_type_read', this.establishmentId())) { this.isLoadingFeeTypes.set(false); return; }
    this.isLoadingFeeTypes.set(true);
    this.feeTypesError.set(null);
    this.tuitionService.getTuitionFeeTypes(this.establishmentId()).subscribe({
      next: (feeTypes) => {
        this.feeTypes.set(feeTypes);
        this.isLoadingFeeTypes.set(false);
      },
      error: (error: unknown) => {
        this.feeTypesError.set(this.errorFor(error, 'Impossible de charger les types de frais.'));
        this.isLoadingFeeTypes.set(false);
      }
    });
  }

  protected createFeeType(): void {
    if (!this.access.hasPermission('can_tuition_fee_type_create', this.establishmentId())) return;
    const code = this.feeTypeCode.trim().toUpperCase();
    const name = this.feeTypeName.trim();
    if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(code) || !name || name.length > 100 || this.isSavingFeeType()) {
      this.feeTypeFormError.set('Saisissez un code valide et un libellé de 100 caractères maximum.');
      return;
    }
    if (this.feeTypes().some((feeType) => feeType.code === code)) {
      this.feeTypeFormError.set('Ce code de type de frais existe déjà.');
      return;
    }

    const request: CreateTuitionFeeTypeRequest = { code, name };
    this.feeTypeFormError.set(null);
    this.isSavingFeeType.set(true);
    this.tuitionService.createTuitionFeeType(this.establishmentId(), request).subscribe({
      next: (feeType) => {
        this.feeTypeCode = '';
        this.feeTypeName = '';
        this.isSavingFeeType.set(false);
        this.successMessage.set(`Type de frais « ${feeType.name} » créé.`);
        this.loadFeeTypes();
      },
      error: (error: unknown) => {
        this.feeTypeFormError.set(this.feeTypeErrorFor(error, 'Impossible de créer ce type de frais.'));
        this.isSavingFeeType.set(false);
      }
    });
  }

  protected startRenamingFeeType(feeType: TuitionFeeType): void {
    if (feeType.system) return;
    if (!this.access.hasPermission('can_tuition_fee_type_update', this.establishmentId())) return;
    this.editingFeeTypeId.set(feeType.id);
    this.feeTypeEditName = feeType.name;
    this.feeTypeFormError.set(null);
  }

  protected renameFeeType(feeType: TuitionFeeType): void {
    if (feeType.system) return;
    if (!this.access.hasPermission('can_tuition_fee_type_update', this.establishmentId())) return;
    const name = this.feeTypeEditName.trim();
    if (!name || name.length > 100 || this.isRenamingFeeType()) {
      this.feeTypeFormError.set('Le libellé doit contenir de 1 à 100 caractères.');
      return;
    }
    if (name === feeType.name) {
      this.editingFeeTypeId.set(null);
      return;
    }

    const request: RenameTuitionFeeTypeRequest = { name };
    this.feeTypeFormError.set(null);
    this.isRenamingFeeType.set(true);
    this.tuitionService.renameTuitionFeeType(this.establishmentId(), feeType.id, request).subscribe({
      next: (renamed) => {
        this.feeTypes.update((feeTypes) => feeTypes.map((item) => item.id === renamed.id ? renamed : item));
        this.editingFeeTypeId.set(null);
        this.isRenamingFeeType.set(false);
        this.successMessage.set(`Type de frais renommé en « ${renamed.name} ».`);
      },
      error: (error: unknown) => {
        this.feeTypeFormError.set(this.feeTypeErrorFor(error, 'Impossible de renommer ce type de frais.'));
        this.isRenamingFeeType.set(false);
      }
    });
  }

  protected requireForCertificate(feeType: TuitionFeeType, box: HTMLInputElement): void {
    const required = box.checked;
    if (this.certificateFeeTypeId() || !this.access.hasPermission('can_tuition_fee_type_update', this.establishmentId())) {
      box.checked = !!feeType.certificateRequired;
      return;
    }
    this.certificateFeeTypeId.set(feeType.id);
    this.tuitionService.requireFeeTypeForCertificate(this.establishmentId(), feeType.id, required).subscribe({
      next: (updated) => {
        this.feeTypes.update((feeTypes) => feeTypes.map((item) => item.id === updated.id ? updated : item));
        this.certificateFeeTypeId.set(null);
        this.toast.success(required
          ? `« ${updated.name} » doit être réglé pour obtenir le certificat de scolarité.`
          : `« ${updated.name} » n’est plus exigé pour le certificat de scolarité.`);
      },
      error: (error: unknown) => {
        box.checked = !required;
        this.toast.error(this.feeTypeErrorFor(error, 'Impossible de modifier ce réglage.'));
        this.certificateFeeTypeId.set(null);
      }
    });
  }

  protected deactivateFeeType(feeType: TuitionFeeType): void {
    if (feeType.system) return;
    if (!this.access.hasPermission('can_tuition_fee_type_delete', this.establishmentId())) return;

    if (this.deactivatingFeeTypeId()) return;
    this.confirmation.confirm(`Désactiver le type « ${feeType.name} » ? Les frais et créances historiques seront conservés.`, () => {

    this.deactivatingFeeTypeId.set(feeType.id);
    this.tuitionService.deactivateTuitionFeeType(this.establishmentId(), feeType.id).subscribe({
      next: () => {
        this.feeTypes.update((feeTypes) => feeTypes.filter((item) => item.id !== feeType.id));
        this.deactivatingFeeTypeId.set(null);
        this.successMessage.set(`Type de frais « ${feeType.name} » désactivé.`);
      },
      error: (error: unknown) => {
        this.toast.error(this.feeTypeErrorFor(error, 'Impossible de désactiver ce type de frais.'));
        this.deactivatingFeeTypeId.set(null);
      }
    });

    });
  }

  protected openFeeWizard(): void {
    if (!this.access.hasPermission('can_payment_plan_read', this.establishmentId())) { this.feeWizardOpen.set(true); return; }
    // Sans cette liste, l'assistant ignorerait le modèle du type et imposerait un règlement propre au frais.
    this.paymentSchedules.plans(this.establishmentId()).subscribe({
      next: plans => { this.paymentPlans.set(plans); this.feeWizardOpen.set(true); },
      error: (error: unknown) => this.toast.error(this.errorFor(error, 'Impossible de charger les modèles de paiement.'))
    });
  }

  protected onFeeCreated({ fee, chargesCreated }: FeeCreationResponse): void {
    this.feeWizardOpen.set(false);
    this.successMessage.set(`Frais « ${fee.name} » créé ; ${chargesCreated} créance(s) générée(s).`);
    this.loadFees();
  }

  protected onFeeTypeCreated(feeType: TuitionFeeType): void {
    this.feeTypes.update((feeTypes) => [...feeTypes, feeType]);
    this.successMessage.set(`Type de frais « ${feeType.name} » créé.`);
  }

  protected closeDeferral(): void { if (!this.applyingFeeId()) this.deferralFee.set(null); }

  protected applyFee(fee: TuitionFee, deferralReason = ''): void {
    if (!this.access.hasPermission('can_tuition_apply', this.establishmentId())) return;
    if (this.applyingFeeId()) return;
    this.applyingFeeId.set(fee.id);
    this.successMessage.set(null);
    this.tuitionService.applyTuitionFee(this.establishmentId(), this.academicYearId(), fee.id, deferralReason).subscribe({
      next: ({ chargesCreated }) => {
        this.deferralFee.set(null);
        this.applyingFeeId.set(null);
        this.successMessage.set(`${chargesCreated} nouvelle(s) créance(s) créée(s) pour « ${fee.name} ».`);
      },
      error: (error: unknown) => {
        this.applyingFeeId.set(null);
        if (deferralApprovalNeeded(error)) { this.deferralReason.set(deferralReason); this.deferralFee.set(fee); return; }
        this.deferralFee.set(null);
        this.toast.error(this.errorFor(error, 'Impossible d’appliquer ce frais.'));
      }
    });
  }

  /** Seul un frais de classes s'étend : un frais annuel vaut déjà pour toutes, un frais individuel pour un élève. */
  protected missingClasses(fee: TuitionFee): SchoolClass[] {
    if (fee.scope !== 'SCHOOL_CLASS') return [];
    const current = fee.schoolClassIds ?? (fee.schoolClassId ? [fee.schoolClassId] : []);
    return this.availableClasses().filter(item => !current.includes(item.id));
  }

  protected openClassExtension(fee: TuitionFee): void {
    this.addedClassIds.set([]); this.extensionError.set(null); this.extensionDeferral.set(false); this.extensionReason.set('');
    this.extensionFee.set(fee);
  }

  protected closeClassExtension(): void { if (!this.extending()) this.extensionFee.set(null); }

  protected toggleAddedClass(id: string): void {
    this.addedClassIds.update(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
  }

  protected allClassesAdded(fee: TuitionFee): boolean { return this.missingClasses(fee).every(item => this.addedClassIds().includes(item.id)); }

  protected toggleAllAddedClasses(fee: TuitionFee): void {
    this.addedClassIds.set(this.allClassesAdded(fee) ? [] : this.missingClasses(fee).map(item => item.id));
  }

  protected addClasses(fee: TuitionFee): void {
    if (this.extending() || !this.addedClassIds().length || !this.access.hasPermission('can_tuition_create', this.establishmentId())) return;
    this.extending.set(true); this.extensionError.set(null); this.successMessage.set(null);
    this.tuitionService.addTuitionFeeClasses(this.establishmentId(), this.academicYearId(), fee.id, [...this.addedClassIds()], this.extensionReason().trim()).subscribe({
      next: ({ chargesCreated }) => {
        this.extending.set(false);
        this.extensionFee.set(null);
        this.successMessage.set(`Classes ajoutées au frais « ${fee.name} » ; ${chargesCreated} créance(s) générée(s).`);
        this.loadFees();
      },
      error: (error: unknown) => {
        this.extending.set(false);
        if (deferralApprovalNeeded(error)) { this.extensionDeferral.set(true); return; }
        this.extensionError.set(this.errorFor(error, 'Impossible d’ajouter ces classes au frais.'));
      }
    });
  }

  protected onPaymentOrderSaved(): void { this.loadFees(); }

  protected feeClassNames(fee: TuitionFee): string {
    const ids = fee.schoolClassIds ?? (fee.schoolClassId ? [fee.schoolClassId] : []);
    return ids.map((id) => this.classes().find((item) => item.id === id)?.name ?? 'Classe indisponible').join(', ') || 'indisponible';
  }

  protected scopeLabel(fee: TuitionFee): string {
    if (fee.scope === 'SCHOOL_CLASS') {
      const ids = fee.schoolClassIds ?? (fee.schoolClassId ? [fee.schoolClassId] : []);
      return `${ids.length > 1 ? 'Classes' : 'Classe'} : ${this.feeClassNames(fee)}`;
    }
    if (fee.scope === 'STUDENT') {
      const student = this.knownStudents().find((item) => item.id === fee.studentId);
      return student ? `Élève : ${student.firstName} ${student.lastName}` : 'Élève spécifique';
    }
    return 'Toute l’année';
  }

  protected formatAmount(amount: number, currency: string): string {
    return formatMoney(amount, currency);
  }

  private feeTypeErrorFor(error: unknown, fallback: string): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Le code ou le libellé du type de frais est invalide.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire pour gérer les types de frais.';
      if (error.status === 404) return 'Ce type de frais est introuvable ou déjà désactivé.';
      if (error.status === 409) return 'Ce code de type de frais est déjà utilisé.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return fallback;
  }

  private errorFor(error: unknown, fallback: string, payment = false): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    const blocked = paymentOrderError(error); if (blocked) return blocked;
    if (error instanceof HttpErrorResponse) {
      if (error.error?.code === 'PAYMENT_DESCRIPTION_REQUIRED') return 'Une description est obligatoire pour le moyen de paiement Autre.';
      if (error.status === 400) return payment
        ? 'Montant ou moyen de paiement invalide. Vérifiez le solde et le mode choisi.'
        : 'Certaines données sont invalides. Vérifiez les champs puis réessayez.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire.';
      if (error.status === 404) return 'L’établissement, l’année ou l’élément demandé est introuvable.';
      if (error.status === 409) return payment
        ? 'Le paiement dépasse le solde restant. Actualisez les créances.'
        : 'Un frais de même nom existe déjà pour cette année.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return fallback;
  }
}
