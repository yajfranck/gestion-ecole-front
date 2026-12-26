import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { StudentImportService } from './student-import.service';

describe('StudentImportService', () => {
  let api: StudentImportService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/establishments/school/school-years/year/student-imports`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(StudentImportService);
    http = TestBed.inject(HttpTestingController);
  });

  it('dépose le fichier en multipart sous la partie « file »', () => {
    const file = new File(['nom_eleve;prenom_eleve'], 'eleves.csv', { type: 'text/csv' });
    api.submit('school', 'year', file).subscribe();

    const request = http.expectOne(base);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect(body instanceof FormData).toBeTrue();
    expect((body.get('file') as File).name).toBe('eleves.csv');
    // Le navigateur ajoute lui-même la frontière multipart : aucun Content-Type forcé.
    expect(request.request.headers.get('Content-Type')).toBeNull();
    request.flush({ id: 'import', status: 'PENDING' });
    http.verify();
  });

  it('suit l’import par son identifiant', () => {
    api.get('school', 'year', 'import').subscribe();

    const request = http.expectOne(`${base}/import`);
    expect(request.request.method).toBe('GET');
    request.flush({ id: 'import', status: 'COMPLETED' });
    http.verify();
  });

  it('n’ajoute le motif d’approbation du report que s’il est renseigné', () => {
    const file = new File(['x'], 'eleves.csv');
    api.submit('school', 'year', file).subscribe();
    expect((http.expectOne(base).request.body as FormData).has('deferralApprovalReason')).toBeFalse();
    api.submit('school', 'year', file, 'Accord de la direction').subscribe();
    expect((http.expectOne(base).request.body as FormData).get('deferralApprovalReason')).toBe('Accord de la direction');
  });
});
