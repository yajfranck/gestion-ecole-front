import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { LicenseAccessService } from '../../../core/license-access.service';
import { RemoteSession } from '../../../models/remote-session/remote-session.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { localDateKey } from '../../../shared/date-range';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { remoteSessionFixture } from '../../../testing/remote-session-fixture';
import { RemoteSessionListComponent } from './remote-session-list.component';

describe('RemoteSessionListComponent', () => {
  const api = jasmine.createSpyObj('RemoteSessionService', ['list', 'cancel', 'update']);
  const license = { canUse: jasmine.createSpy('canUse') };
  const confirmation = { confirm: jasmine.createSpy('confirm') };
  const scope = { establishmentId: 'school', academicYearId: 'year' };
  const all = ['can_remote_session_read', 'can_remote_session_create', 'can_remote_session_update', 'can_remote_session_cancel', 'can_school_class_read', 'can_subject_read', 'can_class_subject_read'];

  async function create(sessions: RemoteSession[] = [remoteSessionFixture()], permissions = all, licensed = true) {
    for (const spy of [api.list, api.cancel, api.update, confirmation.confirm]) spy.calls.reset();
    api.list.and.returnValue(of(pageOf(sessions)));
    api.cancel.and.returnValue(of(remoteSessionFixture()));
    api.update.and.returnValue(of(remoteSessionFixture()));
    license.canUse.and.callFake((permission: string) => licensed && permissions.includes(permission));
    TestBed.configureTestingModule({ imports: [RemoteSessionListComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap(scope)) } }, { provide: RemoteSessionService, useValue: api },
      { provide: LicenseAccessService, useValue: license }, { provide: ConfirmationDialogService, useValue: confirmation },
      { provide: AcademicYearService, useValue: { getClasses: () => of([{ id: 'c6', name: '6e', enabled: true }]) } }] });
    TestBed.inject(WorkspaceContextService).academicYear.set({ id: 'year', establishmentId: 'school', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true });
    const fixture = TestBed.createComponent(RemoteSessionListComponent);
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }
  const link = (root: HTMLElement, label: string) => [...root.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')].find(item => item.textContent?.trim() === label);

  it('ouvre le lien externe sans transmettre la page d’origine', async () => {
    const { root } = await create();
    expect(link(root, 'Rejoindre')?.href).toBe('https://visio.exemple.test/salle');
    expect(link(root, 'Rejoindre')?.rel).toBe('noopener noreferrer');
  });

  it('ne propose jamais un lien non https, annulé ou terminé', async () => {
    const { root } = await create([remoteSessionFixture({ meetingUrl: 'javascript:alert(1)' }), remoteSessionFixture({ id: 's2', status: 'CANCELLED' }), remoteSessionFixture({ id: 's3', phase: 'PAST', replayUrl: 'http://exemple.test' })]);
    expect(root.querySelector('a[target="_blank"]')).toBeNull();
    expect(root.textContent).toContain('Annulée');
  });

  it('sépare les séances passées et filtre par classe', async () => {
    const { component } = await create();
    const today = localDateKey();
    expect(api.list.calls.mostRecent().args[1]).toEqual({ schoolClassId: '', from: today });
    component['selectClass']('c6'); component['select'](true);
    const filter = api.list.calls.mostRecent().args[1];
    expect(filter.schoolClassId).toBe('c6');
    expect(filter.from).toBeUndefined();
    expect(filter.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(filter.to < today).toBeTrue();
  });

  it('conserve l’ordre du serveur', async () => {
    const { root } = await create([remoteSessionFixture({ id: 'loin', title: 'Lointaine', startsAt: '2027-03-01T09:00:00Z' }), remoteSessionFixture({ id: 'proche', title: 'Prochaine', startsAt: '2027-01-10T09:00:00Z' })]);
    expect([...root.querySelectorAll('li p:first-child')].map(item => item.textContent)).toEqual(['Lointaine', 'Prochaine']);
  });

  it('retire un enregistrement déjà publié avec un texte vide', async () => {
    const { component } = await create();
    component['openReplay'](remoteSessionFixture({ phase: 'PAST', replayUrl: 'https://exemple.test/r' }));
    component['replayUrl'] = ''; component['saveReplay']();
    expect(api.update.calls.mostRecent().args.slice(1)).toEqual(['s1', { replayUrl: '' }]);
  });

  it('annule après confirmation puis recharge', async () => {
    const { component } = await create();
    component['cancel'](remoteSessionFixture());
    expect(api.cancel).not.toHaveBeenCalled();
    confirmation.confirm.calls.mostRecent().args[1]();
    expect(api.cancel).toHaveBeenCalledTimes(1);
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('exige un enregistrement en https', async () => {
    const { component } = await create();
    component['openReplay'](remoteSessionFixture({ phase: 'PAST' }));
    component['replayUrl'] = 'http://exemple.test'; component['saveReplay']();
    expect(api.update).not.toHaveBeenCalled();
    component['replayUrl'] = 'https://exemple.test/r'; component['saveReplay']();
    expect(api.update.calls.mostRecent().args.slice(1)).toEqual(['s1', { replayUrl: 'https://exemple.test/r' }]);
  });

  it('respecte les permissions et la licence', async () => {
    const { root } = await create(undefined, ['can_remote_session_read']);
    expect(root.textContent).not.toContain('Nouvelle séance');
    TestBed.resetTestingModule();
    const blocked = await create(undefined, all, false);
    expect(api.list).not.toHaveBeenCalled();
    expect(blocked.root.textContent).toContain('ne sont pas incluses dans la licence');
  });
});
