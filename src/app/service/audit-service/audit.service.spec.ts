import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuditService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('n’envoie que les filtres renseignés au journal de l’établissement', () => {
    service.forEstablishment('school', { page: 2, from: '2026-09-01', to: '', actor: ' chef@ecole.test ', action: 'STUDENT_UPDATE', outcome: 'DENIED' }).subscribe();
    const request = http.expectOne(r => r.url === `${environment.apiUrl}/establishments/school/audit-events`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys().sort()).toEqual(['action', 'actor', 'from', 'outcome', 'page', 'size']);
    expect(request.request.params.get('actor')).toBe('chef@ecole.test');
  });

  it('interroge le journal de la plateforme, éventuellement pour une école', () => {
    service.forPlatform({ establishmentId: 'school' }).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/admin/audit-events?page=0&size=10&establishmentId=school`);
    expect(request.request.method).toBe('GET');
  });
});
