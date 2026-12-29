import { Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { GradeMention, GradeScope, GradeTerm, GradingSettings, SubjectCoefficient } from '../../../models/grade/grade.model';
import { GradeService } from '../../../service/grade-service/grade.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { gradeError } from '../../../shared/grade-format';

@Component({ selector: 'app-grade-settings', imports: [FormsModule], templateUrl: './grade-settings.component.html' })
export class GradeSettingsComponent {
  private readonly api = inject(GradeService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly scope = input.required<GradeScope>();
  readonly classId = input.required<string>();
  readonly settings = input.required<GradingSettings>();
  readonly saved = output<GradingSettings>();
  protected scale = 20;
  protected passingAverage = 10;
  protected readonly mentions = signal<GradeMention[]>([]);
  protected readonly terms = signal<GradeTerm[]>([]);
  protected readonly coefficients = signal<SubjectCoefficient[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly coefficientError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const settings = this.settings();
      untracked(() => {
        this.scale = settings.scale;
        this.passingAverage = settings.passingAverage;
        this.mentions.set(settings.mentions.map(item => ({ ...item })));
        this.terms.set(settings.terms.map(term => ({ ...term, periods: term.periods.map(period => ({ ...period })) })));
      });
    });
    effect(onCleanup => {
      const classId = this.classId();
      const scope = this.scope();
      untracked(() => { this.coefficients.set([]); this.coefficientError.set(null); });
      if (!classId) return;
      const request = this.api.getCoefficients(scope, classId).subscribe({
        next: items => this.coefficients.set(items.map(item => ({ ...item, coefficient: item.coefficient ?? 1 }))),
        error: (error: unknown) => this.coefficientError.set(gradeError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected addMention(): void { this.mentions.update(items => [...items, { minimum: 0, label: '' }]); }
  protected removeMention(index: number): void { this.mentions.update(items => items.filter((_, position) => position !== index)); }
  protected addTerm(): void { this.terms.update(items => [...items, { id: null, name: `Trimestre ${items.length + 1}`, periods: [] }]); }
  protected removeTerm(index: number): void { this.terms.update(items => items.filter((_, position) => position !== index)); }

  protected weight(term: GradeTerm, periodId: string): number | null { return term.periods.find(item => item.periodId === periodId)?.weight ?? null; }

  /** Une période n'appartient qu'à un seul trimestre : la choisir ici la retire des autres. */
  protected setWeight(index: number, periodId: string, weight: number | null): void {
    this.terms.update(items => items.map((term, position) => {
      const others = term.periods.filter(item => item.periodId !== periodId);
      return { ...term, periods: position === index && weight !== null ? [...others, { periodId, weight }] : others };
    }));
  }

  protected save(): void {
    if (this.busy()) return;
    if (!(this.scale > 0) || this.mentions().some(item => !item.label.trim()) || this.terms().some(term => !term.name.trim() || !term.periods.length)) {
      this.error.set('Renseignez le barème, le nom de chaque mention, et au moins une période par trimestre.'); return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.saveSettings(this.scope(), { scale: this.scale, passingAverage: this.passingAverage, mentions: this.mentions(), terms: this.terms() })
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: settings => { this.saved.emit(settings); this.toast.success('Règles de notation enregistrées.'); },
        error: (error: unknown) => this.error.set(gradeError(error))
      });
  }

  protected saveCoefficients(): void {
    if (this.busy()) return;
    if (this.coefficients().some(item => !(Number(item.coefficient) > 0))) { this.coefficientError.set('Chaque coefficient doit être supérieur à 0.'); return; }
    this.busy.set(true);
    this.coefficientError.set(null);
    this.api.saveCoefficients(this.scope(), this.classId(), this.coefficients().map(({ subjectId, coefficient }) => ({ subjectId, coefficient: coefficient! })))
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: items => { this.coefficients.set(items); this.toast.success('Coefficients enregistrés.'); },
        error: (error: unknown) => this.coefficientError.set(gradeError(error))
      });
  }
}
