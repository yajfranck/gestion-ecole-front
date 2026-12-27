import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ADMISSION_STATUS, AdmissionDetail, AdmissionDocument } from '../../../models/admission/admission.model';
import { GUARDIAN_RELATIONSHIPS } from '../../../models/guardian/guardian.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { admissionError } from '../../../shared/admission-error';

/** Lecture d'un dossier par l'école et décision. */
@Component({
  selector: 'app-admission-review',
  imports: [DatePipe, FormsModule, RouterLink],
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
  protected readonly decision = signal<'accept' | 'changes' | 'reject' | null>(null);
  protected message = '';
  protected readonly labels = ADMISSION_STATUS;
  protected readonly relationships = GUARDIAN_RELATIONSHIPS;
  protected readonly canReview = computed(() => this.access.hasPermission('can_admission_review', this.establishmentId()));
  protected readonly canAccept = computed(() => this.canReview() && this.access.hasPermission('can_student_create', this.establishmentId()));
  protected readonly canReadStudent = computed(() => this.access.hasPermission('can_student_read', this.establishmentId()));
  /** L'inscription exige un tuteur rattaché : elle suit l'acceptation de l'invitation. */
  protected readonly enrollmentLink = computed(() => {
    const [request, context, school] = [this.detail()?.request, this.workspace.current(), this.establishmentId()];
    return request?.status === 'JOINED' && request.studentId && context?.establishmentId === school && context.academicYearId
      && this.access.hasPermission('can_enrollment_create', school) ? ['/establishments', school, 'school-years', context.academicYearId, 'enrollments'] : null;
  });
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

  protected choose(decision: 'accept' | 'changes' | 'reject' | null): void {
    this.decision.set(decision);
    this.message = '';
    this.error.set(null);
  }

  protected confirm(): void {
    const decision = this.decision();
    const message = this.message.trim();
    if (!decision || (decision !== 'accept' && !message)) return;
    const [school, id] = [this.establishmentId(), this.requestId()];
    if (decision === 'accept') this.run(this.api.accept(school, id), 'Fiche élève créée et invitation envoyée au parent.');
    else if (decision === 'changes') this.run(this.api.requestChanges(school, id, message), 'Complément demandé au parent.');
    else this.run(this.api.reject(school, id, message), 'Demande refusée. Le parent est informé.');
  }

  protected resend(): void { this.run(this.api.resendInvitation(this.establishmentId(), this.requestId()), 'Invitation renvoyée.'); }

  private run(call: Observable<AdmissionDetail | void>, success: string): void {
    if (this.busy()) return;
    this.setBusy(true);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => {
        this.setBusy(false);
        if (detail) this.detail.set(detail);
        this.decision.set(null);
        this.toast.success(success);
        this.changed.emit();
      },
      error: (error: unknown) => { this.setBusy(false); this.error.set(admissionError(error)); }
    });
  }

  private setBusy(value: boolean): void { this.busy.set(value); this.busyChange.emit(value); }
}
