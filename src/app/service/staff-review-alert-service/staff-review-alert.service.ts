import { HttpContext } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { SILENT_FORBIDDEN } from '../../core/permission.interceptor';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { WorkspaceContextService } from '../../shared/workspace-context.service';
import { AbsenceJustificationService } from '../absence-justification-service/absence-justification.service';
import { AdmissionService } from '../admission-service/admission.service';

/** Dossiers des familles qui attendent l'école ouverte : admissions reçues et absences à justifier. */
@Injectable({ providedIn: 'root' })
export class StaffReviewAlertService {
  private readonly admissionApi = inject(AdmissionService);
  private readonly justificationApi = inject(AbsenceJustificationService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(WorkspaceContextService);

  readonly school = computed(() => this.context.current()?.establishmentId ?? null);
  readonly year = computed(() => this.context.current()?.academicYearId ?? null);
  readonly admissions = signal(0);
  readonly justifications = signal(0);
  private readonly canReadAdmissions = computed(() => { const school = this.school(); return !!school && this.access.hasPermission('can_admission_read', school); });
  private readonly canReviewAbsences = computed(() => { const school = this.school(); return !!school && this.access.hasPermission('can_attendance_write', school); });
  private requests = new Subscription();

  constructor() {
    effect(() => {
      this.school(); this.year(); this.canReadAdmissions(); this.canReviewAbsences();
      untracked(() => { this.admissions.set(0); this.justifications.set(0); this.refresh(); });
    });
  }

  /** Accessoire : en cas d'échec, la dernière valeur connue reste affichée. */
  refresh(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    const [school, year] = [this.school(), this.year()];
    if (!school) return;
    const context = new HttpContext().set(SILENT_FORBIDDEN, true);
    if (this.canReadAdmissions())
      this.requests.add(this.admissionApi.list(school, 'SUBMITTED', '', 0, context).subscribe({ next: page => this.admissions.set(page.totalElements), error: () => undefined }));
    if (year && this.canReviewAbsences())
      this.requests.add(this.justificationApi.search(school, year, 'PENDING', 0, context).subscribe({ next: page => this.justifications.set(page.totalElements), error: () => undefined }));
  }
}
