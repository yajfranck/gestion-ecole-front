import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { StudentFeeCharge, TuitionFee, TuitionFeeType, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { paymentOrderError } from '../../../shared/payment-order-error';
import { paymentRuleError } from '../../../shared/payment-rule-error';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { formatMoney } from '../../../shared/tuition';
import { FeeCollectionComponent } from '../fee-collection/fee-collection.component';
import { PaymentOrderStatusComponent } from '../payment-order-status/payment-order-status.component';

/**
 * Créances impayées de l'année. « Encaisser » ouvre l'encaissement de l'élève de la ligne :
 * le type de frais se choisit d'abord, puis l'éligibilité ou le formulaire du modèle s'affiche.
 */
@Component({
  selector: 'app-outstanding-charges',
  imports: [DialogComponent, FeeCollectionComponent, FormsModule, PaymentOrderStatusComponent, PermissionDirective, TableActionDirective, TableActionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './outstanding-charges.component.html',
  styleUrl: './outstanding-charges.component.css'
})
export class OutstandingChargesComponent {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly feeTypes = input<TuitionFeeType[]>([]);
  readonly classes = input<SchoolClass[]>([]);
  /** Frais de l'année : une créance ne porte que `feeId`, son type de frais vient de cette liste. */
  readonly fees = input<TuitionFee[]>([]);
  /** Un versement a été enregistré depuis la fenêtre ; émis à sa fermeture, la liste étant déjà relue. */
  readonly collected = output<void>();

  private readonly tuitionService = inject(TuitionService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = inject(WorkspaceAccessService);
  protected readonly collection = viewChild(FeeCollectionComponent);

  protected readonly outstandingCharges = signal<StudentFeeCharge[]>([]);
  protected readonly paymentMethods = signal<TuitionPaymentMethod[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Élève de la ligne cliquée ; la fenêtre reste ouverte après un encaissement pour afficher le reçu. */
  protected readonly paymentStudent = signal<Student | null>(null);
  protected paymentTrigger: HTMLElement | null = null;
  /** Filtres locaux : l'API renvoie toutes les créances impayées de l'année, sans pagination. */
  protected readonly feeTypeFilter = signal('');
  protected readonly overdueFilter = signal<OverdueFilter>('');
  /** Saisie en cours ; la recherche par nom n'est appliquée qu'au clic sur « Rechercher ». */
  protected readonly searchDraft = signal('');
  protected readonly searchTerm = signal('');
  protected readonly hasFilters = computed(() => !!this.feeTypeFilter() || !!this.overdueFilter() || !!this.searchTerm());
  /** Type de frais de chaque frais connu (feeId → feeTypeId). */
  private readonly feeTypeByFee = computed(() => new Map(this.fees().map(fee => [fee.id, fee.feeTypeId])));
  /** Types proposés au filtre : seulement ceux présents parmi les créances affichables, par ordre alphabétique. */
  protected readonly feeTypeOptions = computed(() => {
    const present = new Set(this.outstandingCharges().map(charge => this.feeTypeByFee().get(charge.feeId)).filter((id): id is string => !!id));
    return this.feeTypes().filter(type => present.has(type.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  });
  protected readonly filteredCharges = computed(() => {
    const type = this.feeTypeFilter(), overdue = this.overdueFilter();
    const words = normalize(this.searchTerm()).split(/\s+/).filter(Boolean);
    return this.outstandingCharges().filter(charge =>
      (!type || this.feeTypeByFee().get(charge.feeId) === type)
      && (!overdue || (overdue === 'overdue') === charge.overdue)
      && (!words.length || matchesStudent(charge, words)));
  });
  /** Tous les élèves qui doivent au moins un frais : une ligne par élève, ses créances retenues par les filtres. */
  protected readonly studentRows = computed(() => groupByStudent(this.filteredCharges()));
  protected readonly studentCount = computed(() => new Set(this.outstandingCharges().map(charge => charge.studentId)).size);
  /** Élèves ayant au moins une créance en retard, et au moins une créance non échue. */
  protected readonly overdueStudentCount = computed(() => new Set(this.outstandingCharges().filter(charge => charge.overdue).map(charge => charge.studentId)).size);
  protected readonly upcomingStudentCount = computed(() => new Set(this.outstandingCharges().filter(charge => !charge.overdue).map(charge => charge.studentId)).size);
  private collectedInDialog = false;
  private revision = 0;

  constructor() {
    // Un changement d'établissement ou d'année vide les créances avant tout nouvel appel.
    effect(() => {
      this.establishmentId();
      this.academicYearId();
      untracked(() => {
        this.paymentStudent.set(null); this.collectedInDialog = false;
        this.feeTypeFilter.set(''); this.overdueFilter.set('');
        this.searchDraft.set(''); this.searchTerm.set('');
        this.reload();
      });
    });
  }

  /** Recharge les créances et les moyens de paiement du périmètre courant. */
  reload(): void {
    const version = ++this.revision;
    this.outstandingCharges.set([]);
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

  protected feeTypeName(id: string): string { return this.feeTypes().find(type => type.id === id)?.name ?? 'sélectionné'; }

  protected submitSearch(): void { this.searchTerm.set(this.searchDraft().trim()); }

  protected clearFilters(): void {
    this.feeTypeFilter.set('');
    this.overdueFilter.set('');
    this.searchDraft.set('');
    this.searchTerm.set('');
  }

  /** Ouvre l'encaissement pour l'élève de la ligne ; aucun type de frais n'est présélectionné. */
  protected startPayment(row: StudentDueRow, event?: Event): void {
    if (!this.access.hasAllPermissions(['can_payment_record', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_student_read'], this.establishmentId())) return;
    this.paymentTrigger = (event?.currentTarget as HTMLElement | undefined) ?? null;
    this.collectedInDialog = false;
    this.paymentStudent.set(row.student);
  }

  /** Le reçu reste affiché dans la fenêtre : la liste est relue à sa fermeture. */
  protected onCollected(): void { this.collectedInDialog = true; }

  protected closePayment(): void {
    if (this.collection()?.saving()) return;
    this.paymentStudent.set(null);
    if (!this.collectedInDialog) return;
    this.collectedInDialog = false;
    this.reload();
    this.collected.emit();
  }

  protected studentName(row: StudentDueRow): string {
    return `${row.student.firstName} ${row.student.lastName}`;
  }

  protected blockingNames(charge: StudentFeeCharge): string {
    return charge.paymentEligibility?.blockingFees.map(fee => fee.name).join(', ') || 'frais prioritaires';
  }

  protected formatAmount(amount: number, currency: string): string {
    return formatMoney(amount, currency);
  }

  private errorFor(error: unknown, fallback: string): string {
    const blocked = paymentOrderError(error) ?? paymentRuleError(error);
    if (blocked) return blocked;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Certaines données sont invalides. Vérifiez les champs puis réessayez.';
      if (error.status === 403) return 'Votre compte ne dispose pas de la permission nécessaire.';
      if (error.status === 404) return 'L’établissement, l’année ou l’élément demandé est introuvable.';
      if (error.status === 409) return 'Un conflit empêche cette opération. Actualisez les créances puis réessayez.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return fallback;
  }
}

type OverdueFilter = '' | 'overdue' | 'upcoming';

/** Ligne de la liste : un élève, ses créances impayées et ses soldes par devise. */
interface StudentDueRow {
  readonly student: Student;
  readonly charges: readonly StudentFeeCharge[];
  readonly totals: readonly { readonly currency: string; readonly amount: number }[];
  readonly overdue: boolean;
  readonly nextDueDate: string;
}

/** Regroupe par élève ; les élèves en retard d'abord, puis par nom, prénom et numéro. */
function groupByStudent(charges: readonly StudentFeeCharge[]): StudentDueRow[] {
  const groups = new Map<string, StudentFeeCharge[]>();
  for (const charge of charges) groups.set(charge.studentId, [...(groups.get(charge.studentId) ?? []), charge]);
  const rows = [...groups.values()].map(items => {
    const sorted = [...items].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const totals = new Map<string, number>();
    for (const item of sorted) totals.set(item.currency, Math.round(((totals.get(item.currency) ?? 0) + item.balance) * 100) / 100);
    const first = sorted[0];
    return {
      student: { id: first.studentId, establishmentId: first.establishmentId, studentNumber: first.studentNumber, firstName: first.studentFirstName, lastName: first.studentLastName, enabled: true },
      charges: sorted,
      totals: [...totals].map(([currency, amount]) => ({ currency, amount })),
      overdue: sorted.some(item => item.overdue),
      nextDueDate: first.dueDate
    };
  });
  return rows.sort((a, b) => Number(b.overdue) - Number(a.overdue)
    || a.student.lastName.localeCompare(b.student.lastName, 'fr')
    || a.student.firstName.localeCompare(b.student.firstName, 'fr')
    || a.student.studentNumber.localeCompare(b.student.studentNumber));
}

/** Minuscules sans accents, pour comparer les noms saisis et enregistrés. */
function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Chaque mot saisi doit figurer dans le prénom, le nom ou le matricule de l'élève. */
function matchesStudent(charge: StudentFeeCharge, words: readonly string[]): boolean {
  const haystack = normalize(`${charge.studentFirstName} ${charge.studentLastName} ${charge.studentNumber}`);
  return words.every(word => haystack.includes(word));
}
