import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { GuardianReportCardsComponent } from './guardian-report-cards.component';

describe('GuardianReportCardsComponent', () => {
  const url = `${environment.apiUrl}/establishments/s/guardians/me/children/c/school-years/y/report-cards`;
  const content = { studentId: 'c', studentNumber: 'E1', firstName: 'Awa', lastName: 'NGO', scopeName: 'Trimestre 1', scale: 20, passingAverage: 10, average: 12.5, rank: 1, rankedCount: 30, mention: 'Assez bien', classAverage: 10, lowestAverage: 4, highestAverage: 12.5, justifiedAbsences: 0, unjustifiedAbsences: 2, appreciation: 'Bon travail', decision: null,
    lines: [{ subjectId: 'm', subject: 'Maths', teacher: null, coefficient: 4, periods: [], average: 12.5, points: 50, rank: 1, classAverage: 10, lowest: 4, highest: 12.5, mention: 'Assez bien' }] };

  function create() {
    TestBed.configureTestingModule({ imports: [GuardianReportCardsComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(GuardianReportCardsComponent);
    for (const [name, value] of [['establishmentId', 's'], ['studentId', 'c'], ['academicYearId', 'y']]) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), root: fixture.nativeElement as HTMLElement };
  }

  it('affiche la moyenne et télécharge le PDF', async () => {
    const { fixture, http, root } = create();
    http.expectOne(url).flush([{ id: 'b', publishedAt: '2026-12-01T10:00:00Z', content }]);
    await fixture.whenStable();
    expect(root.textContent).toContain('12,5');
    expect(root.textContent).toContain('1er sur 30');
    const save = spyOn(TestBed.inject(FileDownloadService), 'save');
    root.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne(`${url}/b/pdf`).flush(new Blob(['pdf']));
    expect(save).toHaveBeenCalled();
  });

  it('distingue l’absence de bulletin d’un refus', async () => {
    const { fixture, http, root } = create();
    http.expectOne(url).flush([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('Aucun bulletin');
    fixture.componentRef.setInput('studentId', 'autre');
    fixture.detectChanges();
    http.expectOne(url.replace('/c/', '/autre/')).flush({}, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(root.querySelector('[role=alert]')).not.toBeNull();
  });
});
