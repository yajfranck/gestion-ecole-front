import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CampusService } from './campus.service';

describe('CampusService', () => {
  it('respecte les routes, méthodes et paramètres du contrat', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(CampusService); const http = TestBed.inject(HttpTestingController);
    const url = `${environment.apiUrl}/establishments/school/campuses`;
    service.list('school').subscribe(); expect(http.expectOne(url).request.method).toBe('GET');
    service.list('school', true).subscribe(); http.expectOne(`${url}?includeArchived=true`);
    service.summary('school', 'year').subscribe(); http.expectOne(`${url}/summary?academicYearId=year`);
    service.create('school', { code: 'N', name: 'Nord' }).subscribe();
    const created = http.expectOne(url); expect(created.request.method).toBe('POST'); expect(created.request.body).toEqual({ code: 'N', name: 'Nord' });
    service.update('school', 'north', { city: '' }).subscribe();
    const updated = http.expectOne(`${url}/north`); expect(updated.request.method).toBe('PATCH'); expect(updated.request.body).toEqual({ city: '' });
    updated.flush({});
    service.archive('school', 'north').subscribe(); expect(http.expectOne(`${url}/north`).request.method).toBe('DELETE');
    http.verify();
  });
});
