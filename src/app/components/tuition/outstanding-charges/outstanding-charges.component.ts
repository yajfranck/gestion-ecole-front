import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import type { Subscription } from 'rxjs';
import { COLLECT_FEE_PERMISSION } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { OutstandingChargesPage, OutstandingDueStatus, StudentFeeCharge, TuitionFeeType, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { CurrencyLabelPipe, MoneyPipe } from '../../../shared/money/money.pipe';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { paymentOrderError } from '../../../shared/payment-order-error';
import { paymentRuleError } from '../../../shared/payment-rule-error';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { FeeCollectionComponent } from '../fee-collection/fee-collection.component';
import { subscriptionError } from '../../../shared/subscription-error';

const SEARCH_DELAY_MS = 350;

/**
 * Créances impayées de l'année, une ligne par créance dans l'ordre du serveur : une page ne contient
 * qu'une partie des créances d'un élève, un regroupement local afficherait des soldes incomplets.
 * « Encaisser » ouvre l'encaissement de l'élève de la ligne : le type de frais se choisit d'abord,
 * puis l'éligibilité ou le formulaire du modèle s'affiche.
 */
@Component({
  selector: 'app-outstanding-charges',
  imports: [CurrencyLabelPipe, DatePipe, DialogComponent, FeeCollectionComponent, FormsModule, MoneyPipe, PaginationComponent, PermissionDirective, TableActionDirective, TableActionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './outstanding-charges.component.html',
  styleUrl: './outstanding-charges.component.css'
})
export class OutstandingChargesComponent {
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly feeTypes = input<TuitionFeeType[]>([]);
  readonly classes = input<SchoolClass[]>([]);
  /** Un versement a été enregistré depuis la fenêtre ; émis à sa fermeture, la liste étant déjà relue. */
  readonly collected = output<void>();

  private readonly tuitionService = inject(TuitionService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = inject(WorkspaceAccessService);
  protected readonly collectPermission = COLLECT_FEE_PERMISSION;
  protected readonly collection = viewChild(FeeCollectionComponent);

  /** Dernière page reçue pour le périmètre courant ; `null` avant la première réponse. */
  protected readonly result = signal<OutstandingChargesPage | null>(null);
  protected readonly paymentMethods = signal<TuitionPaymentMethod[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Élève de la ligne cliquée ; la fenêtre reste ouverte après un encaissement pour afficher le reçu. */
  protected readonly paymentStudent = signal<Student | null>(null);
  protected paymentTrigger: HTMLElement | null = null;
  /** Filtres appliqués par le serveur ; la recherche part après un court délai ou à la touche Entrée. */
  protected readonly searchDraft = signal('');
  protected readonly searchTerm = signal('');
  protected readonly dueStatus = signal<OutstandingDueStatus | ''>('');
  protected readonly feeTypeFilter = signal('');
  protected readonly classFilter = signal('');
  protected readonly hasFilters = computed(() => !!this.searchTerm() || !!this.searchDraft().trim() || !!this.dueStatus() || !!this.classFilter() || !!this.feeTypeFilter());
  private searchTimer?: ReturnType<typeof setTimeout>;
  private request?: Subscription;
  private collectedInDialog = false;
  private revision = 0;
  private requestedPage = 0;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
    // Un changement d'établissement ou d'année vide les créances et les filtres avant tout nouvel appel.
    effect(() => {
      this.establishmentId();
      this.academicYearId();
      untracked(() => {
        this.paymentStudent.set(null); this.collectedInDialog = false;
        this.result.set(null);
        this.resetFilters();
        this.loadPaymentMethods();
        this.load();
      });
    });
  }

  /** Relit la page affichée. */
  reload(): void { this.load(this.requestedPage); }

  protected load(page = 0): void {
    const version = ++this.revision;
    this.requestedPage = page;
    this.request?.unsubscribe();
    this.loadError.set(null);
    const school = this.establishmentId();
    if (!this.access.hasPermission('can_tuition_outstanding_read', school)) { this.isLoading.set(false); return; }
    this.isLoading.set(true);
    this.request = this.tuitionService.getOutstandingCharges(school, this.academicYearId(), {
      page, size: DEFAULT_PAGE_SIZE, search: this.searchTerm(), dueStatus: this.dueStatus(), schoolClassId: this.classFilter(), feeTypeId: this.feeTypeFilter()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (version !== this.revision) return;
        // Un encaissement a pu vider la dernière page : revenir à la dernière qui existe encore.
        if (!result.content.length && page > 0) { this.load(Math.min(page - 1, Math.max(result.totalPages - 1, 0))); return; }
        this.result.set(result);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        if (version !== this.revision) return;
        this.loadError.set(this.errorFor(error, 'Impossible de charger les soldes impayés.'));
        this.isLoading.set(false);
      }
    });
  }

  private loadPaymentMethods(): void {
    const [school, year] = [this.establishmentId(), this.academicYearId()];
    this.paymentMethods.set([]);
    if (!this.access.hasPermission('can_tuition_read', school)) return;
    this.tuitionService.getPaymentMethods(school).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: methods => { if (school === this.establishmentId() && year === this.academicYearId()) this.paymentMethods.set(methods); },
      error: () => undefined
    });
  }

  protected onSearchInput(value: string): void {
    this.searchDraft.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.submitSearch(), SEARCH_DELAY_MS);
  }

  protected submitSearch(): void {
    clearTimeout(this.searchTimer);
    const term = this.searchDraft().trim();
    if (term === this.searchTerm()) return;
    this.searchTerm.set(term);
    this.load();
  }

  protected onDueStatus(status: OutstandingDueStatus | ''): void { this.dueStatus.set(status); this.applyFilters(); }

  protected onFeeType(typeId: string): void { this.feeTypeFilter.set(typeId); this.applyFilters(); }

  protected onClassFilter(classId: string): void { this.classFilter.set(classId); this.applyFilters(); }

  /** Un choix de filtre applique aussi la saisie en attente : la liste correspond aux champs affichés. */
  private applyFilters(): void {
    clearTimeout(this.searchTimer);
    this.searchTerm.set(this.searchDraft().trim());
    this.load();
  }

  protected clearFilters(): void { this.resetFilters(); this.load(); }

  private resetFilters(): void {
    clearTimeout(this.searchTimer);
    this.searchDraft.set(''); this.searchTerm.set('');
    this.dueStatus.set(''); this.classFilter.set(''); this.feeTypeFilter.set('');
  }

  /** Ouvre l'encaissement pour l'élève de la ligne ; aucun type de frais n'est présélectionné. */
  protected startPayment(charge: StudentFeeCharge, event?: Event): void {
    if (!this.access.allows(COLLECT_FEE_PERMISSION, this.establishmentId())) return;
    this.paymentTrigger = (event?.currentTarget as HTMLElement | undefined) ?? null;
    this.collectedInDialog = false;
    this.paymentStudent.set({
      id: charge.studentId, establishmentId: charge.establishmentId, studentNumber: charge.studentNumber,
      firstName: charge.studentFirstName, lastName: charge.studentLastName, enabled: true
    });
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

  protected studentName(charge: StudentFeeCharge): string {
    return `${charge.studentFirstName} ${charge.studentLastName}`;
  }

  protected blockingNames(charge: StudentFeeCharge): string {
    return charge.paymentEligibility?.blockingFees.map(fee => fee.name).join(', ') || 'frais prioritaires';
  }

  private errorFor(error: unknown, fallback: string): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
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
