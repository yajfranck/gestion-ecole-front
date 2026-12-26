import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import type { ClassroomAssignmentCandidate } from '../../../models/classroom-assignment/classroom-assignment.model';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { ClassroomAssignmentComponent } from './classroom-assignment.component';
import { ToastService } from '../../../service/toast-service/toast.service';

describe('ClassroomAssignmentComponent', () => {
  const year = `${environment.apiUrl}/establishments/school/school-years/year`;
  const classUrl = `${year}/classes/class`;
  const allRights = ['can_enrollment_read', 'can_enrollment_update', 'can_school_class_read', 'can_tuition_read'];
  const room = (id: string, name: string, occupiedSeats: number, remainingSeats: number) => ({
    id, name, code: id, establishmentId: 'school', academicYearId: 'year', schoolClassId: 'class', maxStudents: occupiedSeats + remainingSeats, enabled: true, occupiedSeats, remainingSeats
  });
  const candidate = (studentId: string, overrides: Partial<ClassroomAssignmentCandidate> = {}): ClassroomAssignmentCandidate => ({
    studentId, studentNumber: `STU-${studentId}`, firstName: `Prénom ${studentId}`, lastName: `Nom ${studentId}`, enrollmentId: `e-${studentId}`,
    enrolledSchoolClassId: 'class', enrolledClassName: 'Sixième', currentClassroomId: null, currentClassroomName: null, eligible: true, ineligibilityCode: null, paymentEligibility: null, ...overrides
  });
  const page = (content: ClassroomAssignmentCandidate[], extra = {}) => ({ content, page: 0, first: true, last: true, totalElements: content.length, totalPages: 1, ...extra });

  let http: HttpTestingController;
  let fixture: ComponentFixture<ClassroomAssignmentComponent>;
  let component: ClassroomAssignmentComponent;

  function mount(rights = allRights, studentIds: string[] = []) {
    TestBed.configureTestingModule({
      imports: [ClassroomAssignmentComponent],
      providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), providePermissionFixture(rights, ['school'])]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ClassroomAssignmentComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('academicYearId', 'year');
    fixture.componentRef.setInput('schoolClassId', 'class');
    fixture.componentRef.setInput('studentIds', studentIds);
    fixture.detectChanges();
  }
  const candidatesRequest = (): TestRequest => http.expectOne(req => req.url === `${classUrl}/classroom-assignment-candidates`);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const call = <T>(name: string, ...args: unknown[]): T => (component as unknown as Record<string, (...a: unknown[]) => T>)[name](...args);
  const value = <T>(name: string): T => (component as unknown as Record<string, () => T>)[name]();

  afterEach(() => http.verify());

  it('depuis la fiche de classe, charge les salles avec leurs places puis les inscrits sans salle', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 22, 8)]);
    const request = candidatesRequest();
    expect(request.request.params.get('withoutClassroomOnly')).toBe('true');
    expect(request.request.params.get('size')).toBe('10');
    request.flush(page([candidate('1')]));
    fixture.detectChanges();

    expect(text()).toContain('Sixième A · 22/30 · 8 places libres');
    expect(text()).toContain('Sans salle → Sixième A');
  });

  it('désactive les inéligibles et les élèves déjà dans la salle choisie, puis n’envoie que les autres', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 22, 8)]);
    candidatesRequest().flush(page([
      candidate('1'),
      candidate('2', { currentClassroomId: 'room-a', currentClassroomName: 'Sixième A' }),
      candidate('3', { eligible: false, ineligibilityCode: 'BLOCKING_FEE_UNPAID', paymentEligibility: { enabled: true, mode: 'FULL_PAYMENT', priority: 2147483647, blocked: true, blockingFees: [{ chargeId: 'c', name: 'Scolarité', priority: 1, remainingDue: 5000, remainingTotal: 5000, currency: 'XAF' }] } }),
      candidate('4', { eligible: false, ineligibilityCode: 'ENROLLED_IN_OTHER_CLASS', enrolledClassName: 'Cinquième' }),
      candidate('5', { eligible: false, ineligibilityCode: 'NOT_ENROLLED_IN_CLASS', enrollmentId: null })
    ]));
    fixture.detectChanges();

    const boxes = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('ul input[type="checkbox"]')];
    expect(boxes.map(box => box.disabled)).toEqual([false, true, true, true, true]);
    const reasons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[id^="reason-"]')].map(item => item.textContent?.replace(/[\s\u00a0]+/g, ' ').trim());
    expect(reasons.length).toBe(4);
    expect(reasons[0]).toContain('Non rattachable');
    expect(reasons[0]).toContain('Motif : déjà dans Sixième A');
    expect(reasons[1]).toContain('Motif : 🔒 frais bloquants impayés');
    expect(reasons[2]).toContain('Motif : inscrit en Cinquième');
    expect(reasons[3]).toContain('Motif : non inscrit cette année dans cette classe');
    expect(boxes[2].getAttribute('aria-describedby')).toBe('reason-3');
    expect(boxes[0].getAttribute('aria-describedby')).toBeNull();
    expect(text()).toContain('Scolarité');
    expect(text()).not.toContain('2147483647');

    call('togglePage', true);
    expect(value<ClassroomAssignmentCandidate[]>('toSend').map(item => item.studentId)).toEqual(['1']);
    call('submit');
    const put = http.expectOne(`${classUrl}/classrooms/room-a/students`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ studentIds: ['1'] });
    put.flush({ schoolClassId: 'class', classroomId: 'room-a', assignedCount: 1, unchangedCount: 0, occupiedSeats: 23, remainingSeats: 7, assignments: [{ studentId: '1', enrollmentId: 'e-1', status: 'ASSIGNED' }] });
    candidatesRequest().flush(page([]));
    fixture.detectChanges();

    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('1 élève rattaché à Sixième A. Sixième A · 23/30 · 7 places libres.');
    expect(value<ReadonlyMap<string, unknown>>('selected').size).toBe(0);
  });

  it('bloque l’envoi quand la sélection dépasse les places restantes', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 29, 1)]);
    candidatesRequest().flush(page([candidate('1'), candidate('2')]));
    call('togglePage', true);
    fixture.detectChanges();

    expect(value<boolean>('overCapacity')).toBeTrue();
    expect(value<boolean>('canSubmit')).toBeFalse();
    expect(text()).toContain('1 place libre pour 2 élèves');
    call('submit');
    http.expectNone(`${classUrl}/classrooms/room-a/students`);
  });

  it('après un 409, affiche le refus élève par élève, recharge et garde la sélection', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 0, 30)]);
    candidatesRequest().flush(page([candidate('1'), candidate('2')]));
    call('togglePage', true);
    call('submit');
    http.expectOne(`${classUrl}/classrooms/room-a/students`).flush(
      { status: 409, code: 'ASSIGNMENT_BLOCKING_FEE_UNPAID', detail: 'x', students: [{ studentId: '2', blockingFees: null }] },
      { status: 409, statusText: 'Conflict' }
    );
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 0, 30)]);
    candidatesRequest().flush(page([candidate('1'), candidate('2', { eligible: false, ineligibilityCode: 'BLOCKING_FEE_UNPAID' })]));
    fixture.detectChanges();

    expect(text()).toContain('Frais bloquants impayés pour :');
    expect(text()).toContain('Prénom 2 Nom 2');
    expect(value<ReadonlyMap<string, unknown>>('selected').size).toBe(2);
    expect(value<ClassroomAssignmentCandidate[]>('toSend').map(item => item.studentId)).toEqual(['1']);
  });

  it('affiche le refus de capacité renvoyé par le serveur', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 0, 30)]);
    candidatesRequest().flush(page([candidate('1'), candidate('2')]));
    call('togglePage', true);
    call('submit');
    http.expectOne(`${classUrl}/classrooms/room-a/students`).flush(
      { status: 409, code: 'CLASSROOM_CAPACITY_EXCEEDED', detail: 'x', remainingSeats: 1, requestedCount: 2 }, { status: 409, statusText: 'Conflict' });
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 29, 1)]);
    candidatesRequest().flush(page([candidate('1'), candidate('2')]));
    fixture.detectChanges();
    expect(text()).toContain('1 place libre pour 2 élèves');
  });

  it('depuis la liste des élèves, demande exactement les élèves cochés', () => {
    mount(allRights, ['1', '2']);
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    const request = candidatesRequest();
    expect(request.request.params.getAll('studentId')).toEqual(['1', '2']);
    expect(request.request.params.has('withoutClassroomOnly')).toBeFalse();
    request.flush(page([candidate('1'), candidate('2')]));
  });

  it('indique que le détail des frais est masqué quand le serveur ne le fournit pas', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    candidatesRequest().flush(page([candidate('1', { eligible: false, ineligibilityCode: 'BLOCKING_FEE_UNPAID', paymentEligibility: null })]));
    fixture.detectChanges();
    expect(text().replace(/\u00a0/g, ' ')).toContain('Motif : 🔒 frais bloquants impayés');
    expect(text()).toContain('Le détail des frais n’est pas visible avec vos droits.');
  });

  it('masque cases et bouton sans can_enrollment_update', () => {
    mount(['can_enrollment_read', 'can_school_class_read']);
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 0, 30)]);
    candidatesRequest().flush(page([candidate('1')]));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type="checkbox"][id^="assign-"]')).toBeNull();
    expect(text()).not.toContain('Rattacher à la salle');
  });

  it('n’appelle rien sans can_enrollment_read', () => {
    mount(['can_school_class_read']);
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    http.expectNone(req => req.url.endsWith('classroom-assignment-candidates'));
    fixture.detectChanges();
    expect(text()).toContain('ne permet pas de consulter les élèves inscrits');
  });

  it('au changement d’année, vide candidats et sélection et ignore les réponses en cours', () => {
    mount();
    http.expectOne(`${classUrl}/classrooms`).flush([room('room-a', 'Sixième A', 0, 30)]);
    candidatesRequest().flush(page([candidate('1')]));
    call('togglePage', true);

    fixture.componentRef.setInput('academicYearId', 'year-2');
    fixture.detectChanges();
    expect(value<ReadonlyMap<string, unknown>>('selected').size).toBe(0);
    expect(value<unknown[]>('candidates').length).toBe(0);
    const next = `${environment.apiUrl}/establishments/school/school-years/year-2/classes/class`;
    http.expectOne(`${next}/classrooms`).flush([]);
    http.expectOne(req => req.url === `${next}/classroom-assignment-candidates`).flush(page([candidate('9')]));
    expect(value<ClassroomAssignmentCandidate[]>('candidates').map(item => item.studentId)).toEqual(['9']);
  });
});
