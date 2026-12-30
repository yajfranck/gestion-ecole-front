import { withPermissionChecks } from '../../../testing/permission-fixture';
import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { EnrollmentFormComponent } from './enrollment-form.component';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PendingChangesService } from '../../../shared/pending-changes.service';
import { Classroom } from '../../../models/classroom/classroom.model';
import { Enrollment } from '../../../models/enrollment/enrollment.model';

const room = { id: 'room', establishmentId: 'school', academicYearId: 'year', schoolClassId: 'class', code: 'A', name: 'Sixième A', maxStudents: 40, enabled: true };
const fee = { id: 'fee', establishmentId: 'school', academicYearId: 'year', name: 'Inscription 6e', feeTypeCode: 'INSCRIPTION', feeTypeName: 'Inscription', scope: 'ACADEMIC_YEAR', schoolClassIds: [], studentId: null, amount: 100, currency: 'XOF' };
const created = { id: 'enrollment', studentId: 'student', schoolClassId: 'class', classroomId: 'room' };

describe('EnrollmentFormComponent', () => {
  const rooms = jasmine.createSpyObj('ClassroomService', ['list']);
  const tuition = jasmine.createSpyObj('TuitionService', ['getTuitionFees', 'getStudentCharges']);
  const api = jasmine.createSpyObj('EnrollmentService', ['createEnrollment']);
  const access = { authorities: signal(['can_tuition_read', 'can_enrollment_create']), has: (permission: string) => access.authorities().includes(permission), hasPermission: (permission: string) => access.authorities().includes(permission) };
  beforeEach(() => {
    for (const object of [rooms, tuition, api]) for (const method of Object.values(object)) (method as jasmine.Spy).calls.reset();
    rooms.list.and.returnValue(of([room])); tuition.getTuitionFees.and.returnValue(of([fee])); tuition.getStudentCharges.and.returnValue(of([])); api.createEnrollment.and.returnValue(of(created)); access.authorities.set(['can_tuition_read', 'can_enrollment_create']);
    TestBed.configureTestingModule({ imports: [EnrollmentFormComponent], providers: [provideZonelessChangeDetection(), { provide: ClassroomService, useValue: rooms }, { provide: TuitionService, useValue: tuition }, { provide: EnrollmentService, useValue: api }, { provide: WorkspaceAccessService, useValue: withPermissionChecks(access) }] });
  });
  async function create() {
    const fixture = TestBed.createComponent(EnrollmentFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school'); fixture.componentRef.setInput('academicYearId', 'year');
    fixture.componentRef.setInput('students', [{ id: 'student', establishmentId: 'school', firstName: 'Ada', lastName: 'Exemple', enabled: true }]);
    fixture.componentRef.setInput('classes', [{ id: 'class', establishmentId: 'school', academicYearId: 'year', name: 'Sixième', enabled: true }, { id: 'other-class', establishmentId: 'school', academicYearId: 'year', name: 'Autre', enabled: true }]);
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance; component['studentId'] = 'student'; component['schoolClassId'] = 'class'; component['selectionChanged'](true); fixture.detectChanges(); await fixture.whenStable();
    return fixture;
  }
  it('sélectionne une salle unique et inscrit sans aucun paiement, seulement après vérification et confirmation', async () => {
    const fixture = await create(); const component = fixture.componentInstance; const emitted: Enrollment[] = [];
    component.created.subscribe((value) => emitted.push(value)); expect(component['classroomId']).toBe('room');
    component['prepare'](); expect(component['step']()).toBe(2); expect(api.createEnrollment).not.toHaveBeenCalled();
    component['review'](); expect(component['step']()).toBe(3); expect(api.createEnrollment).not.toHaveBeenCalled();
    component['confirm'](); expect(api.createEnrollment).toHaveBeenCalledOnceWith('school', 'year', { studentId: 'student', schoolClassId: 'class', classroomId: 'room' });
    expect(emitted[0].id).toBe('enrollment'); expect(component['step']()).toBe(1); expect(TestBed.inject(PendingChangesService).dirty()).toBeFalse();
  });
  it('exige un choix explicite lorsque plusieurs salles sont actives', async () => {
    rooms.list.and.returnValue(of([room, { ...room, id: 'room-b', name: 'Sixième B' }])); const fixture = await create(); const component = fixture.componentInstance;
    expect(component['classroomId']).toBe(''); component['prepare'](); expect(tuition.getTuitionFees).not.toHaveBeenCalled();
    component['classroomId'] = 'room-b'; component['prepare'](); expect(component['step']()).toBe(2);
  });
  it('refuse une classe sans salle active', async () => {
    rooms.list.and.returnValue(of([])); const fixture = await create(); fixture.componentInstance['prepare'](); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('aucune salle active'); expect(tuition.getTuitionFees).not.toHaveBeenCalled();
  });
  it('bloque une inscription lorsque le serveur indique une salle complète', async () => {
    rooms.list.and.returnValue(of([{ ...room, occupiedSeats: 40, remainingSeats: 0 }]));
    const fixture = await create();
    fixture.componentInstance['classroomId'] = 'room';

    fixture.componentInstance['prepare']();
    fixture.detectChanges();

    expect(tuition.getTuitionFees).not.toHaveBeenCalled();
    expect(fixture.componentInstance['error']()).toContain('capacité maximale');
    expect(fixture.nativeElement.textContent).toContain('Sixième A · 40/40 · complète');
  });

  it('ne compte plus les places à partir des inscriptions reçues', async () => {
    rooms.list.and.returnValue(of([{ ...room, occupiedSeats: 22, remainingSeats: 18 }]));
    const fixture = await create();
    fixture.componentRef.setInput('enrollments', Array.from({ length: 40 }, (_, index) => ({
      id: `enrollment-${index}`, establishmentId: 'school', studentId: `other-${index}`,
      academicYearId: 'year', schoolClassId: 'class', classroomId: 'room',
      advanceAccepted: false, paymentDecisionBy: null, createdAt: ''
    })));
    fixture.detectChanges(); await fixture.whenStable();
    const component = fixture.componentInstance;
    component['studentId'] = 'student'; component['schoolClassId'] = 'class'; component['selectionChanged'](true);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sixième A · 22/40 · 18 places libres');
    component['prepare']();
    expect(component['error']()).toBeNull();
  });
  it('ne conserve pas les salles d’une classe précédente lors de réponses tardives', async () => {
    const response = new Subject<Classroom[]>(); rooms.list.and.returnValue(response); const fixture = await create();
    rooms.list.and.returnValue(of([{ ...room, id: 'other-room', schoolClassId: 'other-class' }])); const component = fixture.componentInstance; component['schoolClassId'] = 'other-class'; component['selectionChanged'](true);
    response.next([room]); expect(component['classroomId']).toBe('other-room'); expect(component['rooms']()[0].id).toBe('other-room');
  });
  it('permet une inscription lorsqu’aucun frais ne s’applique', async () => {
    access.authorities.set(['can_enrollment_create', 'can_tuition_read']); tuition.getTuitionFees.and.returnValue(of([])); const fixture = await create(); const component = fixture.componentInstance;
    component['prepare'](); component['review'](); component['confirm']();
    expect(tuition.getStudentCharges).not.toHaveBeenCalled(); expect(api.createEnrollment).toHaveBeenCalledTimes(1);
  });
  it('inclut les frais de toutes les portées applicables et exclut ceux d’un autre élève, année ou classe', async () => {
    tuition.getTuitionFees.and.returnValue(of([fee, { ...fee, id: 'multi', scope: 'SCHOOL_CLASS', schoolClassIds: ['class', 'other-class'], currency: 'EUR' }, { ...fee, id: 'own', scope: 'STUDENT', studentId: 'student' }, { ...fee, id: 'foreign', scope: 'STUDENT', studentId: 'other' }, { ...fee, id: 'other', scope: 'SCHOOL_CLASS', schoolClassIds: ['other-class'] }, { ...fee, id: 'old', academicYearId: 'old-year' }]));
    const fixture = await create(); fixture.componentInstance['prepare'](); expect(fixture.componentInstance['lines']().map((line) => line.fee.id)).toEqual(['fee', 'multi', 'own']);
  });
  it('signale les frais non consultables sans bloquer l’inscription', async () => {
    access.authorities.set(['can_enrollment_create']);
    const fixture = await create(); const component = fixture.componentInstance;
    component['prepare'](); fixture.detectChanges();
    expect(component['step']()).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('ne permet pas de consulter les frais');
    expect(fixture.nativeElement.textContent).not.toContain('Aucun frais applicable');
    component['confirm']();
    expect(api.createEnrollment).toHaveBeenCalledTimes(1);
  });

  it('signale la classe choisie, quel que soit le type des frais, pour rendre ses frais dus', async () => {
    const chosen: string[] = [];
    const fixture = await create(); fixture.componentInstance.classChosen.subscribe(id => chosen.push(id));
    expect(chosen).toEqual([]);
    fixture.componentInstance['prepare']();
    expect(chosen).toEqual(['class']);
  });

  it('affiche les frais dus, déjà soldés compris, sans champ de versement', async () => {
    tuition.getTuitionFees.and.returnValue(of([fee, { ...fee, id: 'paid', name: 'Dossier', feeTypeCode: 'DOSSIER' }]));
    tuition.getStudentCharges.and.returnValue(of([{ feeId: 'paid', studentId: 'student', establishmentId: 'school', totalPaid: 100, balance: 0 }]));
    const fixture = await create(); fixture.componentInstance['prepare'](); fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Inscription 6e'); expect(text).toContain('À régler'); expect(text).toContain('Déjà soldé');
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
  });

  it('réinscrit après une annulation, avec le solde de nouveau dû', async () => {
    tuition.getStudentCharges.and.returnValue(of([{ feeId: 'fee', studentId: 'student', establishmentId: 'school', totalPaid: 30, balance: 0, closedByCancellation: true }]));
    const fixture = await create(); const component = fixture.componentInstance;
    fixture.componentRef.setInput('enrollments', [{ id: 'old', studentId: 'student', status: 'CANCELLED' }]); fixture.detectChanges();
    component['studentId'] = 'student'; component['schoolClassId'] = 'class'; component['selectionChanged'](true); await fixture.whenStable();
    component['prepare'](); expect(component['lines']()[0].balance).toBe(70);
    component['review'](); component['confirm']();
    expect(api.createEnrollment).toHaveBeenCalledTimes(1);
  });

  it('bloque les doubles confirmations et protège la navigation pendant l’enregistrement', async () => {
    const response = new Subject<Enrollment>(); api.createEnrollment.and.returnValue(response); const fixture = await create(); const component = fixture.componentInstance; component['prepare'](); component['review'](); component['confirm'](); component['confirm']();
    expect(api.createEnrollment).toHaveBeenCalledTimes(1); expect(TestBed.inject(PendingChangesService).confirmLeave()).toBeFalse(); const event = new Event('beforeunload', { cancelable: true }); component.beforeUnload(event as BeforeUnloadEvent); expect(event.defaultPrevented).toBeTrue();
  });

  it('bloque la poursuite et la confirmation tant que le calcul du règlement a échoué', async () => {
    access.authorities.set(['can_tuition_read', 'can_enrollment_create', 'can_payment_schedule_read']);
    TestBed.overrideProvider(PaymentScheduleService, { useValue: { preview: () => throwError(() => new HttpErrorResponse({ status: 400 })) } });
    const fixture = await create();
    const component = fixture.componentInstance;
    component['prepare']();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component['financeState']().error).toContain('calcul du règlement');
    expect(component.canContinue()).toBeFalse();
    component['review']();
    component['confirm']();
    expect(component['error']()).toBeNull();
    expect(component['step']()).toBe(2);
    expect(api.createEnrollment).not.toHaveBeenCalled();
  });

});
