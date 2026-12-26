import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AnnouncementRequest } from '../../models/communication/announcement.model';
import { AnnouncementService } from './announcement.service';

describe('AnnouncementService', () => {
  const base = `${environment.apiUrl}/establishments/school/announcements`;
  let service: AnnouncementService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AnnouncementService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('filtre et pagine les annonces de l’école', () => {
    service.list('school', '', 0).subscribe();
    expect(http.expectOne(request => request.url === base).request.params.has('status')).toBeFalse();
    service.list('school', 'DRAFT', 2).subscribe();
    http.expectOne(`${base}?status=DRAFT&page=2&size=10`);
  });

  it('crée, modifie, publie et archive', () => {
    const body: AnnouncementRequest = { title: 'Réunion', body: 'Samedi', audience: 'GUARDIANS', academicYearId: 'year', schoolClassIds: ['class'], expiresAt: null };
    service.save('school', body).subscribe();
    const created = http.expectOne(base).request;
    expect([created.method, created.body]).toEqual(['POST', body]);
    service.save('school', body, 'a1').subscribe();
    expect(http.expectOne(`${base}/a1`).request.method).toBe('PATCH');
    service.transition('school', 'a1', 'publish').subscribe();
    expect(http.expectOne(`${base}/a1/publish`).request.method).toBe('POST');
    service.transition('school', 'a1', 'archive').subscribe();
    http.expectOne(`${base}/a1/archive`);
  });

  it('lit les annonces reçues et les marque comme lues', () => {
    service.received(true, 1).subscribe();
    http.expectOne(`${environment.apiUrl}/me/announcements?unreadOnly=true&page=1&size=10`);
    service.markRead('a1').subscribe();
    expect(http.expectOne(`${environment.apiUrl}/me/announcements/a1/read`).request.method).toBe('POST');
  });
});
