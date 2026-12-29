import { Component, input } from '@angular/core';
import { ReportCard } from '../../../models/grade/grade.model';
import { formatGrade, formatRank } from '../../../shared/grade-format';

/** Détail d'un bulletin, partagé entre l'école et les parents. */
@Component({ selector: 'app-report-card', templateUrl: './report-card.component.html' })
export class ReportCardComponent {
  readonly card = input.required<ReportCard>();
  protected readonly grade = formatGrade;
  protected readonly rank = formatRank;
  protected periods(line: ReportCard['lines'][number]): string { return line.periods.map(period => `${period.name} : ${formatGrade(period.average)}`).join(' · '); }
}
