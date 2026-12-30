import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { pageOf } from '../../../testing/page-fixture';
import { SchoolClassDetailComponent } from './school-class-detail.component';

describe('SchoolClassDetailComponent', () => {
  const base = `${environment.apiUrl}/establishments/school-1`;
  const roster = (http: HttpTestingController) => http.expectOne(request => request.url === `${classUrl}/students/search`);
  const classUrl = `${base}/school-years/year-1/classes/class-1`;

  beforeEach(() => TestBed.configureTestingModule({
    imports: [SchoolClassDetailComponent],
    providers: [providePermissionFixture(['can_class_subject_read', 'can_subject_read', 'can_enrollment_read', 'can_enrollment_create', 'can_class_subject_assign', 'can_class_subject_unassign', 'can_school_class_read'], ['school', 'school-1', 'other-school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));

  it('affiche les élèves inscrits sans charger les matières', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolClassDetailComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('schoolClassId', 'class-1');
    fixture.detectChanges();

    roster(http).flush(pageOf([{ id: 'st-1', studentNumber: 'STU-00000001', firstName: 'Ada', lastName: 'Lovelace', classroomId: 'room', classroomName: 'Sixième A' }, { id: 'st-2', studentNumber: 'STU-00000002', firstName: 'Bob', lastName: 'Exemple', classroomId: null, classroomName: null }]));
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(fixture.nativeElement.querySelector('app-classroom-manager, app-class-subject-manager')).toBeNull();
    http.expectNone(request => request.url.endsWith('/subjects'));
    expect(text).toContain('Lovelace Ada');
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li')].map(row => row.textContent);
    expect(rows[0]).toContain('Sixième A');
    expect(rows[1]).toContain('Sans salle');
    http.verify();
  });

  it('propose l’inscription lorsque la classe ne contient aucun élève', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolClassDetailComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('schoolClassId', 'class-1');
    fixture.detectChanges();

    roster(http).flush(pageOf([]));
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    fixture.detectChanges();

    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(item => item.textContent?.trim() === 'Inscrire un élève')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-enrollment-dialog')).not.toBeNull();
    http.match(() => true).forEach(request => request.flush([]));
    http.verify();
  });

  it('filtre les élèves par salle sans changer la classe de l’URL', () => {
    const http = TestBed.inject(HttpTestingController); const fixture = TestBed.createComponent(SchoolClassDetailComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1'); fixture.componentRef.setInput('academicYearId', 'year-1'); fixture.componentRef.setInput('schoolClassId', 'class-1'); fixture.detectChanges();
    roster(http).flush(pageOf([]));
    http.expectOne(`${classUrl}/classrooms`).flush([{ id: 'room', establishmentId: 'school-1', academicYearId: 'year-1', schoolClassId: 'class-1', enabled: true, code: 'A', name: 'Salle A' }]); fixture.detectChanges();
    fixture.componentInstance['room'].set('room'); fixture.detectChanges();
    const filtered = roster(http); expect(filtered.request.params.get('classroomId')).toBe('room'); filtered.flush(pageOf([{ id: 'student', firstName: 'Ada', lastName: 'Exemple' }])); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Exemple Ada');
    fixture.componentInstance['room'].set('none'); fixture.detectChanges();
    const unassigned = roster(http); expect(unassigned.request.params.get('withoutClassroom')).toBe('true'); expect(unassigned.request.params.has('classroomId')).toBeFalse(); unassigned.flush(pageOf([])); http.verify();
  });

  describe('rattachement à une salle', () => {
    function mount(permissions: string[]) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [SchoolClassDetailComponent],
        providers: [providePermissionFixture(permissions, ['school-1']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      });
      const http = TestBed.inject(HttpTestingController);
      const fixture = TestBed.createComponent(SchoolClassDetailComponent);
      fixture.componentRef.setInput('establishmentId', 'school-1');
      fixture.componentRef.setInput('academicYearId', 'year-1');
      fixture.componentRef.setInput('schoolClassId', 'class-1');
      fixture.componentRef.setInput('unassignedStudentCount', 12);
      fixture.detectChanges();
      roster(http).flush(pageOf([]));
      http.expectOne(`${classUrl}/classrooms`).flush([{ id: 'room-a', name: 'Sixième A', code: 'A', establishmentId: 'school-1', academicYearId: 'year-1', schoolClassId: 'class-1', maxStudents: 30, enabled: true, occupiedSeats: 22, remainingSeats: 8 }]);
      fixture.detectChanges();
      return { http, fixture };
    }

    it('affiche les élèves sans salle et ouvre le rattachement sur les inscrits sans salle', async () => {
      const { http, fixture } = mount(['can_enrollment_read', 'can_enrollment_update', 'can_school_class_read']);
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain('12 élèves sans salle');
      expect(root.textContent).toContain('Sixième A · 22/30 · 8 places libres');

      [...root.querySelectorAll('button')].find(button => button.textContent?.includes('Rattacher à une salle'))!.click();
      fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();

      http.expectOne(`${classUrl}/classrooms`).flush([]);
      const candidates = http.expectOne(request => request.url === `${classUrl}/classroom-assignment-candidates`);
      expect(candidates.request.params.get('withoutClassroomOnly')).toBe('true');
      candidates.flush({ content: [], page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
      http.verify();
    });

    it('rattache un seul élève depuis la liste puis y revient', async () => {
      const { http, fixture } = mount(['can_enrollment_read', 'can_enrollment_update', 'can_school_class_read']);
      const component = fixture.componentInstance;
      component['assign']('st-1');
      fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
      http.expectOne(`${classUrl}/classrooms`).flush([]);
      const candidates = http.expectOne(request => request.url === `${classUrl}/classroom-assignment-candidates`);
      expect(candidates.request.params.getAll('studentId')).toEqual(['st-1']);
      candidates.flush(pageOf([]));
      component['onAssigned']({} as never);
      expect(component['view']()).toBe('list');
      http.expectOne(`${classUrl}/classrooms`).flush([]);
      roster(http).flush(pageOf([]));
      http.verify();
    });

    it('masque le bouton sans can_enrollment_update', () => {
      const { http, fixture } = mount(['can_enrollment_read', 'can_school_class_read']);
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Rattacher à une salle');
      http.verify();
    });
  });
});
