import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, HostListener, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Assessment, AssessmentRequest, GradePeriod, GradeScope, ScoreSheet, StudentScore, SubjectCoefficient } from '../../../models/grade/grade.model';
import { GradeService } from '../../../service/grade-service/grade.service';
import { OfflineStore, saveKey, unreachable } from '../../../core/offline-store';
import { OfflineSyncService } from '../../../service/offline-sync-service/offline-sync.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { localDateKey } from '../../../shared/date-range';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { formatGrade, gradeError } from '../../../shared/grade-format';
import { PendingChangesService } from '../../../shared/pending-changes.service';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';

@Component({
  selector: 'app-grade-entry',
  imports: [DatePipe, FormsModule, FormModalComponent, TableActionDirective, TableActionsComponent],
  templateUrl: './grade-entry.component.html'
})
export class GradeEntryComponent {
  private readonly api = inject(GradeService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly toast = inject(ToastService);
  private readonly pending = inject(PendingChangesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly offline = inject(OfflineStore);
  readonly scope = input.required<GradeScope>();
  readonly classId = input.required<string>();
  readonly classroomId = input.required<string>();
  readonly periods = input.required<GradePeriod[]>();
  readonly scale = input.required<number>();
  protected readonly grade = formatGrade;
  protected readonly canWrite = computed(() => this.access.hasPermission('can_grade_write', this.scope().establishmentId));
  protected readonly subjects = signal<SubjectCoefficient[]>([]);
  protected readonly subjectId = signal('');
  protected readonly periodId = signal('');
  protected readonly assessments = signal<Assessment[]>([]);
  protected readonly sheet = signal<ScoreSheet | null>(null);
  protected readonly rows = signal<StudentScore[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  /** Évaluation en cours d'édition ; `null` quand le formulaire est fermé, sans `id` à la création. */
  protected readonly form = signal<(AssessmentRequest & { id?: string }) | null>(null);
  protected readonly entered = computed(() => this.rows().filter(row => row.score !== null || row.absent).length);
  private readonly attempt = signal(0);
  private request?: Subscription;

  constructor() {
    effect(onCleanup => {
      const request = this.api.getCoefficients(this.scope(), this.classId()).subscribe({
        next: subjects => { this.subjects.set(subjects); if (!subjects.some(item => item.subjectId === this.subjectId())) this.subjectId.set(''); },
        error: (error: unknown) => this.error.set(gradeError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
    effect(() => {
      const periods = this.periods();
      const today = localDateKey();
      untracked(() => this.periodId.set((periods.find(item => item.startsOn <= today && today <= item.endsOn) ?? periods[0])?.id ?? ''));
    });
    effect(onCleanup => {
      const [scope, room, period, subject] = [this.scope(), this.classroomId(), this.periodId(), this.subjectId()];
      this.attempt();
      untracked(() => { this.assessments.set([]); this.close(); this.error.set(null); });
      if (!period || !subject) return;
      this.loading.set(true);
      const request = this.api.getAssessments(scope, room, period, subject).pipe(finalize(() => this.loading.set(false))).subscribe({
        next: items => this.assessments.set(items), error: (error: unknown) => this.error.set(gradeError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
    // La feuille porte alors une nouvelle version, exigée par la saisie suivante.
    inject(OfflineSyncService).sent.pipe(takeUntilDestroyed()).subscribe(key => {
      const sheet = this.sheet();
      if (sheet && !this.pending.dirty() && key === saveKey({ kind: 'GRADES', scope: this.scope(), assessmentId: sheet.assessment.id, expectedVersion: 0, scores: [], label: '', savedAt: '' })) this.openSheet(sheet.assessment);
    });
    this.destroyRef.onDestroy(() => { this.pending.dirty.set(false); this.pending.saving.set(false); });
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void { if (this.pending.dirty()) event.preventDefault(); }

  protected choose(target: 'subject' | 'period', value: string, field: HTMLSelectElement): void {
    const signalToSet = target === 'subject' ? this.subjectId : this.periodId;
    if (!this.pending.confirmLeave(() => signalToSet.set(value))) { field.value = signalToSet(); return; }
    signalToSet.set(value);
  }

  protected reload(): void { this.attempt.update(value => value + 1); }

  protected openSheet(assessment: Assessment): void {
    if (!this.pending.confirmLeave(() => this.openSheet(assessment))) return;
    this.request?.unsubscribe();
    this.error.set(null);
    this.loading.set(true);
    this.request = this.api.getScores(this.scope(), assessment.id).pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sheet => this.show(sheet), error: (error: unknown) => this.error.set(gradeError(error))
    });
  }

  protected close(): void {
    this.request?.unsubscribe();
    this.sheet.set(null);
    this.rows.set([]);
    this.pending.dirty.set(false);
  }

  protected askClose(): void { if (this.pending.confirmLeave(() => this.close())) this.close(); }

  protected change(row: StudentScore, change: Partial<StudentScore>): void {
    this.rows.update(rows => rows.map(item => item.studentId === row.studentId ? { ...item, ...change } : item));
    this.pending.dirty.set(true);
  }

  protected invalid(row: StudentScore): boolean {
    const max = this.sheet()?.assessment.maxScore ?? 0;
    return row.score !== null && (row.score < 0 || row.score > max || Math.abs(row.score * 100 - Math.round(row.score * 100)) > 1e-6);
  }

  protected save(): void {
    const sheet = this.sheet();
    if (!sheet || this.saving() || !this.canWrite()) return;
    if (this.rows().some(row => this.invalid(row))) { this.error.set(`Chaque note doit être comprise entre 0 et ${formatGrade(sheet.assessment.maxScore)}, avec deux décimales au plus.`); return; }
    this.saving.set(true);
    this.pending.saving.set(true);
    this.error.set(null);
    // Seules les notes modifiées partent : les autres restent celles du serveur.
    const before = new Map(sheet.scores.map(row => [row.studentId, row]));
    const scores = this.rows().filter(row => { const old = before.get(row.studentId); return !old || old.score !== row.score || old.absent !== row.absent; })
      .map(({ studentId, score, absent }) => ({ studentId, score: absent ? null : score, absent }));
    this.api.saveScores(this.scope(), sheet.assessment.id, { expectedVersion: sheet.assessment.version, scores })
      .pipe(finalize(() => { this.saving.set(false); this.pending.saving.set(false); }), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: saved => {
          this.show(saved);
          this.assessments.update(items => items.map(item => item.id === saved.assessment.id ? saved.assessment : item));
          this.toast.success('Notes enregistrées.');
        },
        error: (error: unknown) => {
          const kept = unreachable(error) && this.offline.add({ kind: 'GRADES', scope: this.scope(), assessmentId: sheet.assessment.id, expectedVersion: sheet.assessment.version, scores, label: `Notes · ${sheet.assessment.title}`, savedAt: new Date().toISOString() });
          if (!kept) { this.error.set(gradeError(error)); return; }
          this.show({ ...sheet, scores: this.rows() });
          this.toast.success('Hors ligne : notes gardées sur cet appareil. Elles partiront au retour du réseau.');
        }
      });
  }

  protected edit(assessment?: Assessment): void {
    const period = this.periods().find(item => item.id === this.periodId());
    const today = localDateKey();
    this.formError.set(null);
    this.form.set(assessment ? { ...assessment } : {
      subjectId: this.subjectId(), periodId: this.periodId(), title: '', maxScore: this.scale(), weight: 1,
      assessedOn: period && (today < period.startsOn || today > period.endsOn) ? period.startsOn : today
    });
  }

  protected submit(): void {
    const form = this.form();
    if (!form || this.saving()) return;
    if (!form.title.trim() || !form.assessedOn || !(form.maxScore > 0) || !(form.weight > 0)) { this.formError.set('Renseignez le titre, la date, la note maximale et le poids.'); return; }
    const request: AssessmentRequest = { subjectId: form.subjectId, periodId: form.periodId, title: form.title.trim(), assessedOn: form.assessedOn, maxScore: form.maxScore, weight: form.weight };
    this.saving.set(true);
    this.formError.set(null);
    (form.id ? this.api.updateAssessment(this.scope(), form.id, request) : this.api.createAssessment(this.scope(), this.classroomId(), request))
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.form.set(null); this.toast.success('Évaluation enregistrée.'); this.reload(); },
        error: (error: unknown) => this.formError.set(gradeError(error))
      });
  }

  protected remove(assessment: Assessment): void {
    this.confirmation.confirm(`Supprimer « ${assessment.title} » et ses ${assessment.recordedScores} note(s) ?`, () => {
      this.api.deleteAssessment(this.scope(), assessment.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.reload(), error: (error: unknown) => this.error.set(gradeError(error))
      });
    });
  }

  private show(sheet: ScoreSheet): void {
    this.sheet.set(sheet);
    this.rows.set(sheet.scores);
    this.pending.dirty.set(false);
  }
}
