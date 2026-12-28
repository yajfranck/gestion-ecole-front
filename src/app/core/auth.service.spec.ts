import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_SESSION_CHANNEL, AUTH_SESSION_STORAGE, AuthService, AuthTokens } from './auth.service';
import { WorkspaceAccessService } from './workspace-access.service';
import { environment } from '../../environments/environment';

describe('AuthService', () => {
  let service: AuthService;
  let httpTesting: HttpTestingController;

  const originalTokens: AuthTokens = {
    accessToken: 'access-old',
    tokenType: 'Bearer',
    expiresIn: 900,
    refreshToken: 'refresh-old',
    refreshExpiresIn: 2592000
  };

  const renewedTokens: AuthTokens = {
    accessToken: 'access-new',
    tokenType: 'Bearer',
    expiresIn: 900,
    refreshToken: 'refresh-new',
    refreshExpiresIn: 2592000
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(), { provide: AUTH_SESSION_STORAGE, useValue: null },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    service = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('stores the tokens returned by login', () => {
    service.login({ login: 'admin', password: 'secret' }).subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/login`).flush(originalTokens);

    expect(service.session()).toEqual(originalTokens);
  });

  it('sends the current and new password to the authenticated password endpoint', () => {
    const requestBody = { currentPassword: 'old-password', newPassword: 'new-password-123' };

    service.changePassword(requestBody).subscribe();
    const request = httpTesting.expectOne(`${environment.apiUrl}/user/me/password`);

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(requestBody);
    request.flush(null);
  });

  it('sends the current refresh token and replaces the full token pair', () => {
    service.login({ login: 'admin', password: 'secret' }).subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/login`).flush(originalTokens);

    service.refreshSession().subscribe();
    const refreshRequest = httpTesting.expectOne(`${environment.apiUrl}/refresh`);

    expect(refreshRequest.request.body).toEqual({ refreshToken: 'refresh-old' });
    refreshRequest.flush(renewedTokens);

    expect(service.session()).toEqual(renewedTokens);
  });

  it('clears the in-memory session when logging out', () => {
    service.login({ login: 'admin', password: 'secret' }).subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/login`).flush(originalTokens);

    service.logout();

    expect(service.session()).toBeNull();
    const request = httpTesting.expectOne(`${environment.apiUrl}/logout`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ refreshToken: 'refresh-old' });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('reste déconnecté lorsque la révocation serveur échoue', () => {
    service.login({ login: 'admin', password: 'secret' }).subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/login`).flush(originalTokens);
    service.logout();
    httpTesting.expectOne(`${environment.apiUrl}/logout`).error(new ProgressEvent('error'));
    expect(service.session()).toBeNull();
  });

  it('n’appelle pas le serveur sans session', () => {
    service.logout();
    httpTesting.expectNone(`${environment.apiUrl}/logout`);
    expect(service.session()).toBeNull();
  });

  it('does not restore a session if logout happens during refresh', () => {
    service.login({ login: 'admin', password: 'secret' }).subscribe();
    httpTesting.expectOne(`${environment.apiUrl}/login`).flush(originalTokens);

    service.refreshSession().subscribe();
    const refreshRequest = httpTesting.expectOne(`${environment.apiUrl}/refresh`);
    service.logout();
    httpTesting.expectOne(`${environment.apiUrl}/logout`).flush(null);
    refreshRequest.flush(renewedTokens);

    expect(service.session()).toBeNull();
  });
});

describe('AuthService, session restaurée sans droits', () => {
  it('rafraîchit une ancienne session et adopte les droits renvoyés par le serveur', () => {
    const tokens: AuthTokens = { accessToken: 'old', tokenType: 'Bearer', expiresIn: 900, refreshToken: 'refresh-old', refreshExpiresIn: 1000 };
    const store = { getItem: () => JSON.stringify({ tokens, refreshUntil: Date.now() + 100000 }), setItem: jasmine.createSpy(), removeItem: jasmine.createSpy() };
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: AUTH_SESSION_STORAGE, useValue: store },
      provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const service = TestBed.inject(AuthService);
    const access = TestBed.inject(WorkspaceAccessService);
    const http = TestBed.inject(HttpTestingController);
    expect(access.has('can_platform_role_read')).toBeFalse();

    let ready = false;
    service.ensureSession().subscribe(value => ready = value);
    http.expectOne(`${environment.apiUrl}/refresh`).flush({ ...tokens, accessToken: 'new', refreshToken: 'refresh-new',
      authorization: { permissions: ['can_platform_role_read'], platformScope: true, platformPermissions: ['can_platform_role_read'], establishmentPermissions: {} } });

    expect(ready).toBeTrue();
    expect(access.hasPlatformPermission('can_platform_role_read')).toBeTrue();
    http.verify();
  });
});

describe('AuthService, session partagée entre onglets', () => {
  const pair = (id: string): AuthTokens => ({ accessToken: `access-${id}`, tokenType: 'Bearer', expiresIn: 900, refreshToken: `refresh-${id}`, refreshExpiresIn: 1000 });
  let service: AuthService;
  let http: HttpTestingController;
  let store: Map<string, string>;
  let channel: { onmessage: ((event: { data: unknown }) => void) | null; postMessage: jasmine.Spy; close: jasmine.Spy } | null;

  function start(withChannel = true): void {
    store = new Map();
    channel = withChannel ? { onmessage: null, postMessage: jasmine.createSpy('postMessage'), close: jasmine.createSpy('close') } : null;
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: AUTH_SESSION_CHANNEL, useValue: channel },
      { provide: AUTH_SESSION_STORAGE, useValue: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key) } }] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    service.login({ login: 'a', password: 'b' }).subscribe();
    http.expectOne(`${environment.apiUrl}/login`).flush(pair('0'));
  }
  const receive = (data: unknown) => channel!.onmessage!({ data });
  const sessionId = () => JSON.parse([...store.values()][0]).sessionId as string;
  afterEach(() => http.verify());

  it('annonce la nouvelle paire après un renouvellement et garde la même connexion', () => {
    start();
    const connection = service.connectionId;
    service.refreshSession().subscribe();
    http.expectOne(`${environment.apiUrl}/refresh`).flush(pair('1'));
    expect(channel!.postMessage).toHaveBeenCalledOnceWith({ type: 'renewed', refreshToken: 'refresh-0', tokens: pair('1') });
    expect(service.connectionId).toBe(connection);
  });

  it('adopte la nouvelle paire seulement avec l’ancien jeton exact', () => {
    start();
    const connection = service.connectionId;
    for (const message of [null, { type: 'renewed', refreshToken: 'refresh-autre', tokens: pair('x') }, { type: 'renewed', refreshToken: 'refresh-0', tokens: { accessToken: 'incomplet' } }]) receive(message);
    expect(service.session()).toEqual(pair('0'));
    receive({ type: 'renewed', refreshToken: 'refresh-0', tokens: pair('1') });
    expect(service.session()).toEqual(pair('1'));
    expect([...store.values()][0]).toContain('refresh-1');
    expect(service.connectionId).toBe(connection);
    expect(channel!.postMessage).not.toHaveBeenCalled();
  });

  it('garde la paire adoptée lorsque son propre renouvellement se termine ensuite', () => {
    start();
    service.refreshSession().subscribe();
    const own = http.expectOne(`${environment.apiUrl}/refresh`);
    receive({ type: 'renewed', refreshToken: 'refresh-0', tokens: pair('1') });
    own.flush(pair('2'));
    expect(service.session()).toEqual(pair('1'));
    expect(channel!.postMessage).not.toHaveBeenCalled();
  });

  it('ne supprime pas une session adoptée si son propre renouvellement est refusé', () => {
    start();
    service.restoring.set(true);
    let ready: boolean | undefined;
    service.ensureSession().subscribe(value => ready = value);
    const own = http.expectOne(`${environment.apiUrl}/refresh`);
    receive({ type: 'renewed', refreshToken: 'refresh-0', tokens: pair('1') });
    own.flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(ready).toBeTrue();
    expect(service.session()).toEqual(pair('1'));
  });

  it('déconnecte les onglets de la même session, sans rediffuser ni rappeler le serveur', () => {
    start();
    receive({ type: 'logout', refreshToken: 'refresh-autre', sessionId: 'autre' });
    receive({ type: 'logout', refreshToken: 'refresh-autre', sessionId: null });
    expect(service.session()).toEqual(pair('0'));
    receive({ type: 'logout', refreshToken: 'refresh-decale', sessionId: sessionId() });
    expect(service.session()).toBeNull();
    expect(store.size).toBe(0);
    expect(channel!.postMessage).not.toHaveBeenCalled();
  });

  it('annonce sa déconnexion avec l’identifiant de la session', () => {
    start();
    const id = sessionId();
    service.logout();
    http.expectOne(`${environment.apiUrl}/logout`).flush(null);
    expect(channel!.postMessage).toHaveBeenCalledOnceWith({ type: 'logout', refreshToken: 'refresh-0', sessionId: id });
  });

  it('fonctionne sans BroadcastChannel', () => {
    start(false);
    service.refreshSession().subscribe();
    http.expectOne(`${environment.apiUrl}/refresh`).flush(pair('1'));
    service.logout();
    http.expectOne(`${environment.apiUrl}/logout`).flush(null);
    expect(service.session()).toBeNull();
  });
});
