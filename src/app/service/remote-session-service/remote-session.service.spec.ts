import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { RemoteSessionService } from './remote-session.service';

describe('RemoteSessionService', () => {
  const scope = { establishmentId: 'school', academicYearId: 'year' };
  const base = `${environment.apiUrl}/establishments/school/school-years/year/remote-sessions`;
  let service: RemoteSessionService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RemoteSessionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('n’envoie que les filtres renseignés', () => {
    service.list(scope, { schoolClassId: '' }).subscribe();
    expect(http.expectOne(`${base}?page=0&size=10`).request.params.keys()).toEqual(['page', 'size']);
    service.list(scope, { schoolClassId: 'class', to: '2026-12-24' }, 1).subscribe();
    const filtered = http.expectOne(`${base}?schoolClassId=class&to=2026-12-24&page=1&size=10`).request;
    expect(filtered.params.get('to')).toBe('2026-12-24');
  });

  it('modifie, annule et enregistre la participation', () => {
    service.update(scope, 's1', { replayUrl: 'https://exemple.test/replay' }).subscribe();
    const request = http.expectOne(`${base}/s1`).request;
    expect([request.method, request.body]).toEqual(['PATCH', { replayUrl: 'https://exemple.test/replay' }]);
    service.cancel(scope, 's1').subscribe();
    http.expectOne(`${base}/s1/cancel`);
    service.saveParticipation(scope, 's1', [{ studentId: 'ada', status: 'PRESENT' }]).subscribe();
    const saved = http.expectOne(`${base}/s1/participation`).request;
    expect([saved.method, saved.body]).toEqual(['PUT', { entries: [{ studentId: 'ada', status: 'PRESENT' }] }]);
  });

  it('utilise la route du tuteur pour un enfant', () => {
    service.listForChild(scope, 'ada', { from: '2026-12-24' }).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/establishments/school/guardians/me/children/ada/school-years/year/remote-sessions?from=2026-12-24&page=0&size=10`).request;
    expect([request.method, request.params.get('from')]).toEqual(['GET', '2026-12-24']);
  });
});
