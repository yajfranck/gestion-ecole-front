import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { EXAM_RESULTS, EXAM_TYPES, GuardianExam, MissingExamInformation } from '../../../models/exam/exam.model';
import { GuardianPortalService } from '../../../service/guardian-service/guardian-portal.service';
import { apiError } from '../../../shared/api-error';
import { MoneyPipe } from '../../../shared/money/money.pipe';

const INFORMATION_LABELS: Record<MissingExamInformation, string> = { DATE_OF_BIRTH: 'Date de naissance', PLACE_OF_BIRTH: 'Lieu de naissance', GENDER: 'Sexe' };
const RESULT_TONES = { PENDING: 'status-neutral', ADMITTED: 'status-success', FAILED: 'status-danger', ABSENT: 'status-warning' };

/** Dossiers d'examen officiel de l'enfant, en lecture seule : l'école les complète. */
@Component({ selector: 'app-guardian-exams', imports: [DatePipe, MoneyPipe], templateUrl: './guardian-exams.component.html' })
export class GuardianExamsComponent {
  private readonly api = inject(GuardianPortalService);
  readonly establishmentId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  protected readonly exams = signal<GuardianExam[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly informationLabels = INFORMATION_LABELS;
  private readonly attempt = signal(0);

  constructor() {
    effect(onCleanup => {
      this.attempt();
      this.exams.set(null);
      this.error.set(null);
      const request = this.api.exams(this.establishmentId(), this.studentId(), this.academicYearId()).subscribe({
        next: exams => this.exams.set(exams), error: (error: unknown) => this.error.set(apiError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected retry(): void { this.attempt.update(value => value + 1); }
  protected typeLabel(exam: GuardianExam): string { return EXAM_TYPES.find(item => item.code === exam.type)?.label ?? exam.type; }
  protected incomplete(exam: GuardianExam): boolean { return exam.missingInformation.length > 0 || exam.documents.some(item => !item.received); }

  /** Le résultat prime, puis le dépôt, puis ce qui manque. */
  protected status(exam: GuardianExam): { label: string; tone: string } {
    if (exam.result !== 'PENDING') return { label: EXAM_RESULTS.find(item => item.code === exam.result)!.label, tone: RESULT_TONES[exam.result] };
    if (exam.submittedOn) return { label: 'Dossier déposé', tone: 'status-success' };
    return this.incomplete(exam) ? { label: 'Dossier incomplet', tone: 'status-warning' } : { label: 'Dossier complet', tone: 'status-success' };
  }
}
