import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { catchError, of, Subscription } from 'rxjs';
import { GuardianTimetable } from '../../../models/guardian/guardian-portal.model';
import { GuardianPortalService } from '../../../service/guardian-service/guardian-portal.service';
import { apiError } from '../../../shared/api-error';

/** Semaine de cours de l'enfant, en lecture seule. */
@Component({
  selector: 'app-guardian-timetable',
  imports: [DatePipe],
  templateUrl: './guardian-timetable.component.html',
  styleUrl: './guardian-timetable.component.css'
})
export class GuardianTimetableComponent {
  private readonly api = inject(GuardianPortalService);
  readonly establishmentId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  /** Bornes de l'année : la navigation n'en sort pas. */
  readonly startsOn = input.required<string>();
  readonly endsOn = input.required<string>();
  protected readonly week = signal<GuardianTimetable | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly date = signal<string | undefined>(undefined);
  private readonly attempt = signal(0);

  constructor() {
    effect(onCleanup => {
      this.attempt();
      const scope = [this.establishmentId(), this.studentId(), this.academicYearId()] as const;
      const date = this.date();
      this.loading.set(true);
      this.error.set(null);
      const request: Subscription = this.api.timetable(...scope, date).pipe(
        catchError((error: unknown) => { this.error.set(apiError(error)); return of(null); })
      ).subscribe(week => { this.week.set(week); this.loading.set(false); });
      onCleanup(() => request.unsubscribe());
    });
  }

  protected retry(): void { this.attempt.update(value => value + 1); }

  /** Jour de la semaine voisine, ramené dans l'année ; `null` si elle est entièrement en dehors. */
  protected neighbour(offset: 1 | -1): string | null {
    const week = this.week();
    if (!week) return null;
    const monday = shift(week.startsOn, offset * 7);
    if (monday > this.endsOn() || shift(monday, 6) < this.startsOn()) return null;
    return monday < this.startsOn() ? this.startsOn() : monday;
  }

  protected go(offset: 1 | -1): void {
    const date = this.neighbour(offset);
    if (date) this.date.set(date);
  }

  protected hasLessons(week: GuardianTimetable): boolean { return week.days.some(day => day.lessons.length > 0); }

  protected time(value: string): string { return value.slice(0, 5); }
}

function shift(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
