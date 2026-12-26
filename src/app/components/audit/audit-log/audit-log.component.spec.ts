import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { pageOf as basePageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { AuditLogComponent } from './audit-log.component';

const event = { id: 'e1', occurredAt: '2026-10-01T08:00:00Z', establishmentId: 'school', establishmentName: 'École Nord', actor: 'chef@example.org', action: 'STUDENT_UPDATE',
  method: 'PATCH', route: '/api/v1/establishments/{establishmentId}/students/{studentId}', resourceId: 'st-1', status: 403, outcome: 'DENIED', requestId: 'req-1' };

const pageOf = (content: unknown[], page = 0, last = true, timeZone = 'Africa/Douala') => ({ ...basePageOf(content, page, last), timeZone });

describe('AuditLogComponent', () => {
  let http: HttpTestingController;
  const params = new BehaviorSubject(convertToParamMap({ establishmentId: 'school' }));
  function create(global = false, permissions = ['can_audit_event_read'], platform: string[] = []) {
    params.next(convertToParamMap(global ? {} : { establishmentId: 'school' }));
    TestBed.configureTestingModule({ imports: [AuditLogComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      providePermissionFixture(permissions, ['school', 'other'], platform, platform.length > 0),
      { provide: ActivatedRoute, useValue: { snapshot: { data: { global } }, paramMap: params } }] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AuditLogComponent); fixture.detectChanges();
    return fixture;
  }
  const events = (path = '/establishments/school/audit-events') => http.expectOne(request => request.url.endsWith(path));
  afterEach(() => http.verify());

  it('traduit l’opération et le résultat, et garde le détail technique à part', () => {
    const fixture = create();
    events().flush(pageOf([event, { ...event, id: 'e2', actor: null, action: 'LOGIN_FAILED', outcome: 'FAILED' }])); fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map(row => row.textContent!);
    expect(rows[0]).toContain('Modification d’un dossier élève'); expect(rows[0]).toContain('Refusé'); expect(rows[0]).toContain('chef@example.org');
    // L'heure affichée suit le fuseau réglé sur le serveur, comme les filtres de dates.
    expect(rows[0]).toContain('01/10/2026 09:00:00');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('fuseau Africa/Douala');
    expect(rows[1]).toContain('Connexion échouée'); expect(rows[1]).toContain('Non identifié');
    expect((fixture.nativeElement as HTMLElement).querySelector('details')!.open).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Connexion bloquée');
  });

  it('suit le fuseau du serveur, pas celui de l’appareil', () => {
    const fixture = create();
    events().flush(pageOf([event], 0, true, 'Asia/Tokyo')); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('01/10/2026 17:00:00');
  });

  it('applique les filtres à l’envoi, refuse des dates inversées et conserve les filtres entre les pages', () => {
    const fixture = create(); const component = fixture.componentInstance;
    events().flush(pageOf([event], 0, false));
    Object.assign(component['draft'], { from: '2026-10-02', to: '2026-10-01' }); component['apply']();
    expect(component['dateError']()).toContain('précéder');
    Object.assign(component['draft'], { to: '2026-10-31', actor: ' chef ', action: 'STUDENT_UPDATE', outcome: 'DENIED' }); component['apply']();
    const filtered = events(); expect(filtered.request.params.get('actor')).toBe('chef'); expect(filtered.request.params.get('outcome')).toBe('DENIED');
    filtered.flush(pageOf([event], 0, false));
    component['draft'].actor = 'saisie non envoyée'; component['load'](1);
    const next = events(); expect(next.request.params.get('page')).toBe('1'); expect(next.request.params.get('actor')).toBe('chef');
    next.flush(pageOf([], 1)); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucune opération ne correspond');
    component['clear'](); expect(events().request.params.keys().sort()).toEqual(['page', 'size']);
  });

  it('interroge la plateforme avec un filtre par établissement', () => {
    const fixture = create(true, ['can_establishment_read'], ['can_platform_audit_event_read']);
    http.expectOne(request => request.url.endsWith('/establishments')).flush([{ id: 'school', name: 'École Nord' }]);
    events('/admin/audit-events').flush(pageOf([event])); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('École Nord');
    fixture.componentInstance['draft'].establishmentId = 'school'; fixture.componentInstance['apply']();
    expect(events('/admin/audit-events').request.params.get('establishmentId')).toBe('school');
  });

  it('change de journal avec l’établissement, sans garder l’ancien résultat', () => {
    const fixture = create();
    events().flush(pageOf([event])); fixture.detectChanges();
    params.next(convertToParamMap({ establishmentId: 'other' })); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('chef@example.org');
    events('/establishments/other/audit-events').flush(pageOf([]));
  });

  it('n’interroge rien sans permission et propose de réessayer après une erreur', () => {
    expect(create(false, []).nativeElement.textContent).toContain('n’est pas autorisée');
    TestBed.resetTestingModule();
    const fixture = create();
    events().flush({}, { status: 500, statusText: 'Erreur' }); fixture.detectChanges();
    fixture.nativeElement.querySelector('[role="alert"] button').click();
    events().flush(pageOf([]));
  });
});
