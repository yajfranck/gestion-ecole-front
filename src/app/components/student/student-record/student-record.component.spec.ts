import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import type { Enrollment } from '../../../models/enrollment/enrollment.model';
import type { Student } from '../../../models/student/student.model';
import { AttendanceService } from '../../../service/attendance-service/attendance.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { provideHttpClient } from '@angular/common/http';
import { EnrollmentService } from '../../../service/enrollment-service/enrollment.service';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { PictureService } from '../../../service/picture-service/picture.service';
import { StudentService } from '../../../service/student-service/student.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { StudentRecordComponent } from './student-record.component';

describe('StudentRecordComponent', () => {
  const student: Student = { id: 's', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Exemple', enabled: true, status: 'ACTIVE' };
  const year = { id: 'year', establishmentId: 'school', name: '2025-2026', startsOn: '2025-09-01', endsOn: '2026-06-30', enabled: true };
  const enrollment = { id: 'e', establishmentId: 'school', studentId: 's', academicYearId: 'year', schoolClassId: 'c', classroomId: 'r', createdAt: '2025-09-02T08:00:00Z', repeating: false } as Enrollment;
  const ALL = ['can_student_read', 'can_school_class_read', 'can_payment_schedule_read', 'can_attendance_read', 'can_guardian_read', 'can_student_health_read'];
  const students = jasmine.createSpyObj('StudentService', ['getStudent', 'getStatusHistory']);
  const rooms = jasmine.createSpyObj('ClassroomService', ['list']);
  const payments = jasmine.createSpyObj('PaymentScheduleService', ['summary']);
  const attendance = jasmine.createSpyObj('AttendanceService', ['searchHistory']);
  const guardians = jasmine.createSpyObj('GuardianService', ['getGuardians']);

  async function create(permissions = ALL, inputs: Record<string, unknown> = {}) {
    for (const spy of [students.getStudent, rooms.list, payments.summary, attendance.searchHistory]) spy.calls.reset();
    students.getStudent.and.returnValue(of({ ...student, gender: 'FEMALE', dateOfBirth: '2012-03-04', placeOfBirth: 'Douala', healthNotes: 'Asthme' }));
    students.getStatusHistory.and.returnValue(of([])); guardians.getGuardians.and.returnValue(of([]));
    rooms.list.and.returnValue(of([{ id: 'r', name: 'Salle A' }]));
    TestBed.configureTestingModule({ imports: [StudentRecordComponent], providers: [provideHttpClient(), provideZonelessChangeDetection(), provideRouter([]), providePermissionFixture(permissions),
      { provide: StudentService, useValue: students }, { provide: ClassroomService, useValue: rooms }, { provide: PaymentScheduleService, useValue: payments }, { provide: AttendanceService, useValue: attendance },
      { provide: GuardianService, useValue: guardians }, { provide: TuitionService, useValue: {} }, { provide: PictureService, useValue: { getPicture: () => of(null) } }] });
    const fixture = TestBed.createComponent(StudentRecordComponent);
    for (const [name, value] of Object.entries({ student, year, enrollment, className: 'Sixième', ...inputs })) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    return fixture;
  }

  it('réunit identité, classe, salle, frais et présences', async () => {
    payments.summary.and.returnValue(of({ totals: [{ currency: 'XAF', net: 150000, paid: 50000, remaining: 100000, currentlyDue: 25000 }] }));
    attendance.searchHistory.and.returnValues(of(pageOf([{ status: 'ABSENT', absenceJustified: true }, { status: 'PRESENT' }], 0, false)), of(pageOf([{ status: 'ABSENT' }, { status: 'LATE' }], 1)));
    const root = (await create()).nativeElement as HTMLElement;
    const values = Object.fromEntries([...root.querySelectorAll('.record-list > div')].map(row => [row.querySelector('dt')!.textContent!.trim(), row.querySelector('dd')!.textContent!.trim().replace(/\s/g, ' ')]));
    expect(values).toEqual(jasmine.objectContaining({ Sexe: 'Féminin', 'Lieu de naissance': 'Douala', 'Matricule national': 'Non renseigné', Classe: 'Sixième', 'Salle de classe': 'Salle A', Redoublant: 'Non',
      'Reste à payer': '100 000 FCFA', 'Appels enregistrés': '4', Absences: '2', 'Absences justifiées': '1', Retards: '1' }));
    expect(root.textContent).toContain('Asthme');
    // La fiche sert aussi au bloc des tuteurs : une seule lecture.
    expect(students.getStudent).toHaveBeenCalledTimes(1);
    expect(attendance.searchHistory.calls.argsFor(0)[3]).toEqual({ from: '2025-09-01', to: '2026-06-30' });
  });

  it('n’interroge ni n’affiche ce que le compte ne peut pas lire', async () => {
    const root = (await create(['can_student_read'])).nativeElement as HTMLElement;
    for (const spy of [rooms.list, payments.summary, attendance.searchHistory]) expect(spy).not.toHaveBeenCalled();
    for (const text of ['Frais scolaires', 'Présences', 'Asthme']) expect(root.textContent).not.toContain(text);
  });

  it('garde le reste du dossier quand une lecture échoue, et signale un élève non inscrit', async () => {
    payments.summary.and.returnValue(throwError(() => new Error('réseau'))); attendance.searchHistory.and.returnValue(of(pageOf([])));
    const root = (await create(ALL, { enrollment: null })).nativeElement as HTMLElement;
    expect(root.querySelector('[aria-labelledby="record-finance"] [role="alert"]')).not.toBeNull();
    expect(root.textContent).toContain('Douala'); expect(root.textContent).toContain('n’est pas inscrit');
    expect(root.textContent).toContain('Aucun appel enregistré');
  });

  it('corrige l’indicateur de redoublement, avec le droit de modifier l’inscription', async () => {
    payments.summary.and.returnValue(of({ totals: [] })); attendance.searchHistory.and.returnValue(of(pageOf([])));
    const toggle = (root: HTMLElement) => [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Indiquer redoublant');
    const fixture = await create([...ALL, 'can_enrollment_update']);
    const change = spyOn(TestBed.inject(EnrollmentService), 'changeRepeating').and.returnValue(of({ ...enrollment, repeating: true }));
    const changed = jasmine.createSpy('changed'); fixture.componentInstance.enrollmentChanged.subscribe(changed);
    toggle(fixture.nativeElement)!.click();
    expect(change).toHaveBeenCalledOnceWith('school', 'year', 'e', true);
    expect(changed).toHaveBeenCalledOnceWith(jasmine.objectContaining({ repeating: true }));
  });

  it('se contente de la ligne de liste pour une fiche archivée', async () => {
    await create(['can_student_read'], { student: { ...student, enabled: false } });
    expect(students.getStudent).not.toHaveBeenCalled();
  });
});
