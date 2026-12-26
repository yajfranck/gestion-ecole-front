import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AcademicYearFinanceComponent } from './academic-year-finance.component';
import { flushStudentsPage, pageOf } from '../../../testing/page-fixture';

describe('AcademicYearFinanceComponent', () => {
  const base = `${environment.apiUrl}/establishments/school-1`;
  const year = { id: 'year-1', establishmentId: 'school-1', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true };

  beforeEach(() => TestBed.configureTestingModule({
    imports: [AcademicYearFinanceComponent],
    providers: [providePermissionFixture(['can_school_class_read', 'can_student_read', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_tuition_outstanding_read'], ['school', 'school-1', 'other-school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));

  it('charge classes de l’année et élèves de l’établissement pour l’année sélectionnée', () => {
    const http = TestBed.inject(HttpTestingController);
    const context = TestBed.inject(WorkspaceContextService);
    context.selectEstablishment({ id: 'school-1', code: 'S1', name: 'École', enabled: true, createdAt: '', updatedAt: '' });
    context.selectAcademicYear(year);

    const fixture = TestBed.createComponent(AcademicYearFinanceComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/classes?academicYearId=year-1`).flush([]);
    flushStudentsPage(http, `${base}/students`, []);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-tuition-workspace')).toBeTruthy();
    http.match(() => true).forEach((request) => request.flush(request.request.url.endsWith('/tuition-fees/outstanding') ? { ...pageOf([]), totals: [] } : []));
  });

  it('signale une erreur de chargement', () => {
    const http = TestBed.inject(HttpTestingController);
    const context = TestBed.inject(WorkspaceContextService);
    context.selectEstablishment({ id: 'school-1', code: 'S1', name: 'École', enabled: true, createdAt: '', updatedAt: '' });
    context.selectAcademicYear(year);

    const fixture = TestBed.createComponent(AcademicYearFinanceComponent);
    fixture.detectChanges();
    flushStudentsPage(http, `${base}/students`, []);
    http.expectOne(`${base}/classes?academicYearId=year-1`).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Impossible de charger l’espace financier');
    http.verify();
  });
});
