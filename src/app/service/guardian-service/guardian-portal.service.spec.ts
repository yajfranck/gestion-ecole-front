import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { environment } from '../../../environments/environment';
import { GuardianPortalService } from './guardian-portal.service';
import { validDateRange } from '../../shared/date-range';

describe('GuardianPortalService', () => {
  let service: GuardianPortalService;
  let http: HttpTestingController;
  const root = `${environment.apiUrl}/establishments/school/guardians/me/children/child`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GuardianPortalService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('charge la synthèse avec l’année demandée', () => {
    service.summary('school', 'child', 'year').subscribe();
    const request = http.expectOne(`${root}/school-years/year/summary`);
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it('utilise les historiques filtrés propres au parent', () => {
    const range = { from: '2026-01-01', to: '2026-02-01' };
    service.payments('school', 'child', 'year', 'charge', range).subscribe();
    http.expectOne(`${root}/school-years/year/tuition-fees/charge/payments/search?from=2026-01-01&to=2026-02-01&page=0&size=10`).flush({ content: [] });
    service.attendance('school', 'child', 'year', range, 1).subscribe();
    http.expectOne(`${root}/school-years/year/attendance/search?from=2026-01-01&to=2026-02-01&page=1&size=10`).flush({ content: [] });
  });

  it('demande l’emploi du temps, le reçu et le certificat de l’enfant', () => {
    service.timetable('school', 'child', 'year').subscribe();
    http.expectOne(`${root}/school-years/year/timetable`).flush({});
    service.timetable('school', 'child', 'year', '2026-10-05').subscribe();
    http.expectOne(`${root}/school-years/year/timetable?date=2026-10-05`).flush({});
    service.certificateAvailability('school', 'child', 'year').subscribe();
    http.expectOne(`${root}/school-years/year/enrollment-certificate`).flush({});
    service.receipt('school', 'child', 'year', 'payment').subscribe();
    expect(http.expectOne(`${root}/school-years/year/payments/payment/receipt/pdf`).request.responseType).toBe('blob');
    service.certificate('school', 'child', 'year').subscribe();
    expect(http.expectOne(`${root}/school-years/year/enrollment-certificate/pdf`).request.responseType).toBe('blob');
  });

  it('respecte une période inclusive de 366 jours maximum', () => {
    expect(validDateRange('2024-01-01', '2024-12-31')).toBeTrue();
    expect(validDateRange('2024-01-01', '2025-01-01')).toBeFalse();
    expect(validDateRange('2026-02-02', '2026-02-01')).toBeFalse();
    expect(validDateRange('', '')).toBeFalse();
  });

  it('réunit les paiements de plusieurs périodes, du plus récent au plus ancien', () => {
    let ids: string[] = [];
    service.allPayments('school', 'child', 'year', 'charge', { from: '2025-09-01', to: '2027-06-30' }).subscribe(items => ids = items.map(item => item.id));
    const url = `${root}/school-years/year/tuition-fees/charge/payments`;
    http.expectOne(`${url}?from=2025-09-01&to=2026-09-01`).flush([{ id: 'preinscription', receivedAt: '2026-06-01T08:00:00Z' }]);
    http.expectOne(`${url}?from=2026-09-02&to=2027-06-30`).flush([{ id: 'octobre', receivedAt: '2026-10-01T08:00:00Z' }, { id: 'janvier', receivedAt: '2027-01-01T08:00:00Z' }]);
    expect(ids).toEqual(['janvier', 'octobre', 'preinscription']);
  });
});
