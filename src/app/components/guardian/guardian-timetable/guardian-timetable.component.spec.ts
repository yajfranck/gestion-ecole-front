import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { GuardianTimetable } from '../../../models/guardian/guardian-portal.model';
import { GuardianPortalService } from '../../../service/guardian-service/guardian-portal.service';
import { GuardianTimetableComponent } from './guardian-timetable.component';

describe('GuardianTimetableComponent', () => {
  const api = jasmine.createSpyObj('GuardianPortalService', ['timetable']);
  const week: GuardianTimetable = { startsOn: '2026-09-07', endsOn: '2026-09-13', classroomName: '6e A', days: [
    { date: '2026-09-07', withinAcademicYear: true, nonWorkingDay: null, lessons: [{ startTime: '08:00:00', endTime: '09:00:00', subjectName: 'Mathématiques', teacherName: 'Paul Eto', roomCode: 'B2' }] },
    { date: '2026-09-08', withinAcademicYear: true, nonWorkingDay: 'Fête', lessons: [] }
  ] };
  beforeEach(() => {
    api.timetable.calls.reset(); api.timetable.and.returnValue(of(week));
    TestBed.configureTestingModule({ imports: [GuardianTimetableComponent], providers: [provideZonelessChangeDetection(), { provide: GuardianPortalService, useValue: api }] });
  });
  async function create() {
    const fixture = TestBed.createComponent(GuardianTimetableComponent);
    for (const [name, value] of Object.entries({ establishmentId: 'school', studentId: 'child', academicYearId: 'year', startsOn: '2026-09-02', endsOn: '2026-09-20' })) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    return fixture;
  }

  it('affiche les cours et les jours fériés de la semaine en cours', async () => {
    const text = (await create()).nativeElement.textContent;
    expect(api.timetable).toHaveBeenCalledOnceWith('school', 'child', 'year', undefined);
    for (const expected of ['08:00 – 09:00', 'Mathématiques', 'Paul Eto', 'Local B2', 'Fête', '6e A']) expect(text).toContain(expected);
  });

  it('navigue par semaine sans sortir de l’année', async () => {
    const fixture = await create(); const component = fixture.componentInstance;
    expect(component['neighbour'](-1)).toBe('2026-09-02');
    component['go'](1); await fixture.whenStable();
    expect(api.timetable.calls.mostRecent().args).toEqual(['school', 'child', 'year', '2026-09-14']);
    component['week'].set({ ...week, startsOn: '2026-09-14' });
    expect(component['neighbour'](1)).toBeNull();
  });

  it('explique l’absence de salle et permet de réessayer après une erreur', async () => {
    api.timetable.and.returnValue(of({ ...week, classroomName: null, days: [] }));
    expect((await create()).nativeElement.textContent).toContain('pas encore affecté à une salle');
    api.timetable.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = await create(); const calls = api.timetable.calls.count();
    (fixture.nativeElement.querySelector('.state-retry') as HTMLButtonElement).click(); await fixture.whenStable();
    expect(api.timetable.calls.count()).toBe(calls + 1);
  });
});
