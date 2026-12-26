import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { WorkspaceContextService } from '../shared/workspace-context.service';
import { providePermissionFixture } from '../testing/permission-fixture';
import { permissionInterceptor } from './permission.interceptor';
import { SubscriptionAccessService } from './subscription-access.service';
import { subscriptionInterceptor } from './subscription.interceptor';
import { WorkspaceAccessService } from './workspace-access.service';

describe('SubscriptionAccessService', () => {
  const url = (school: string) => `${environment.apiUrl}/establishments/${school}/subscription`;
  let http: HttpTestingController;
  function setup(permissions = ['can_subscription_read', 'can_role_create']) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(withInterceptors([permissionInterceptor, subscriptionInterceptor])), provideHttpClientTesting(), providePermissionFixture(permissions)] });
    http = TestBed.inject(HttpTestingController);
    open('school');
    const service = TestBed.inject(SubscriptionAccessService);
    TestBed.tick();
    return service;
  }
  const open = (id: string) => TestBed.inject(WorkspaceContextService).current.set({ establishmentId: id, establishmentName: id, academicYearId: null, academicYearName: null });
  const view = { subscription: null, invoices: [], readOnly: false, dueSoon: false };
  afterEach(() => http.verify());

  it('relit l’abonnement au changement d’école et abandonne l’ancienne réponse', () => {
    const service = setup();
    const old = http.expectOne(url('school'));
    open('school-1');
    TestBed.tick();
    expect(old.cancelled).toBeTrue();
    expect(service.current()).toBeNull();
    http.expectOne(url('school-1')).flush(view);
    expect(service.current()).toEqual(view);
  });

  it('ne lit rien sans la permission dans cette école', () => {
    setup([]);
    http.expectNone(url('school'));
    expect(TestBed.inject(SubscriptionAccessService).establishmentId()).toBeNull();
  });

  it('relit l’état sans ajouter d’avis général après un refus en lecture seule', () => {
    const service = setup();
    http.expectOne(url('school')).flush(view);
    TestBed.inject(HttpClient).post(`${environment.apiUrl}/establishments/school/roles`, {}).subscribe({ error: (error: unknown) => expect(error instanceof HttpErrorResponse).toBeTrue() });
    http.expectOne(`${environment.apiUrl}/establishments/school/roles`).flush({ code: 'SUBSCRIPTION_READ_ONLY' }, { status: 403, statusText: 'Forbidden' });
    expect(TestBed.inject(WorkspaceAccessService).notice()).toBeNull();
    http.expectOne(url('school')).flush({ ...view, readOnly: true });
    expect(service.current()?.readOnly).toBeTrue();
  });
});
