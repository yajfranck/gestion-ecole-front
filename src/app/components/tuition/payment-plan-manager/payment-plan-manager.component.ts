import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { PaymentModelDraft, PaymentModelDue, PaymentModelRow } from '../../../models/payment-schedule/payment-model-draft.model';
import { PAYMENT_MODE_LABELS, type PaymentPlan } from '../../../models/payment-schedule/payment-schedule.model';
import { paymentChangeMessage } from '../../../models/payment-change/payment-change.model';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { TuitionFee, TuitionFeeType } from '../../../models/tuition/tuition.model';
import { PaymentChangeService } from '../../../service/payment-change-service/payment-change.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { duplicatePaymentModel, editPaymentModel, installmentRows, MAX_INSTALLMENTS, newPaymentModel, PARTIAL_PAYMENT_LABELS, paymentModelError, paymentModelRequest, paymentModelSummary } from '../../../shared/payment-model';
import { PaymentOperation } from '../../../shared/payment-operation';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { StudentAutocompleteComponent } from '../../../shared/student-autocomplete/student-autocomplete.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';

/** Paramétrage des modèles de paiement : tranches, versement partiel, remise et élèves concernés. */
@Component({
  selector: 'app-payment-plan-manager',
  imports: [PaginationComponent, FormsModule, FormModalComponent, PermissionDirective, StudentAutocompleteComponent, TableActionDirective, TableActionsComponent],
  templateUrl: './payment-plan-manager.component.html',
  styleUrl: './payment-plan-manager.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentPlanManagerComponent {
  private readonly api = inject(PaymentScheduleService);
  private readonly changeApi = inject(PaymentChangeService);
  private readonly changeOperation = new PaymentOperation();
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = inject(WorkspaceAccessService);

  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly classes = input<SchoolClass[]>([]);
  readonly students = input<Student[]>([]);
  readonly feeTypes = input<TuitionFeeType[]>([]);
  readonly fees = input<TuitionFee[]>([]);
  readonly changed = output<void>();

  protected readonly maxInstallments = MAX_INSTALLMENTS;
  protected readonly policyLabels = PARTIAL_PAYMENT_LABELS;
  protected readonly modeLabels = PAYMENT_MODE_LABELS;
  protected readonly summary = paymentModelSummary;
  protected readonly plans = signal<PaymentPlan[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly draft = signal<PaymentModelDraft | null>(null);
  protected readonly editedPlanId = signal<string | null>(null);
  /** Modèle repris par la copie en cours de saisie. */
  protected readonly sourcePlan = signal<PaymentPlan | null>(null);
  /** Sans droit direct, la modification est proposée puis validée par une autre personne. */
  protected readonly canPropose = computed(() => !this.access.hasPermission('can_payment_plan_create', this.establishmentId())
    && this.access.hasPermission('can_payment_change_create', this.establishmentId()));
  protected readonly changeReason = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly disablingId = signal<string | null>(null);
  /** Noms des élèves ajoutés par la recherche, absents de la liste reçue. */
  private readonly pickedStudents = signal<readonly Student[]>([]);
  protected readonly activePlans = computed(() => this.plans().filter(plan => plan.enabled)
    .sort((left, right) => this.typeName(left.feeTypeId).localeCompare(this.typeName(right.feeTypeId), 'fr') || left.name.localeCompare(right.name, 'fr')));
  protected readonly pages = paginate(this.activePlans);
  private revision = 0;

  constructor() {
    effect(() => { this.establishmentId(); untracked(() => { this.close(); this.load(); }); });
  }

  protected load(): void {
    const revision = ++this.revision;
    this.loading.set(true); this.loadError.set(null);
    this.api.plans(this.establishmentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: plans => { if (revision === this.revision) { this.plans.set(plans); this.loading.set(false); } },
      error: (error: unknown) => { if (revision === this.revision) { this.loadError.set(apiError(error)); this.loading.set(false); } }
    });
  }

  protected create(): void {
    if (!this.access.hasPermission('can_payment_plan_create', this.establishmentId())) return;
    this.editedPlanId.set(null); this.sourcePlan.set(null); this.error.set(null);
    this.draft.set({ ...newPaymentModel(), feeTypeId: this.feeTypes().length === 1 ? this.feeTypes()[0].id : '', academicYearId: this.academicYearId() });
  }

  protected edit(plan: PaymentPlan): void {
    if (!this.canPropose() && !this.access.hasPermission('can_payment_plan_create', this.establishmentId())) return;
    this.editedPlanId.set(plan.id); this.sourcePlan.set(null); this.error.set(null); this.changeReason.set('');
    this.draft.set(editPaymentModel(plan));
  }

  /** Ouvre un nouveau modèle prérempli ; rien n'est créé avant l'enregistrement. */
  protected duplicate(plan: PaymentPlan): void {
    if (!this.access.hasPermission('can_payment_plan_create', this.establishmentId())) return;
    const draft = duplicatePaymentModel(plan, this.academicYearId());
    this.editedPlanId.set(null); this.sourcePlan.set(plan); this.error.set(null);
    this.draft.set(this.feeTypes().some(type => type.id === draft.feeTypeId) ? draft : { ...draft, feeTypeId: '', feeId: null });
  }

  /** Un frais précis appartient à son type : changer de type lève cette restriction. */
  protected setFeeType(feeTypeId: string): void { this.patch({ feeTypeId, feeId: null }); }

  protected close(): void { this.draft.set(null); this.editedPlanId.set(null); this.sourcePlan.set(null); this.error.set(null); }

  protected patch(changes: Partial<PaymentModelDraft>): void { this.draft.update(draft => draft ? { ...draft, ...changes } : draft); }

  protected setInstallments(inInstallments: boolean): void {
    if (inInstallments) this.patch({ inInstallments, due: 'ENROLLMENT', unit: 'percentage', rows: installmentRows(3, 'percentage') });
    else this.patch({ inInstallments, due: 'FEE', rows: newPaymentModel().rows });
  }

  protected setCount(count: number | null): void {
    const draft = this.draft();
    if (!draft || count === null || !Number.isInteger(count) || count < 2 || count > MAX_INSTALLMENTS) return;
    this.patch({ rows: installmentRows(count, draft.unit, draft.rows) });
  }

  protected setUnit(unit: PaymentModelDraft['unit']): void {
    const rows = this.draft()?.rows ?? [];
    this.patch({ unit, rows: installmentRows(rows.length, unit, unit === 'amount' ? rows.map(row => ({ ...row, value: null })) : rows) });
  }

  protected setDue(due: PaymentModelDue): void {
    // Une date fixe n'a de sens que pour l'année affichée.
    this.patch({ due, ...(due === 'FIXED' && !this.editedPlanId() ? { academicYearId: this.academicYearId() } : {}) });
  }

  protected setRow(index: number, changes: Partial<PaymentModelRow>): void {
    this.draft.update(draft => draft ? { ...draft, rows: draft.rows.map((row, position) => position === index ? { ...row, ...changes } : row) } : draft);
  }

  protected toggleClass(id: string, checked: boolean): void {
    const draft = this.draft();
    if (!draft) return;
    this.patch({
      schoolClassIds: checked ? [...new Set([...draft.schoolClassIds, id])] : draft.schoolClassIds.filter(item => item !== id),
      ...(checked && !this.editedPlanId() ? { academicYearId: this.academicYearId() } : {})
    });
  }

  protected addStudent(student: Student): void {
    const draft = this.draft();
    if (!draft || draft.studentIds.includes(student.id)) return;
    this.pickedStudents.update(students => [...students, student]);
    this.patch({ studentIds: [...draft.studentIds, student.id] });
  }

  protected removeStudent(id: string): void { this.patch({ studentIds: (this.draft()?.studentIds ?? []).filter(item => item !== id) }); }

  /** Le frais précis, les classes et les dates fixes appartiennent à une année : le modèle ne peut alors pas être repris l'année suivante. */
  protected yearRequired(draft: PaymentModelDraft): boolean { return !!draft.feeId || draft.due === 'FIXED' || draft.schoolClassIds.length > 0; }

  protected save(): void {
    const draft = this.draft();
    const edited = this.editedPlanId();
    if (!draft || this.saving() || !(edited && this.canPropose()) && !this.access.hasPermission('can_payment_plan_create', this.establishmentId())) return;
    const problem = paymentModelError(draft);
    if (problem) { this.error.set(problem); return; }
    if (this.canPropose()) { this.propose(draft, edited); return; }
    this.saving.set(true); this.error.set(null);
    this.api.createPlan(this.establishmentId(), paymentModelRequest(draft, edited)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: plan => {
        this.saving.set(false);
        this.close();
        this.toast.success(edited ? `Modèle « ${plan.name} » modifié (version ${plan.version}).` : `Modèle « ${plan.name} » créé.`);
        this.changed.emit();
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set((error as { status?: number }).status === 409
          ? 'Un modèle par défaut existe déjà pour cette portée, ou ce modèle vient d’être modifié. Actualisez la liste, ou décochez « Modèle par défaut ».'
          : apiError(error));
      }
    });
  }

  private propose(draft: PaymentModelDraft, edited: string | null): void {
    const request = { plan: paymentModelRequest(draft, edited), reason: this.changeReason().trim() };
    if (!request.reason) { this.error.set('Renseignez le motif de la modification.'); return; }
    this.saving.set(true); this.error.set(null);
    this.changeApi.requestPlan(this.establishmentId(), request, this.changeOperation.forRequest(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: change => {
        this.changeOperation.complete();
        this.saving.set(false);
        this.close();
        this.toast.success(paymentChangeMessage(change));
        if (change.status === 'APPLIED') { this.changed.emit(); this.load(); }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set((error as { status?: number }).status === 400 ? 'Demande refusée : vérifiez que le modèle change réellement et que ses règles sont valides.' : apiError(error));
      }
    });
  }

  protected disable(plan: PaymentPlan): void {
    if (this.disablingId() || !this.access.hasPermission('can_payment_plan_delete', this.establishmentId())) return;
    this.confirmation.confirm(`Désactiver le modèle « ${plan.name} » ? Les échéanciers déjà créés gardent leurs règles.`, () => {
      this.disablingId.set(plan.id);
      this.api.disablePlan(this.establishmentId(), plan.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.disablingId.set(null); this.toast.success(`Modèle « ${plan.name} » désactivé.`); this.changed.emit(); this.load(); },
        error: (error: unknown) => { this.disablingId.set(null); this.toast.error(apiError(error)); }
      });
    }, 'Désactiver le modèle');
  }

  /** Classes cochées que le frais lié ne couvre pas encore : l'enregistrement les lui ajoute et facture leurs élèves. */
  protected addedToFee(draft: PaymentModelDraft): string[] {
    const fee = draft.feeId ? this.fees().find(item => item.id === draft.feeId) : undefined;
    if (fee?.scope !== 'SCHOOL_CLASS') return [];
    const current = fee.schoolClassIds ?? (fee.schoolClassId ? [fee.schoolClassId] : []);
    return draft.schoolClassIds.filter(id => !current.includes(id)).map(id => this.className(id));
  }

  protected typeName(id: string): string { return this.feeTypes().find(type => type.id === id)?.name ?? 'Type désactivé'; }
  protected feeName(id: string): string { return this.fees().find(fee => fee.id === id)?.name ?? 'd’une autre année'; }
  protected className(id: string): string { return this.classes().find(item => item.id === id)?.name ?? 'Classe d’une autre année'; }
  protected studentName(id: string): string {
    const student = [...this.pickedStudents(), ...this.students()].find(item => item.id === id);
    return student ? `${student.firstName} ${student.lastName}` : 'Élève indisponible';
  }

  protected scope(plan: PaymentPlan): string {
    const parts: string[] = [];
    if (plan.feeId) parts.push(`Frais « ${this.feeName(plan.feeId)} »`);
    const classes = plan.schoolClassIds ?? (plan.schoolClassId ? [plan.schoolClassId] : []);
    if (classes.length) parts.push(classes.map(id => this.className(id)).join(', '));
    const students = plan.studentIds ?? [];
    if (students.length) parts.push(students.length > 3 ? `${students.length} élèves` : students.map(id => this.studentName(id)).join(', '));
    if (!classes.length && !students.length) parts.push('Tous les élèves');
    if (plan.enrollmentType) parts.push(plan.enrollmentType === 'NEW' ? 'nouvelles inscriptions' : 'réinscriptions');
    parts.push(!plan.academicYearId ? 'toutes les années' : plan.academicYearId === this.academicYearId() ? 'cette année' : 'une autre année');
    return parts.join(' · ');
  }
}
