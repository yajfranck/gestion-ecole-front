import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { withPermissionChecks } from '../../../testing/permission-fixture';
import { GradeEntryComponent } from './grade-entry.component';

describe('GradeEntryComponent', () => {
  const url = `${environment.apiUrl}/establishments/s/school-years/y/grades`;
  const assessment = { id: 'a', classroomId: 'r', subjectId: 'm', periodId: 'p', title: 'Devoir 1', assessedOn: '2026-10-01', maxScore: 20, weight: 1, version: 3, recordedScores: 1 };
  const student = (id: string, score: number | null) => ({ studentId: id, studentNumber: id, firstName: 'Awa', lastName: `NGO ${id}`, score, absent: false });

  async function open() {
    TestBed.configureTestingModule({ imports: [GradeEntryComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      { provide: WorkspaceAccessService, useValue: withPermissionChecks({ hasPermission: () => true }) }] });
    const fixture = TestBed.createComponent(GradeEntryComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('scope', { establishmentId: 's', academicYearId: 'y' });
    fixture.componentRef.setInput('classId', 'c');
    fixture.componentRef.setInput('classroomId', 'r');
    fixture.componentRef.setInput('periods', [{ id: 'p', name: 'Séquence 1', startsOn: '2026-09-01', endsOn: '2026-10-15' }]);
    fixture.componentRef.setInput('scale', 20);
    fixture.detectChanges();
    http.expectOne(`${url}/classes/c/coefficients`).flush([{ subjectId: 'm', subjectName: 'Maths', coefficient: 4 }]);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const subject = root.querySelector<HTMLSelectElement>('[name=gradeSubject]')!;
    subject.value = 'm';
    subject.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    http.expectOne(request => request.url === `${url}/classrooms/r/assessments`).flush([assessment]);
    (fixture.componentInstance as unknown as { openSheet(value: unknown): void }).openSheet(assessment);
    http.expectOne(`${url}/assessments/a/scores`).flush({ assessment, scores: [student('1', 12), student('2', null)] });
    await fixture.whenStable();
    const type = async (id: string, value: string) => { const field = root.querySelector<HTMLInputElement>(`[aria-label="Note de NGO ${id} Awa"]`)!; field.value = value; field.dispatchEvent(new Event('input')); await fixture.whenStable(); };
    const save = async () => { root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit')); await fixture.whenStable(); };
    return { fixture, http, root, type, save };
  }

  it('n’envoie que les notes modifiées, avec la version affichée', async () => {
    const { http, type, save } = await open();
    await type('2', '15.5');
    await save();
    const request = http.expectOne(`${url}/assessments/a/scores`);
    expect(request.request.body).toEqual({ expectedVersion: 3, scores: [{ studentId: '2', score: 15.5, absent: false }] });
  });

  it('refuse une note hors barème et garde la saisie après un conflit', async () => {
    const { fixture, http, root, type, save } = await open();
    await type('2', '21');
    await save();
    http.expectNone(`${url}/assessments/a/scores`);
    expect(root.textContent).toContain('entre 0 et 20');
    await type('2', '14');
    await save();
    http.expectOne(`${url}/assessments/a/scores`).flush({ code: 'SCORES_CHANGED' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(root.textContent).toContain('modifiées par une autre personne');
    expect(root.querySelector<HTMLInputElement>('[aria-label="Note de NGO 2 Awa"]')!.value).toBe('14');
  });
});
