import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TechnicalAdminService } from './technical-admin.service';

describe('TechnicalAdminService', () => {
  it('appelle les routes de la plateforme', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(TechnicalAdminService);
    const http = TestBed.inject(HttpTestingController);
    const url = `${environment.apiUrl}/admin/technical-admins`;
    const person = { firstName: 'Awa', lastName: 'Ndiaye', email: 'awa@example.org' };
    const activation = { token: 'jeton', password: 'mot-de-passe-long' };

    for (const [call, method, path, body] of [
      [service.list(), 'GET', '', null],
      [service.invite(person), 'POST', '', person],
      [service.resendInvitation('a'), 'POST', '/a/invitation', null],
      [service.deactivate('a'), 'POST', '/a/deactivation', null],
      [service.reactivate('a'), 'POST', '/a/reactivation', null],
      [service.acceptInvitation(activation), 'POST', '/invitations/accept', activation]
    ] as const) {
      (call as Observable<unknown>).subscribe();
      const request = http.expectOne({ method, url: url + path });
      expect(request.request.body).toEqual(body);
      request.flush(null);
    }
    http.verify();
  });
});
