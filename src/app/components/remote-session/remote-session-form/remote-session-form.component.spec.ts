import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { RemoteSession } from '../../../models/remote-session/remote-session.model';
import { EmployeeService } from '../../../service/employee-service/employee.service';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { SubjectService } from '../../../service/subject-service/subject.service';
import { toInstant } from '../../../shared/local-date-time';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { remoteSessionFixture } from '../../../testing/remote-session-fixture';
import { RemoteSessionFormComponent } from './remote-session-form.component';

describe('RemoteSessionFormComponent', () => {
  const api = jasmine.createSpyObj('RemoteSessionService', ['create', 'update']);
  const subjects = jasmine.createSpyObj('SubjectService', ['getSubjects', 'getClassSubjects']);
  const employees = jasmine.createSpyObj('EmployeeService', ['getEmployees', 'getMe']);
  const scope = { establishmentId: 'school', academicYearId: 'year' };
  const rights = ['can_remote_session_create', 'can_remote_session_update'];

  async function create(session: RemoteSession | null = null, permissions = [...rights, 'can_employee_read']) {
    for (const spy of [api.create, api.update, employees.getEmployees, employees.getMe]) spy.calls.reset();
    api.create.and.returnValue(of(remoteSessionFixture()));
    api.update.and.returnValue(of(remoteSessionFixture()));
    subjects.getSubjects.and.returnValue(of([{ id: 'math', name: 'Mathématiques', enabled: true }, { id: 'art', name: 'Arts', enabled: true }]));
    subjects.getClassSubjects.and.returnValue(of([{ id: 'x', schoolClassId: 'c6', subjectId: 'math', enabled: true }]));
    employees.getEmployees.and.returnValue(of([{ id: 't1', firstName: 'Paul', lastName: 'Exemple', enabled: true }, { id: 't2', firstName: 'Awa', lastName: 'Exemple', enabled: true }, { id: 'old', enabled: false }]));
    employees.getMe.and.returnValue(of({ id: 't1', firstName: 'Paul', lastName: 'Exemple', enabled: true }));
    TestBed.configureTestingModule({ imports: [RemoteSessionFormComponent], providers: [provideZonelessChangeDetection(), providePermissionFixture(permissions),
      { provide: RemoteSessionService, useValue: api }, { provide: SubjectService, useValue: subjects }, { provide: EmployeeService, useValue: employees }] });
    const fixture = TestBed.createComponent(RemoteSessionFormComponent);
    fixture.componentRef.setInput('year', { id: 'year', establishmentId: 'school', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true });
    fixture.componentRef.setInput('classes', [{ id: 'c6', name: '6e', enabled: true }]);
    fixture.componentRef.setInput('session', session);
    await fixture.whenStable();
    return fixture.componentInstance;
  }

  function fill(component: RemoteSessionFormComponent) {
    component['selectClass']('c6');
    Object.assign(component, { title: ' Fractions ', subjectId: 'math', teacherId: 't1', startsAt: '2027-01-15T10:00', duration: 45, meetingUrl: 'https://visio.exemple.test/a' });
  }

  it('envoie l’heure locale en instant UTC et prévient les tuteurs par défaut', async () => {
    const component = await create();
    fill(component); component['save']();
    expect(api.create).toHaveBeenCalledOnceWith(scope, { schoolClassId: 'c6', subjectId: 'math', teacherId: 't1', title: 'Fractions', instructions: null, startsAt: toInstant('2027-01-15T10:00')!, durationMinutes: 45, meetingUrl: 'https://visio.exemple.test/a', notifyGuardians: true });
  });

  it('ne propose que les matières affectées et le personnel actif', async () => {
    const component = await create();
    fill(component);
    expect(component['subjects']().map(item => item.id)).toEqual(['math']);
    expect(component['teachers']().map(item => item.id)).toEqual(['t1', 't2']);
  });

  it('valide le lien, la durée et l’année avant l’envoi', async () => {
    const component = await create();
    for (const [changes, message] of [[{ meetingUrl: 'http://visio.exemple.test' }, 'https://'], [{ duration: 500 }, '480'], [{ startsAt: '2028-01-01T10:00' }, 'année scolaire']] as const) {
      fill(component); Object.assign(component, changes); component['save']();
      expect(component['error']()).toContain(message);
    }
    expect(api.create).not.toHaveBeenCalled();
  });

  it('modifie sans envoyer la classe et explique un chevauchement', async () => {
    const component = await create(remoteSessionFixture());
    api.update.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component['instructions'] = ''; component['save']();
    const [, id, changes] = api.update.calls.mostRecent().args;
    expect(id).toBe('s1');
    expect(changes.schoolClassId).toBeUndefined();
    expect(changes.instructions).toBe('');
    expect(component['error']()).toContain('déjà une séance');
  });

  it('propose l’enseignant connecté lorsqu’il ne lit pas la liste du personnel', async () => {
    const component = await create(null, [...rights, 'can_employee_read_self']);
    expect(employees.getEmployees).not.toHaveBeenCalled();
    expect(employees.getMe).toHaveBeenCalledOnceWith('school');
    expect(component['teacherId']).toBe('t1');
  });
});
