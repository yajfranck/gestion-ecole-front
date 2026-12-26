import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WorkspaceContextService } from '../shared/workspace-context.service';
import { providePermissionFixture } from '../testing/permission-fixture';
import { CampusAccessService } from './campus-access.service';
import { LicenseAccessService } from './license-access.service';

describe('CampusAccessService', () => {
  const decision = signal<'allowed' | 'blocked' | 'unknown'>('unknown');
  function create(permissions = ['can_campus_read']) {
    decision.set('unknown');
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      providePermissionFixture(permissions, ['school', 'other']), { provide: LicenseAccessService, useValue: { loading: () => false, decision: () => decision() } }] });
    const service = TestBed.inject(CampusAccessService);
    TestBed.inject(WorkspaceContextService).selectEstablishment({ id: 'school', name: 'École' });
    TestBed.tick();
    return { service, http: TestBed.inject(HttpTestingController) };
  }
  const list = (http: HttpTestingController, school = 'school') => http.expectOne(request => request.url.endsWith(`/${school}/campuses`));

  it('n’interroge rien sans la permission de lecture', () => {
    const { service, http } = create([]);
    http.verify();
    expect(service.available('school')).toBeFalse();
  });

  it('ouvre l’option sur la réponse du serveur, pour ce seul établissement', () => {
    const { service, http } = create();
    expect(service.available('school')).toBeFalse();
    list(http).flush([{ id: 'north', name: 'Nord' }]);
    expect(service.available('school')).toBeTrue();
    expect(service.campuses('school').length).toBe(1);
    expect(service.available('other')).toBeFalse();
    TestBed.inject(WorkspaceContextService).selectEstablishment({ id: 'other', name: 'Autre' });
    TestBed.tick();
    list(http, 'other').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(service.available('other')).toBeFalse();
    expect(service.campuses('school')).toEqual([]);
  });

  it('ferme l’option sans appel lorsque la licence connue ne la contient pas', () => {
    const { service, http } = create();
    list(http).flush([]);
    decision.set('blocked'); TestBed.tick();
    http.verify();
    expect(service.available('school')).toBeFalse();
  });

  it('relit les campus après une modification', () => {
    const { service, http } = create();
    list(http).flush([]);
    service.refresh(); TestBed.tick();
    list(http).flush([{ id: 'north', name: 'Nord' }]);
    expect(service.campuses('school').length).toBe(1);
  });
});
