import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { GuardianExam } from '../../../models/exam/exam.model';
import { GuardianExamsComponent } from './guardian-exams.component';

describe('GuardianExamsComponent', () => {
  const url = `${environment.apiUrl}/establishments/s/guardians/me/children/c/school-years/y/exams`;
  const exam: GuardianExam = { id: 'e', type: 'BEPC', name: 'BEPC 2027', registrationDeadline: '2027-01-31', startsOn: null,
    documents: [{ label: 'Acte de naissance', received: true }, { label: 'Photos', received: false }], missingInformation: ['PLACE_OF_BIRTH'],
    candidateNumber: null, center: null, series: null, submittedOn: null, result: 'PENDING', mention: null, fees: [{ currency: 'XAF', billed: 5000, paid: 2000 }] };

  function create() {
    TestBed.configureTestingModule({ imports: [GuardianExamsComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(GuardianExamsComponent);
    for (const [name, value] of [['establishmentId', 's'], ['studentId', 'c'], ['academicYearId', 'y']]) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), root: fixture.nativeElement as HTMLElement };
  }

  it('dit au parent ce qui manque, la date limite et le reste à payer', async () => {
    const { fixture, http, root } = create();
    http.expectOne(url).flush([exam]);
    await fixture.whenStable();
    const lines = [...root.querySelectorAll('li')].map(item => item.textContent!.trim());
    expect(lines).toEqual(['Acte de naissanceReçue', 'PhotosÀ remettre', 'Lieu de naissanceÀ communiquer']);
    expect(root.textContent).toContain('Dossier incomplet');
    expect(root.textContent).toContain('31/01/2027');
    expect(root.textContent).toMatch(/Reste\s+3\s000/);
  });

  it('affiche le résultat et masque les frais sans module Scolarité', async () => {
    const { fixture, http, root } = create();
    http.expectOne(url).flush([{ ...exam, submittedOn: '2027-01-10', result: 'ADMITTED', mention: 'Bien', fees: null }]);
    await fixture.whenStable();
    expect(root.querySelector('.status-badge')!.textContent).toBe('Admis');
    expect(root.textContent).toContain('Bien');
    expect(root.textContent).not.toContain('Frais d’examen');
    expect(root.textContent).not.toContain('Remettez à l’école');
  });

  it('distingue l’absence d’examen d’un refus, et réessaie', async () => {
    const { fixture, http, root } = create();
    http.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(root.querySelector('[role=alert]')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('.state-retry')!.click();
    await fixture.whenStable();
    http.expectOne(url).flush([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('aucun examen officiel');
  });
});
