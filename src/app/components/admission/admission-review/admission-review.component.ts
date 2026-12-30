import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, switchMap } from 'rxjs';
import { COLLECT_FEE_PERMISSION } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ADMISSION_STATUS, AdmissionDetail, AdmissionDocument, AdmissionRequiredFee } from '../../../models/admission/admission.model';
import { GUARDIAN_RELATIONSHIPS } from '../../../models/guardian/guardian.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { invitationNotSent } from '../../../shared/invitation-error';
import { admissionError } from '../../../shared/admission-error';
import { EnrollmentDialogComponent } from '../../enrollment/enrollment-dialog/enrollment-dialog.component';
import { DocumentViewerComponent } from '../../../shared/document-viewer/document-viewer.component';

type Decision = 'accept' | 'invite' | 'changes' | 'reject';

/** Lecture d'un dossier par l'école et décision. */
@Component({
  selector: 'app-admission-review',
  imports: [DatePipe, EnrollmentDialogComponent, DocumentViewerComponent, FormsModule, MoneyPipe, NgTemplateOutlet, RouterLink],
  templateUrl: './admission-review.component.html',
  styleUrl: './admission-review.component.css'
})
export class AdmissionReviewComponent implements OnInit {
  private readonly api = inject(AdmissionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly workspace = inject(WorkspaceContextService);
  private readonly files = inject(FileDownloadService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly requestId = input.required<string>();
  readonly changed = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly detail = signal<AdmissionDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** Pièce ouverte dans la visionneuse. */
  protected readonly viewed = signal<string | null>(null);
  protected readonly openDocument = (id: string) => this.api.download(this.establishmentId(), this.requestId(), id);
  protected readonly decision = signal<Decision | null>(null);
  /** Choix de l'école à l'acceptation : attendre l'encaissement ou inviter tout de suite. */
  protected readonly paymentRequired = signal<boolean | null>(null);
  protected message = '';
  protected readonly labels = ADMISSION_STATUS;
  protected readonly relationships = GUARDIAN_RELATIONSHIPS;
  protected readonly canReview = computed(() => this.access.hasPermission('can_admission_review', this.establishmentId()));
  protected readonly canAccept = computed(() => this.canReview() && this.access.hasPermission('can_student_create', this.establishmentId()));
  protected readonly canReadStudent = computed(() => this.access.hasPermission('can_student_read', this.establishmentId()));
  protected readonly canEnroll = computed(() => this.access.hasPermission('can_enrollment_create', this.establishmentId()));
  protected readonly canCollect = computed(() => this.access.allows(COLLECT_FEE_PERMISSION, this.establishmentId()));
  /** Premier frais réglé, exonéré ou non demandé. */
  protected readonly nothingDue = computed(() => {
    const fees = this.detail()?.requiredFees ?? [];
    return !fees.length || fees.some(fee => fees.filter(item => item.academicYearId === fee.academicYearId).every(item => item.settled));
  });
  /** Une fois le parent rattaché, l'inscription reprend la classe demandée. */
  protected readonly enrollmentYear = computed(() => {
    const [request, context, school] = [this.detail()?.request, this.workspace.current(), this.establishmentId()];
    return request?.status === 'JOINED' && request.studentId && context?.establishmentId === school && context.academicYearId
      && this.canEnroll() ? context.academicYearId : null;
  });
  /** Année du parcours d'inscription ouvert. */
  protected readonly enrolling = signal<string | null>(null);
  protected readonly missing = computed(() => {
    const detail = this.detail();
    return detail?.file.documentTypes.filter(type => type.required && !detail.documents.some(item => item.documentTypeId === type.id)).map(type => type.label) ?? [];
  });

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.error.set(null);
    this.api.find(this.establishmentId(), this.requestId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => this.detail.set(detail),
      error: (error: unknown) => this.error.set(admissionError(error))
    });
  }

  protected download(document: AdmissionDocument): void {
    this.api.download(this.establishmentId(), this.requestId(), document.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => this.files.save(blob, document.fileName),
      error: (error: unknown) => this.toast.error(admissionError(error))
    });
  }

  protected choose(decision: Decision | null): void {
    this.decision.set(decision);
    this.message = '';
    this.paymentRequired.set(null);
    this.error.set(null);
  }

  /** Un message, ou un choix de paiement quand un frais reste dû. */
  protected ready(): boolean {
    const decision = this.decision();
    if (decision === 'accept') return this.nothingDue() || this.paymentRequired() !== null;
    return decision === 'invite' || !!this.message.trim();
  }

  protected confirm(): void {
    const decision = this.decision();
    const message = this.message.trim();
    if (!decision || !this.ready()) return;
    const [school, id] = [this.establishmentId(), this.requestId()];
    if (decision === 'accept') this.run(this.api.accept(school, id, this.paymentRequired() ?? true), detail => detail.request.status === 'INVITED'
      ? 'Fiche élève créée et invitation envoyée au parent.' : 'Fiche élève créée. Le parent est informé du paiement attendu.');
    else if (decision === 'invite') this.invite(false);
    else if (decision === 'changes') this.run(this.api.requestChanges(school, id, message), () => 'Complément demandé au parent.');
    else this.run(this.api.reject(school, id, message), () => 'Demande refusée. Le parent est informé.');
  }

  protected invite(paymentRequired = true): void {
    const [school, id] = [this.establishmentId(), this.requestId()];
    this.run(this.api.sendInvitation(school, id, paymentRequired).pipe(switchMap(() => this.api.find(school, id))), () => 'Invitation envoyée au parent.');
  }

  protected feeLink(fee: AdmissionRequiredFee): string[] {
    return ['/establishments', this.establishmentId(), 'school-years', fee.academicYearId, 'finance'];
  }

  protected closeEnrollment(): void {
    this.enrolling.set(null);
    this.load();
    this.changed.emit();
  }

  private run(call: Observable<AdmissionDetail>, success: (detail: AdmissionDetail) => string): void {
    if (this.busy()) return;
    this.setBusy(true);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => {
        this.setBusy(false);
        this.detail.set(detail);
        this.decision.set(null);
        this.toast.success(success(detail));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.setBusy(false);
        if (invitationNotSent(error)) { this.decision.set(null); this.load(); this.changed.emit(); this.toast.warning(admissionError(error)); }
        else this.error.set(admissionError(error));
      }
    });
  }

  private setBusy(value: boolean): void { this.busy.set(value); this.busyChange.emit(value); }
}
