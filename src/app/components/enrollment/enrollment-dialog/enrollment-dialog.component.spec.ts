import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { ToastService } from '../../../service/toast-service/toast.service';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { EnrollmentDialogComponent } from './enrollment-dialog.component';

describe('EnrollmentDialogComponent', () => {
  const base = `${environment.apiUrl}/establishments/school`;
  const student = { id: 'st', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Awa', lastName: 'Ngo', enabled: true };
  let http: HttpTestingController;
  function mount() {
    TestBed.configureTestingModule({ imports: [EnrollmentDialogComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), providePermissionFixture(['can_student_read', 'can_enrollment_read'])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(EnrollmentDialogComponent);
    fixture.componentRef.setInput('establishmentId', 'school'); fixture.componentRef.setInput('academicYearId', 'year'); fixture.componentRef.setInput('studentId', 'st');
    const closed = jasmine.createSpy('closed'); fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    return { fixture, closed };
  }
  afterEach(() => http.verify());

  it('n’ouvre pas le parcours d’un élève déjà inscrit', () => {
    const { closed } = mount(); const info = spyOn(TestBed.inject(ToastService), 'info');
    http.expectOne(item => item.url === `${base}/students`).flush(pageOf([student]));
    http.expectOne(`${base}/school-years/year/enrollments`).flush([{ id: 'e', studentId: 'st', status: 'ACTIVE' }]);
    expect(info).toHaveBeenCalledOnceWith(jasmine.stringContaining('déjà inscrit')); expect(closed).toHaveBeenCalled();
  });

  it('propose de réessayer après un échec et reste refermable', () => {
    const { fixture, closed } = mount();
    http.expectOne(`${base}/school-years/year/enrollments`).flush([]);
    http.expectOne(item => item.url === `${base}/students`).flush(null, { status: 500, statusText: 'Erreur' }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    fixture.componentInstance['close'](); expect(closed).toHaveBeenCalled();
  });
});
