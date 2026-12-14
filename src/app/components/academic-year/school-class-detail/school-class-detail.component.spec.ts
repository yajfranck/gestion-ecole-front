import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { SchoolClassDetailComponent } from './school-class-detail.component';

describe('SchoolClassDetailComponent', () => {
  const base = `${environment.apiUrl}/establishments/school-1`;
  const classUrl = `${base}/school-years/year-1/classes/class-1`;

  beforeEach(() => TestBed.configureTestingModule({
    imports: [SchoolClassDetailComponent],
    providers: [providePermissionFixture(['can_class_subject_read', 'can_subject_read', 'can_enrollment_read', 'can_class_subject_assign', 'can_class_subject_unassign', 'can_school_class_read'], ['school', 'school-1', 'other-school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));

  it('affiche les élèves inscrits sans charger les matières', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolClassDetailComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('schoolClassId', 'class-1');
    fixture.detectChanges();

    http.expectOne(`${classUrl}/students`).flush([{ id: 'st-1', studentNumber: 'STU-00000001', firstName: 'Ada', lastName: 'Lovelace' }]);
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(fixture.nativeElement.querySelector('app-classroom-manager, app-class-subject-manager')).toBeNull();
    http.expectNone(request => request.url.endsWith('/subjects'));
    expect(text).toContain('Lovelace Ada');
    http.verify();
  });

  it('propose l’inscription lorsque la classe ne contient aucun élève', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolClassDetailComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('schoolClassId', 'class-1');
    fixture.detectChanges();

    http.expectOne(`${classUrl}/students`).flush([]);
    http.expectOne(`${classUrl}/classrooms`).flush([]);
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a[href*="/school-years/year-1/enrollments"]');
    expect(link?.textContent).toContain('Inscrire un élève');
    http.verify();
  });

  it('filtre les élèves par salle sans changer la classe de l’URL', () => {
    const http = TestBed.inject(HttpTestingController); const fixture = TestBed.createComponent(SchoolClassDetailComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1'); fixture.componentRef.setInput('academicYearId', 'year-1'); fixture.componentRef.setInput('schoolClassId', 'class-1'); fixture.detectChanges();
    http.expectOne(`${classUrl}/students`).flush([]);
    http.expectOne(`${classUrl}/classrooms`).flush([{ id: 'room', establishmentId: 'school-1', academicYearId: 'year-1', schoolClassId: 'class-1', enabled: true, code: 'A', name: 'Salle A' }]); fixture.detectChanges();
    fixture.componentInstance['classroomId'] = 'room'; fixture.componentInstance['loadStudents']();
    http.expectOne(`${classUrl}/students?classroomId=room`).flush([{ id: 'student', firstName: 'Ada', lastName: 'Exemple' }]); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Exemple Ada'); http.verify();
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
      http.expectOne(`${classUrl}/students`).flush([]);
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

    it('masque le bouton sans can_enrollment_update', () => {
      const { http, fixture } = mount(['can_enrollment_read', 'can_school_class_read']);
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Rattacher à une salle');
      http.verify();
    });
  });
});
