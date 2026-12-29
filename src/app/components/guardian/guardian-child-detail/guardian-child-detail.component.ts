import { GuardianExamsComponent } from '../guardian-exams/guardian-exams.component';
import { GuardianOnlinePaymentsComponent } from '../guardian-online-payments/guardian-online-payments.component';
import { GuardianPaymentNotificationsComponent } from '../guardian-payment-notifications/guardian-payment-notifications.component';
import { GuardianReportCardsComponent } from '../guardian-report-cards/guardian-report-cards.component';
import { paginate } from '../../../shared/pagination/paginate';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { ReversalBadgeComponent } from '../../../shared/reversal-badge/reversal-badge.component';
import { DatePipe } from '@angular/common';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, Observable, of, switchMap } from 'rxjs';
import { AcademicYear } from '../../../models/academic-year/academic-year.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { GuardianPortalService } from '../../../service/guardian-service/guardian-portal.service';
import { GuardianChild } from '../../../models/guardian/guardian.model';
import { GuardianAttendanceEntry, GuardianChildSummary, GuardianPayment, GuardianTuitionFee } from '../../../models/guardian/guardian-portal.model';
import { Page } from '../../../models/page/page.model';
import { ATTENDANCE_STATUS_LABELS } from '../../../models/attendance/attendance.model';
import { CERTIFICATE_CONFLICT_MESSAGES } from '../../../models/enrollment-certificate/enrollment-certificate.model';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { GuardianAbsenceJustificationsComponent } from '../guardian-absence-justifications/guardian-absence-justifications.component';
import { GuardianTimetableComponent } from '../guardian-timetable/guardian-timetable.component';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { SchoolModule } from '../../../models/school-module/school-module.model';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { apiError } from '../../../shared/api-error';
import { paymentPeriod, validDateRange } from '../../../shared/date-range';

type ChildTab = 'summary' | 'fees' | 'attendance' | 'timetable' | 'grades' | 'exams';

const TABS: { id: ChildTab; label: string; module: SchoolModule | null }[] = [
  { id: 'summary', label: 'Synthèse', module: null },
  { id: 'fees', label: 'Frais et paiements', module: 'TUITION' },
  { id: 'attendance', label: 'Présences', module: 'ATTENDANCE' },
  { id: 'timetable', label: 'Emploi du temps', module: 'TIMETABLE' },
  { id: 'grades', label: 'Bulletins', module: 'GRADES' },
  { id: 'exams', label: 'Examens', module: 'EXAMS' }
];

@Component({
  selector: 'app-guardian-child-detail',
  imports: [GuardianPaymentNotificationsComponent, GuardianExamsComponent, GuardianOnlinePaymentsComponent, GuardianReportCardsComponent, GuardianAbsenceJustificationsComponent, GuardianTimetableComponent, ReversalBadgeComponent, PaginationComponent, TableActionDirective, TableActionsComponent, FormsModule, RouterLink, MoneyPipe, DatePipe],
  templateUrl: './guardian-child-detail.component.html',
  styleUrl: './guardian-child-detail.component.css'
})
export class GuardianChildDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly guardians = inject(GuardianService);
  private readonly files = inject(FileDownloadService);
  private readonly api = inject(GuardianPortalService);
  private readonly academicYearService = inject(AcademicYearService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly context = inject(WorkspaceContextService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly params = toSignal(combineLatest([this.route.paramMap, this.route.queryParamMap]));
  private readonly reloadVersion = signal(0);
  protected readonly years = signal<AcademicYear[]>([]);
  protected readonly yearsError = signal<string | null>(null);
  protected readonly selectedYearId = computed(() => {
    const id = this.params()?.[1].get('academicYearId') ?? '';
    return this.years().some((year) => year.id === id) ? id : null;
  });
  protected readonly child = signal<GuardianChild | null>(null);
  protected readonly summary = signal<GuardianChildSummary | null>(null);
  protected readonly fees = signal<GuardianTuitionFee[] | null>(null);
  protected readonly payments = signal<Page<GuardianPayment> | null>(null);
  /** Historique complet, affiché tant qu'aucune période n'est choisie. */
  private readonly allPayments = signal<GuardianPayment[] | null>(null);
  private readonly allPaymentPages = paginate(() => this.allPayments() ?? []);
  protected readonly paymentRows = computed(() => this.allPayments() ? this.allPaymentPages.rows() : this.payments()?.content ?? null);
  protected readonly paymentPage = computed(() => this.allPayments() ? this.allPaymentPages.info() : this.payments());
  protected readonly attendance = signal<Page<GuardianAttendanceEntry> | null>(null);
  protected readonly feePages = paginate(() => this.fees() ?? []);
  protected readonly tab = signal<ChildTab>('summary');
  protected readonly tabs = computed(() => TABS.filter(item => !item.module || this.shows(item.module)));
  protected readonly downloading = signal(false);
  protected readonly loading = signal(false);
  protected readonly detailLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly detailError = signal<string | null>(null);
  protected readonly selectedFee = signal<GuardianTuitionFee | null>(null);
  /** Frais dont le formulaire de paiement en ligne est ouvert. */
  protected readonly payingFee = signal<GuardianTuitionFee | null>(null);
  protected readonly canPay = computed(() => this.access.hasPermission('can_guardian_payment_write'));
  protected readonly statusLabels = ATTENDANCE_STATUS_LABELS;
  protected yearId = '';
  protected from = '';
  protected to = '';
  /** Période des paiements ; vide, tout l'historique du frais est affiché, préinscription comprise. */
  protected paymentFrom = '';
  protected paymentTo = '';
  /** Période du tableau affiché : la pagination la garde même si les champs changent. */
  private range = { from: '', to: '' };
  private requestVersion = 0;

  constructor() {
    
    effect((onCleanup) => {
      this.reloadVersion();
      const params = this.params();
      if (!params) return;
      const studentId = params[0].get('studentId') ?? '';
      const yearId = params[1].get('academicYearId') ?? '';
      this.yearId = yearId;
      this.requestVersion++;
      this.child.set(null);
      this.years.set([]);
      this.yearsError.set(null);
      this.summary.set(null);
      this.fees.set(null);
      this.payments.set(null);
      this.allPayments.set(null);
      this.paymentFrom = '';
      this.paymentTo = '';
      this.attendance.set(null);
      this.selectedFee.set(null);
      this.payingFee.set(null);
      this.tab.set('summary');
      this.error.set(null);
      this.detailError.set(null);
      this.detailLoading.set(false);
      this.from = new Date().toISOString().slice(0, 10);
      this.to = this.from;
      this.loading.set(true);
      const subscription = this.guardians.getMyChildren().pipe(switchMap((children) => {
        const child = children.find((item) => item.id === studentId);
        this.child.set(child ?? null);
        if (!child) { this.error.set('Cet enfant n’est pas accessible depuis votre compte.'); return of(null); }
        return this.academicYearService.getAcademicYears(child.establishmentId).pipe(
          catchError((error: unknown) => {
            this.yearsError.set(apiError(error));
            return of(null);
          }),
          switchMap((years) => {
            if (!years) return of(null);
            const availableYears = years.filter((year) => year.enabled && year.establishmentId === child.establishmentId);
            this.years.set(availableYears);
            if (!yearId) {
              const current = currentYear(availableYears);
              if (current) this.goToYear(current.id, true);
              return of(null);
            }
            if (!availableYears.some((year) => year.id === yearId)) {
              this.yearId = '';
              this.error.set('Cette année scolaire n’est pas disponible pour cet établissement.');
              return of(null);
            }
            return this.api.summary(child.establishmentId, studentId, yearId);
          })
        );
      })).subscribe({
        next: (summary) => {
          if (summary && (summary.studentId !== studentId || summary.academicYearId !== yearId || summary.establishmentId !== this.child()?.establishmentId)) {
            this.error.set('Le contexte retourné ne correspond pas à cet enfant.');
          } else {
            this.summary.set(summary);
            if (summary) {
              this.from = summary.startsOn;
              const maximum = new Date(Date.parse(summary.startsOn) + 365 * 86400000).toISOString().slice(0, 10);
              this.to = summary.endsOn < maximum ? summary.endsOn : maximum;
              // Retour d'un paiement en ligne.
              if (params[1].get('tab') === 'fees') untracked(() => { if (this.shows('TUITION')) this.open('fees'); });
            }
          }
          this.loading.set(false);
        },
        error: (error) => { this.error.set(apiError(error)); this.loading.set(false); }
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Rubrique laissée active par la plateforme pour l'école de l'enfant. */
  protected shows(module: SchoolModule): boolean {
    return this.access.moduleEnabled(this.child()?.establishmentId ?? '', module);
  }

  protected selectYear(id: string): void {
    if (!this.loading() && this.years().some((year) => year.id === id)) this.goToYear(id);
  }

  private goToYear(academicYearId: string, replaceUrl = false): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { academicYearId }, replaceUrl });
  }

  protected retryYears(): void {
    this.reloadVersion.update((version) => version + 1);
  }

  protected open(tab: ChildTab): void {
    this.tab.set(tab);
    this.detailError.set(null);
    if (tab === 'fees' && this.fees() === null) this.loadFees();
    if (tab === 'attendance' && this.attendance() === null) this.loadAttendance();
  }

  protected loadFees(): void {
    const summary = this.requestContext();
    if (!summary) return;
    this.detailLoading.set(true);
    const version = ++this.requestVersion;
    this.api.fees(summary.establishmentId, summary.studentId, summary.academicYearId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (fees) => { if (version !== this.requestVersion) return; this.fees.set(fees); this.detailLoading.set(false); },
      error: (error) => this.fail(error, version)
    });
  }

  /** Un paiement en ligne a abouti : soldes et reçus changent. */
  protected reloadAfterPayment(): void {
    this.selectedFee.set(null);
    this.loadFees();
  }

  protected loadPayments(fee = this.selectedFee(), page = 0): void {
    const summary = this.requestContext();
    if (!summary || !fee) return;
    if (page && this.allPayments()) { this.allPaymentPages.go(page); return; }
    const all = !page && !this.paymentFrom && !this.paymentTo;
    if (!all && !this.checkDates(page, this.paymentFrom, this.paymentTo)) return;
    this.detailError.set(null);
    this.selectedFee.set(fee);
    if (!page) { this.payments.set(null); this.allPayments.set(null); }
    this.detailLoading.set(true);
    const version = ++this.requestVersion;
    const year = this.years().find(item => item.id === summary.academicYearId);
    if (all && year) {
      this.api.allPayments(summary.establishmentId, summary.studentId, summary.academicYearId, fee.chargeId, paymentPeriod(year)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (payments) => { if (version !== this.requestVersion) return; this.allPaymentPages.go(0); this.allPayments.set(payments); this.detailLoading.set(false); },
        error: (error) => this.fail(error, version)
      });
      return;
    }
    this.api.payments(summary.establishmentId, summary.studentId, summary.academicYearId, fee.chargeId, this.range, page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (payments) => { if (version !== this.requestVersion) return; this.payments.set(payments); this.detailLoading.set(false); },
      error: (error) => this.fail(error, version)
    });
  }

  protected loadAttendance(page = 0): void {
    const summary = this.requestContext();
    if (!summary || !this.checkDates(page, this.from, this.to)) return;
    if (!page) this.attendance.set(null);
    this.detailLoading.set(true);
    const version = ++this.requestVersion;
    this.api.attendance(summary.establishmentId, summary.studentId, summary.academicYearId, this.range, page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (history) => { if (version !== this.requestVersion) return; this.attendance.set(history); this.detailLoading.set(false); },
      error: (error) => this.fail(error, version)
    });
  }

  protected downloadReceipt(payment: GuardianPayment): void {
    const scope = this.requestContext();
    if (!scope) return;
    this.download(this.api.receipt(scope.establishmentId, scope.studentId, scope.academicYearId, payment.id), `recu-${payment.receiptNumber}.pdf`);
  }

  /** La disponibilité est demandée d'abord : elle dit ce qui manque, contrairement au refus du PDF. */
  protected downloadCertificate(): void {
    const scope = this.requestContext();
    const summary = this.summary();
    if (!scope || !summary) return;
    const { establishmentId, studentId, academicYearId } = scope;
    this.download(this.api.certificateAvailability(establishmentId, studentId, academicYearId).pipe(switchMap(availability => {
      if (availability.available) return this.api.certificate(establishmentId, studentId, academicYearId);
      const missing = availability.unpaidFeeTypes.length ? ` À régler : ${availability.unpaidFeeTypes.join(', ')}.` : '';
      this.detailError.set((CERTIFICATE_CONFLICT_MESSAGES[availability.reason ?? ''] ?? 'Certificat indisponible.') + missing);
      return EMPTY;
    })), `certificat-scolarite-${summary.studentNumber}.pdf`);
  }

  private download(request: Observable<Blob>, fileName: string): void {
    if (this.downloading()) return;
    this.detailError.set(null);
    this.downloading.set(true);
    const version = this.requestVersion;
    request.pipe(finalize(() => this.downloading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { if (version === this.requestVersion) this.files.save(blob, fileName); },
      error: (error: unknown) => { if (version === this.requestVersion) this.detailError.set(apiError(error)); }
    });
  }

  /** Valide la période saisie ; une autre page garde celle du tableau. */
  private checkDates(page: number, from: string, to: string): boolean {
    this.detailError.set(null);
    if (page) return true;
    if (validDateRange(from, to)) { this.range = { from, to }; return true; }
    this.detailError.set('Choisissez une période ordonnée de 366 jours maximum.');
    return false;
  }

  private requestContext(): { establishmentId: string; studentId: string; academicYearId: string } | null {
    const child = this.child();
    const year = this.selectedYearId();
    return child && year ? { establishmentId: child.establishmentId, studentId: child.id, academicYearId: year } : null;
  }

  private fail(error: unknown, version: number): void {
    if (version !== this.requestVersion) return;
    this.detailError.set(apiError(error));
    this.detailLoading.set(false);
  }
}

/** Année en cours, sinon la plus récente. */
function currentYear(years: AcademicYear[]): AcademicYear | undefined {
  const today = new Date().toISOString().slice(0, 10);
  return years.find(year => year.startsOn <= today && today <= year.endsOn) ?? [...years].sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0];
}
