import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, Observable } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ClassResults, GradeScope, GradingSettings, ReportCard } from '../../../models/grade/grade.model';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { GradeService } from '../../../service/grade-service/grade.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { formatGrade, formatRank, gradeError } from '../../../shared/grade-format';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { ReportCardComponent } from '../report-card/report-card.component';

@Component({
  selector: 'app-grade-results',
  imports: [DialogComponent, FormsModule, ReportCardComponent, TableActionDirective, TableActionsComponent],
  templateUrl: './grade-results.component.html'
})
export class GradeResultsComponent {
  private readonly api = inject(GradeService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly toast = inject(ToastService);
  private readonly downloads = inject(FileDownloadService);
  private readonly destroyRef = inject(DestroyRef);
  readonly scope = input.required<GradeScope>();
  readonly classroomId = input.required<string>();
  readonly settings = input.required<GradingSettings>();
  protected readonly decisions = ['Tableau d’honneur', 'Encouragements', 'Félicitations', 'Avertissement travail', 'Blâme travail', 'Admis en classe supérieure', 'Redouble', 'Exclu'];
  protected readonly grade = formatGrade;
  protected readonly rank = formatRank;
  protected readonly canPublish = computed(() => this.access.hasPermission('can_grade_publish', this.scope().establishmentId));
  protected readonly options = computed(() => [...this.settings().periods.map(({ id, name }) => ({ id, name })), ...this.settings().terms.map(({ id, name }) => ({ id: id!, name }))]);
  protected readonly scopeId = signal('');
  protected readonly results = signal<ClassResults | null>(null);
  protected readonly opened = signal<ReportCard | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected appreciation = '';
  protected decision = '';
  private readonly attempt = signal(0);

  /** Classement d'abord, puis les élèves sans moyenne. */
  protected readonly cards = computed(() => [...(this.results()?.cards ?? [])].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.lastName.localeCompare(b.lastName)));

  constructor() {
    effect(() => { const options = this.options(); untracked(() => { if (!options.some(item => item.id === this.scopeId())) this.scopeId.set(options[0]?.id ?? ''); }); });
    effect(onCleanup => {
      const [scope, room, id] = [this.scope(), this.classroomId(), this.scopeId()];
      this.attempt();
      untracked(() => { this.results.set(null); this.opened.set(null); this.error.set(null); });
      if (!id) return;
      this.busy.set(true);
      const request = this.api.getResults(scope, room, id).pipe(finalize(() => this.busy.set(false))).subscribe({
        next: results => this.results.set(results), error: (error: unknown) => this.error.set(gradeError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected reload(): void { this.attempt.update(value => value + 1); }

  protected open(card: ReportCard): void {
    this.appreciation = card.appreciation ?? '';
    this.decision = card.decision ?? '';
    this.error.set(null);
    this.opened.set(card);
  }

  protected saveCouncil(card: ReportCard): void {
    this.apply(this.api.saveCouncil(this.scope(), this.classroomId(), this.scopeId(), [{ studentId: card.studentId, appreciation: this.appreciation.trim() || null, decision: this.decision.trim() || null }]),
      'Appréciation enregistrée.');
  }

  protected publish(): void {
    const missing = this.cards().filter(card => card.average === null).length;
    this.confirmation.confirm(`Publier les bulletins de cette salle ? Les parents pourront les consulter et les notes seront verrouillées.${missing ? ` ${missing} élève(s) n’ont aucune moyenne.` : ''}`,
      () => this.apply(this.api.publish(this.scope(), this.classroomId(), this.scopeId()), 'Bulletins publiés.'));
  }

  protected withdraw(): void {
    this.confirmation.confirm('Retirer ces bulletins ? Les parents ne les verront plus et les notes redeviendront modifiables.',
      () => this.apply(this.api.withdraw(this.scope(), this.classroomId(), this.scopeId()), 'Publication retirée.'));
  }

  protected download(card: ReportCard): void {
    this.busy.set(true);
    this.api.reportCard(this.scope(), this.classroomId(), this.scopeId(), card.studentId).pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pdf => this.downloads.save(pdf, `bulletin-${card.studentNumber}-${card.scopeName}.pdf`), error: () => this.toast.error('Le bulletin n’a pas pu être téléchargé. Réessayez.')
    });
  }

  private apply(request: Observable<ClassResults>, message: string): void {
    if (this.busy() || !this.canPublish()) return;
    this.busy.set(true);
    this.error.set(null);
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: results => { this.results.set(results); this.opened.set(null); this.toast.success(message); },
      error: (error: unknown) => this.error.set(gradeError(error))
    });
  }
}
