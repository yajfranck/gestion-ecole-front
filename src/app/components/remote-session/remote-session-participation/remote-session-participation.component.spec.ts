import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { remoteSessionFixture } from '../../../testing/remote-session-fixture';
import { RemoteSessionParticipationComponent } from './remote-session-participation.component';

describe('RemoteSessionParticipationComponent', () => {
  const api = jasmine.createSpyObj('RemoteSessionService', ['participation', 'saveParticipation']);
  async function create(permissions = ['can_remote_session_attendance_write'], session = remoteSessionFixture({ phase: 'LIVE' })) {
    api.saveParticipation.calls.reset();
    api.participation.and.returnValue(of([{ studentId: 'ada', studentNumber: 'E1', studentName: 'Ada', status: null }, { studentId: 'leo', studentNumber: 'E2', studentName: 'Léo', status: 'ABSENT' }]));
    api.saveParticipation.and.returnValue(of([]));
    TestBed.configureTestingModule({ imports: [RemoteSessionParticipationComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions), { provide: RemoteSessionService, useValue: api }] });
    const fixture = TestBed.createComponent(RemoteSessionParticipationComponent);
    fixture.componentRef.setInput('session', session);
    await fixture.whenStable();
    return fixture;
  }

  it('n’envoie que les élèves pointés et garde les absents déjà saisis', async () => {
    const component = (await create()).componentInstance;
    component['save']();
    expect(api.saveParticipation.calls.mostRecent().args[2]).toEqual([{ studentId: 'leo', status: 'ABSENT' }]);
    component['markAllPresent'](); component['save']();
    expect(api.saveParticipation.calls.mostRecent().args[2]).toEqual([{ studentId: 'ada', status: 'PRESENT' }, { studentId: 'leo', status: 'ABSENT' }]);
  });

  it('reste en lecture seule sans permission ou avant le début', async () => {
    let fixture = await create([]);
    expect(fixture.nativeElement.textContent).toContain('Non renseigné');
    expect(fixture.nativeElement.textContent).not.toContain('Enregistrer');
    TestBed.resetTestingModule();
    fixture = await create(undefined, remoteSessionFixture());
    fixture.componentInstance['mark']('ada', 'PRESENT'); fixture.componentInstance['save']();
    expect(api.saveParticipation).not.toHaveBeenCalled();
  });

  it('conserve les pointages après une erreur', async () => {
    const component = (await create()).componentInstance;
    api.saveParticipation.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    component['mark']('ada', 'PRESENT'); component['save']();
    expect(component['error']()).toBeTruthy();
    expect(component['marked']()).toBe(2);
    expect(component['saving']()).toBeFalse();
  });
});
