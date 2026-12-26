import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { SchoolYearRolloverComponent, shiftDueDate } from './school-year-rollover.component';

describe('SchoolYearRolloverComponent', () => {
  const url = `${environment.apiUrl}/establishments/school/school-years/target/classrooms/rollover`;
  const type = { id: 'type', code: 'TUITION', name: 'Scolarité', enabled: true };
  const room = (id: string) => ({ classroom: { id: `room-${id}`, name: `Salle ${id}`, maxStudents: 40 }, schoolClass: { id: `class-${id}`, name: `Classe ${id}` }, subjects: [{ id: 'math', name: 'Mathématiques' }] });
  const fee = (id: string, schoolClassIds: string[], dueDate = '2025-10-31') => ({ id, name: id, amount: 1000, currency: 'XOF', dueDate, schoolClassIds, feeTypeId: 'type', feeTypeCode: 'TUITION' });
  const preview = {
    targetYear: { id: 'target', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30' },
    sourceYear: { id: 'source', name: '2025-2026', startsOn: '2025-09-01', endsOn: '2026-06-30' },
    classrooms: [room('a'), room('b')], financeAvailable: true, feeTypes: [type], paymentMethods: [],
    fees: [fee('annual', []), fee('class-a-fee', ['class-a']), fee('class-b-fee', ['class-b'])]
  };
  let http: HttpTestingController;

  function create(data: object = preview, permissions = ['can_school_year_rollover']) {
    TestBed.configureTestingModule({ imports: [SchoolYearRolloverComponent], providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolYearRolloverComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('academicYearId', 'target');
    fixture.detectChanges();
    if (permissions.length) http.expectOne(url).flush(data);
    fixture.detectChanges();
    return fixture;
  }
  afterEach(() => http.verify());

  it('décale les échéances comme le serveur, y compris le 29 février', () => {
    http = { verify: () => undefined } as unknown as HttpTestingController;
    expect(shiftDueDate('2025-10-31', 1)).toBe('2026-10-31');
    expect(shiftDueDate('2024-02-29', 1)).toBe('2025-02-28');
  });

  it('copie seulement la sélection, sans ajustement pour les frais non repris', () => {
    const component = create().componentInstance;
    component['override'](preview.fees[2] as never, { dueDate: '2026-11-15' });
    component['override'](preview.fees[1] as never, { dueDate: '2026-12-15' });
    component['toggle']('room-b', false);
    component['includeAnnualFees'].set(false);
    expect(component['includedFees']().map(item => item.id)).toEqual(['class-a-fee']);
    component['copy'](); component['copy']();
    const request = http.expectOne(item => item.method === 'POST');
    expect(request.request.body).toEqual({ sourceAcademicYearId: 'source', classroomIds: ['room-a'], includeAnnualFees: false, feeOverrides: { 'class-a-fee': { dueDate: '2026-12-15' } } });
    request.flush({ classrooms: [{ created: true }], classes: [], fees: [{ created: false }], subjectAssignmentsCreated: 1, skippedSubjectIds: [] });
    expect(component['result']()).not.toBeNull();
  });

  it('exige une échéance dans l’année cible', () => {
    const fixture = create({ ...preview, fees: [fee('late', [], '2026-08-15')] });
    expect(fixture.nativeElement.textContent).toContain('Choisissez une date dans l’année 2026-2027');
    expect(fixture.componentInstance['canSubmit']()).toBeFalse();
    fixture.componentInstance['override'](fee('late', []) as never, { dueDate: '2027-06-01' });
    expect(fixture.componentInstance['canSubmit']()).toBeTrue();
  });

  it('conserve la sélection après un conflit', () => {
    const fixture = create();
    fixture.componentInstance['copy']();
    http.expectOne(item => item.method === 'POST').flush({}, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucune donnée n’a été copiée');
    expect(fixture.componentInstance['selected']().size).toBe(2);
  });

  it('explique l’absence d’année précédente', () => {
    expect(create({ ...preview, sourceYear: null, classrooms: [], fees: [] }).nativeElement.textContent).toContain('rien à reprendre');
  });

  it('ne demande rien au serveur sans permission', () => {
    create(preview, []);
    expect(http.match(() => true).length).toBe(0);
  });
});
