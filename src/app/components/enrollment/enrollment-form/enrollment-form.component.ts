import { OtherPaymentDescriptionComponent } from '../../tuition/other-payment-description/other-payment-description.component';
import { defaultPaymentMethod, paymentDescriptionError } from '../../../shared/payment-description';
import { EnrollmentPaymentOptionsComponent, type EnrollmentFinanceState } from '../enrollment-payment-options/enrollment-payment-options.component';
import type { EnrollmentFinancialSelection } from '../../../models/payment-schedule/payment-schedule.model';
import { EnrollmentSelectionDraft } from '../../../models/enrollment/enrollment-draft.model';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { CurrencyLabelPipe, MoneyPipe } from '../../../shared/money/money.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, HostListener, input, OnDestroy, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin, of, switchMap } from 'rxjs';
import { Classroom } from '../../../models/classroom/classroom.model';
import { Enrollment, EnrollmentCreation, EnrollmentPaymentRequest, isActiveEnrollment } from '../../../models/enrollment/enrollment.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student } from '../../../models/student/student.model';
import { TuitionFee, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { CampusAccessService } from '../../../core/campus-access.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PendingChangesService } from '../../../shared/pending-changes.service';
import { paymentOrderError } from '../../../shared/payment-order-error';
import { apiError } from '../../../shared/api-error';
import { classroomFull, classroomSeatsLabel } from '../../../shared/classroom-seats';
import { EnrollmentContextService } from '../../../service/enrollment-context-service/enrollment-context.service';

interface FeeLine { fee: TuitionFee; balance: number; previouslyPaid: number; amount: number | null; method: string; reference: string; description: string; minimum?: number; configured?: boolean }

@Component({ selector: 'app-enrollment-form', imports: [OtherPaymentDescriptionComponent, PermissionDirective, FormsModule, CurrencyLabelPipe, MoneyPipe, EnrollmentPaymentOptionsComponent], templateUrl: './enrollment-form.component.html', styleUrl: './enrollment-form.component.css' })
export class EnrollmentFormComponent implements OnDestroy {
  private readonly campusAccess = inject(CampusAccessService);
  readonly busyChange = output<boolean>();
  private readonly reportBusy = effect(() => this.busyChange.emit(this.saving()));
  private readonly pending = inject(PendingChangesService);
  private readonly roomsApi = inject(ClassroomService);
  private readonly tuition = inject(TuitionService);
  private readonly api = inject(EnrollmentService);
  private readonly context = inject(EnrollmentContextService, { optional: true });
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly students = input<Student[]>([]);
  readonly classes = input<SchoolClass[]>([]);
  readonly enrollments = input<Enrollment[]>([]);
  readonly initialStudentId = input('');
  readonly embedded = input(false);
  readonly initialSelection = input<EnrollmentSelectionDraft | null>(null);
  readonly progressChanged = output<number>();
  readonly initialClassId = input('');
  readonly initialClassroomId = input('');
  readonly created = output<EnrollmentCreation>();
  protected readonly step = signal(1);
  protected readonly stepLabels = ['Affectation', 'Règlement des frais', 'Vérification'];
  readonly isLastStep = computed(() => this.step() === 3);
  protected readonly rooms = signal<Classroom[]>([]);
  protected readonly loadingRooms = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly roomError = signal<string | null>(null);
  protected readonly lines = signal<FeeLine[]>([]);
  protected readonly methods = signal<TuitionPaymentMethod[]>([]);
  protected readonly unpaidFeeIds = signal<string[]>([]);
  protected studentId = '';
  protected schoolClassId = '';
  protected classroomId = '';
  protected acceptAdvance = false;
  protected readonly financialSelections = signal<readonly EnrollmentFinancialSelection[]>([]);
  protected readonly financeState = signal<EnrollmentFinanceState>({ready:false,preview:null});
  protected readonly hasLegacyFees = computed(() => this.lines().some(line => !line.configured));
  protected readonly canChoosePlans = computed(() => this.access.hasPermission('can_payment_schedule_read', this.establishmentId()));
  private readonly financeVersions = new Map<string,string>();
  protected financeChanged(state: EnrollmentFinanceState): void {
    this.financeState.set(state);
    if (state.error) this.error.set(null);
    if (!state.ready || !state.preview) return;
    this.lines.update(lines => lines.map(line => {
      const preview = state.preview?.fees.find(fee => fee.fee.id === line.fee.id);
      const calculation = preview?.calculation;
      if (!calculation) return line;
      const selection = this.financialSelections().find(item => item.feeId === line.fee.id);
      const configured = !!preview?.selectedPlanId || !!selection?.discountAmount || !!selection?.overrideMinimum;
      const balance = Math.max(0, calculation.net - line.previouslyPaid);
      const minimum = Math.max(0, (selection?.overrideMinimum ? 0 : calculation.requiredAtEnrollment) - line.previouslyPaid);
      const version = JSON.stringify([preview?.selectedPlanId, calculation.net, minimum]);
      const first = !this.financeVersions.has(line.fee.id);
      const restored = first && this.initialSelection()?.financialSelections?.some(item => item.feeId === line.fee.id);
      const changed = !restored && this.financeVersions.get(line.fee.id) !== version;
      this.financeVersions.set(line.fee.id, version);
      return {...line,balance,minimum,configured,amount: configured && changed ? (minimum || null) : line.amount};
    }));
  }
  private revision = 0;
  private roomsRevision = 0;

  constructor() {
    effect(() => { const step = this.step(); untracked(() => this.progressChanged.emit(step)); });
    effect(() => {
      const studentId = this.initialStudentId();
      const selection = this.initialSelection();
      const classId = selection?.schoolClassId || this.initialClassId();
      const students = this.students();
      const classes = this.classes();
      const enrollments = this.enrollments();
      untracked(() => {
        this.studentId = students.some((student) => student.id === studentId && student.enabled) && !enrollments.some((item) => item.studentId === studentId && isActiveEnrollment(item)) ? studentId : '';
        this.schoolClassId = classes.some((item) => item.id === classId && item.enabled) ? classId : '';
        this.selectionChanged(true);
        this.financialSelections.set(selection?.financialSelections ?? []);
      });
    });
  }

  snapshot(): EnrollmentSelectionDraft {
    const initial = this.initialSelection();
    const restoring = (this.loading() || this.loadingRooms()) && initial?.schoolClassId === this.schoolClassId && initial.phase > 1;
    return { ...(this.financialSelections().length ? {financialSelections:this.financialSelections()} : {}), schoolClassId: this.schoolClassId, classroomId: this.classroomId || (restoring ? initial.classroomId : ''), phase: restoring ? initial.phase : this.step(), acceptAdvance: restoring ? initial.acceptAdvance : this.acceptAdvance,
      payments: restoring && !this.lines().length ? initial.payments : this.lines().map(line => ({ feeId: line.fee.id, amount: line.amount, method: line.method, reference: line.reference, ...(line.description ? {description:line.description} : {}) })) };
  }

  continue(): void {
    if (this.saving() || this.loading() || this.loadingRooms()) return;
    if (this.step() === 1) this.prepare();
    else if (this.step() === 2) this.review();
    else this.confirm();
  }

  canContinue(): boolean {
    if (this.saving() || this.loading() || this.loadingRooms()) return false;
    // Affectation incomplète : le parcours doit désactiver son bouton comme le formulaire autonome,
    // au lieu de n'avertir qu'après le clic.
    if (this.step() === 1) return !!this.studentId && !!this.schoolClassId && !!this.classroomId;
    return !(this.step() === 2 && this.canChoosePlans() && this.lines().length && !this.financeState().ready);
  }

  previous(): boolean {
    if (this.step() <= 1) return false;
    this.back();
    return true;
  }

  ngOnDestroy(): void { this.pending.dirty.set(false); this.pending.saving.set(false); }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void { if (this.pending.dirty() || this.pending.saving()) { event.preventDefault(); event.returnValue = ''; } }

  protected hasEnrollment(id: string): boolean { return this.enrollments().some((item) => item.studentId === id && isActiveEnrollment(item)); }
  /** Sans ce droit, aucun frais n'est affiché : ne jamais en conclure qu'il n'y en a pas. */
  protected readonly feesHidden = computed(() => !this.access.hasPermission('can_tuition_read', this.establishmentId()));
  /** Finances coupées par la plateforme : l'inscription se fait sans frais, il n'y a rien à faire finaliser. */
  protected readonly financeDisabled = computed(() => !this.access.moduleEnabled(this.establishmentId(), 'TUITION'));
  protected canPay(): boolean { return this.access.hasPermission('can_payment_record', this.establishmentId()); }

  protected selectionChanged(classChanged = false): void {
    this.revision++;
    this.financialSelections.set([]); this.financeState.set({ready:false,preview:null}); this.financeVersions.clear();
    this.step.set(1); this.lines.set([]); this.error.set(null); this.unpaidFeeIds.set([]); this.acceptAdvance = false; this.loading.set(false);
    if (classChanged) { this.classroomId = ''; this.rooms.set([]); this.loadRooms(); }
  }

  protected loadRooms(): void {
    const classId = this.schoolClassId;
    this.roomError.set(null);
    if (!classId) { this.roomsRevision++; this.loadingRooms.set(false); return; }
    const version = ++this.roomsRevision;
    this.loadingRooms.set(true);
    const rooms = this.context?.getClassrooms(this.establishmentId(), this.academicYearId(), classId) ?? this.roomsApi.list(this.establishmentId(), this.academicYearId(), classId);
    rooms.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rooms) => {
        if (version !== this.roomsRevision) return;
        const available = rooms.filter((room) => room.enabled && room.establishmentId === this.establishmentId() && room.academicYearId === this.academicYearId() && room.schoolClassId === classId);
        this.rooms.set(available);
        const initial = this.initialSelection();
        const requested = initial?.schoolClassId === classId ? initial.classroomId : this.initialClassroomId();
        this.classroomId = available.some((room) => room.id === requested) ? requested : available.length === 1 ? available[0].id : '';
        this.loadingRooms.set(false);
        if (initial && initial.phase > 1 && initial.schoolClassId === classId && this.classroomId === requested) this.prepare();
      }, error: (error) => { if (version !== this.roomsRevision) return; this.roomError.set(apiError(error)); this.loadingRooms.set(false); }
    });
  }

  protected prepare(preservePayments = true, refresh = false): void {
    if (this.loading() || this.saving() || this.loadingRooms()) return;
    if (!this.students().some((student) => student.id === this.studentId && student.enabled && student.establishmentId === this.establishmentId()) || this.hasEnrollment(this.studentId) ||
        !this.classes().some((item) => item.id === this.schoolClassId && item.enabled && item.establishmentId === this.establishmentId()) ||
        !this.rooms().some((room) => room.id === this.classroomId)) { this.error.set('Choisissez un élève non inscrit, une classe et une salle active de cette classe.'); return; }
    const selectedRoom = this.rooms().find((room) => room.id === this.classroomId);
    if (selectedRoom && classroomFull(selectedRoom)) {
      this.error.set('Cette salle a atteint sa capacité maximale. Choisissez une autre salle ou augmentez sa capacité si vous y êtes autorisé.');
      return;
    }
    if (!this.access.hasPermission('can_tuition_read', this.establishmentId())) {
      this.lines.set([]); this.methods.set([]); this.step.set(3); this.pending.dirty.set(true);
      return;
    }
    const version = ++this.revision;
    const initial = this.initialSelection();
    const restored = initial?.schoolClassId === this.schoolClassId && initial.classroomId === this.classroomId ? initial : null;
    const preserveCurrent = preservePayments && this.lines().length > 0;
    const previous = new Map<string, { amount: number | null; method: string; reference: string; description?: string }>(preserveCurrent ? this.lines().map(line => [line.fee.id, line]) : (restored?.payments ?? []).map(payment => [payment.feeId, payment]));
    if (restored && !preserveCurrent) this.acceptAdvance = restored.acceptAdvance;
    this.loading.set(true); this.error.set(null);
    const fees = this.context?.getTuitionFees(this.establishmentId(), this.academicYearId(), refresh) ?? this.tuition.getTuitionFees(this.establishmentId(), this.academicYearId());
    fees.pipe(switchMap((fees) => {
      const applicable = fees.filter((fee) => fee.establishmentId === this.establishmentId() && fee.academicYearId === this.academicYearId() && (
        fee.scope === 'ACADEMIC_YEAR' || (fee.scope === 'SCHOOL_CLASS' && (fee.schoolClassIds ?? (fee.schoolClassId ? [fee.schoolClassId] : [])).includes(this.schoolClassId)) || (fee.scope === 'STUDENT' && fee.studentId === this.studentId)
      ));
      return applicable.length ? forkJoin({ fees: of(applicable),
        charges: this.context?.getStudentCharges(this.establishmentId(), this.academicYearId(), this.studentId, refresh) ?? this.tuition.getStudentCharges(this.establishmentId(), this.academicYearId(), this.studentId),
        methods: this.context?.getPaymentMethods(this.establishmentId(), refresh) ?? this.tuition.getPaymentMethods(this.establishmentId()) })
        : of({ fees: [], charges: [], methods: [] });
    }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ fees, charges, methods }) => {
        if (version !== this.revision) return;
        this.methods.set(methods);
        this.lines.set(fees.map((fee) => {
          const charge = charges.find((item) => item.feeId === fee.id && item.studentId === this.studentId && item.establishmentId === this.establishmentId());
          // Une créance fermée par l'annulation de l'inscription est de nouveau due à la réinscription.
          const balance = Math.max(0, charge?.closedByCancellation ? fee.amount - charge.totalPaid : charge?.balance ?? fee.amount);
          const saved = previous.get(fee.id);
          return { fee, balance, previouslyPaid: charge?.totalPaid ?? 0, amount: balance === 0 ? null : saved ? saved.amount : balance, method: saved?.method ?? defaultPaymentMethod(methods), reference: saved?.reference ?? '', description: saved?.description ?? '' };
        }));
        this.step.set(2); this.pending.dirty.set(true); this.loading.set(false);
      }, error: (error) => { if (version !== this.revision) return; this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected review(): void {
    if (this.loading() || this.saving()) return;
    this.error.set(null);
    if (this.validPayments()) this.step.set(3);
  }

  protected back(): void { if (!this.saving()) { this.step.update((step) => Math.max(1, step - 1)); this.error.set(null); } }

  protected payments(): EnrollmentPaymentRequest[] {
    return this.lines().filter((line) => Number(line.amount) > 0).map((line) => ({ feeId: line.fee.id, amount: Number(line.amount), paymentMethodCode: line.method,
      ...(line.reference.trim() ? { reference: line.reference.trim() } : {}), ...(line.method === 'OTHER' ? {description:line.description.trim()} : {}) }));
  }

  protected validPayments(): boolean {
    const lines = this.lines();
    if (this.canChoosePlans() && lines.length && !this.financeState().ready) {
      this.error.set(this.financeState().error ? null : this.financeState().loading
        ? 'Le calcul du règlement est en cours. Attendez son résultat avant de continuer.'
        : 'Choisissez un règlement pour les frais qui le demandent avant de continuer.');
      return false;
    }
    if (lines.some(line => line.configured && Math.round(Number(line.amount) * 100) < Math.round((line.minimum ?? 0) * 100))) {
      this.error.set('Le versement doit couvrir le minimum exigé par chaque modalité.'); return false;
    }
    for (const line of lines) {
      const amount = Number(line.amount);
      const descriptionError = amount > 0 ? paymentDescriptionError(line.method,line.description) : null;
      if(descriptionError) { this.error.set(descriptionError); return false; }
      if (!Number.isFinite(amount) || amount < 0 || amount > line.balance || (amount > 0 && (!/^\d{1,10}(?:\.\d{1,2})?$/.test(String(amount)) || !this.methods().some((method) => method.code === line.method))) || line.reference.trim().length > 120) {
        this.error.set('Vérifiez les montants (deux décimales maximum, sans dépasser les soldes), les moyens de paiement et les références.'); return false;
      }
    }
    const payments = this.payments();
    if (payments.length > 100) { this.error.set('Une inscription accepte au maximum 100 versements.'); return false; }
    if (payments.length && !this.canPay()) { this.error.set('Votre compte doit disposer de la permission d’encaisser les paiements pour valider cette inscription.'); return false; }
    const unpaid = lines.filter((line) => !line.configured && Math.round(Number(line.amount) * 100) < Math.round(line.balance * 100));
    if ((!this.acceptAdvance && unpaid.length) || (this.acceptAdvance && unpaid.length && !payments.length && !lines.some((line) => line.previouslyPaid > 0))) {
      this.error.set('Réglez tous les soldes ou acceptez explicitement une avance avec au moins un versement positif.'); return false;
    }
    return true;
  }

  protected confirm(): void {
    if (!this.access.hasPermission('can_enrollment_create', this.establishmentId())) return;
    if (this.step() !== 3 || this.saving() || this.loading() || !this.validPayments()) return;
    this.saving.set(true); this.pending.saving.set(true); this.error.set(null); this.unpaidFeeIds.set([]);
    this.api.createEnrollment(this.establishmentId(), this.academicYearId(), { studentId: this.studentId, schoolClassId: this.schoolClassId,
      classroomId: this.classroomId, acceptAdvance: this.acceptAdvance, payments: this.payments(), ...(this.financialSelections().length ? {financialSelections:this.financialSelections()} : {}) }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.saving.set(false); this.pending.saving.set(false); })).subscribe({
      next: (enrollment) => { this.pending.dirty.set(false); this.pending.saving.set(false); this.saving.set(false); const created = this.withFeeNames(enrollment); this.studentId = ''; this.schoolClassId = ''; this.classroomId = ''; this.rooms.set([]); this.lines.set([]); this.step.set(1); this.created.emit(created); },
      error: (error: unknown) => {
        this.saving.set(false);
        this.context?.invalidatePayments(this.establishmentId(), this.academicYearId(), this.studentId);
        const blocked = paymentOrderError(error);
        if (blocked) { this.error.set(blocked); this.step.set(2); }
        else if (this.feesHidden() && error instanceof HttpErrorResponse && error.error?.code === 'ENROLLMENT_PAYMENT_REQUIRED') {
          this.error.set('Cette inscription exige un règlement et votre compte ne permet pas de consulter les frais. Rien n’a été enregistré : demandez à une personne habilitée à encaisser de la finaliser.');
        } else if (error instanceof HttpErrorResponse && error.error?.code === 'ENROLLMENT_PAYMENT_REQUIRED') {
          this.unpaidFeeIds.set(Array.isArray(error.error.unpaidFeeIds) ? error.error.unpaidFeeIds.filter((id: unknown): id is string => typeof id === 'string') : []);
          this.step.set(2);
          this.error.set('Le règlement requis n’est pas satisfait. Aucun paiement ni inscription de cette tentative n’a été conservé. Corrigez et renvoyez l’ensemble des versements.');
        } else this.error.set(error instanceof HttpErrorResponse && error.status === 409 && !error.error?.code
          ? 'Inscription déjà existante, salle complète ou conflit de règlement. Vérifiez les capacités, les inscriptions et les montants avant de réessayer.' : apiError(error));
      }
    });
  }

  /** Les reçus renvoyés ne portent que l'identifiant du frais. */
  private withFeeNames(enrollment: EnrollmentCreation): EnrollmentCreation {
    const names = new Map(this.lines().map(line => [line.fee.id, line.fee.name]));
    return { ...enrollment, payments: enrollment.payments.map(payment => names.has(payment.feeId) ? { ...payment, feeName: names.get(payment.feeId) } : payment) };
  }

  protected studentName(): string { const student = this.students().find((item) => item.id === this.studentId); return student ? `${student.firstName} ${student.lastName}` : ''; }
  // Places calculées par le serveur (remainingSeats) : aucun comptage à partir des inscriptions.
  protected roomFull(room: Classroom): boolean { return classroomFull(room); }
  protected roomLabel(room: Classroom): string { return classroomSeatsLabel(room, this.campusAccess.available(room.establishmentId)); }
  protected methodName(code: string): string { return this.methods().find((method) => method.code === code)?.name ?? code; }
  protected className(): string { return this.classes().find((item) => item.id === this.schoolClassId)?.name ?? ''; }
  protected roomName(): string { return this.rooms().find((item) => item.id === this.classroomId)?.name ?? ''; }
}
