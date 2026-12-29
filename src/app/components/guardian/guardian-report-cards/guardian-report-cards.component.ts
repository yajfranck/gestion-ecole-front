import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { GuardianReportCard } from '../../../models/grade/grade.model';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { GuardianPortalService } from '../../../service/guardian-service/guardian-portal.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { ReportCardComponent } from '../../grade/report-card/report-card.component';

/** Bulletins publiés de l'enfant. */
@Component({ selector: 'app-guardian-report-cards', imports: [DatePipe, ReportCardComponent], templateUrl: './guardian-report-cards.component.html' })
export class GuardianReportCardsComponent {
  private readonly api = inject(GuardianPortalService);
  private readonly downloads = inject(FileDownloadService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  protected readonly cards = signal<GuardianReportCard[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal<string | null>(null);
  private readonly attempt = signal(0);

  constructor() {
    effect(onCleanup => {
      this.attempt();
      this.cards.set(null);
      this.error.set(null);
      const request = this.api.reportCards(this.establishmentId(), this.studentId(), this.academicYearId()).subscribe({
        next: cards => this.cards.set(cards), error: (error: unknown) => this.error.set(apiError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected retry(): void { this.attempt.update(value => value + 1); }

  protected download(card: GuardianReportCard): void {
    if (this.downloading()) return;
    this.downloading.set(card.id);
    this.api.reportCardPdf(this.establishmentId(), this.studentId(), this.academicYearId(), card.id).pipe(finalize(() => this.downloading.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pdf => this.downloads.save(pdf, `bulletin-${card.content.studentNumber}-${card.content.scopeName}.pdf`), error: () => this.toast.error('Le bulletin n’a pas pu être téléchargé. Réessayez.')
    });
  }
}
