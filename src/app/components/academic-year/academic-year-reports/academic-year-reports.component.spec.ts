import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { StudentService } from '../../../service/student-service/student.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { StudentReportService } from '../../../service/student-report-service/student-report.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AcademicYearReportsComponent } from './academic-year-reports.component';

describe('AcademicYearReportsComponent', () => {
  const year = { id: 'year', establishmentId: 'school', name: 'Année', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true };
  const emptyPage = { content: [], page: 0, size: 25, totalElements: 0, totalStudents: 0, totals: [] };

  function setup(permissions: string[], years: Partial<AcademicYearService> = {}, tuition: Partial<TuitionService> = {}) {
    const academicYearService = { getClasses: jasmine.createSpy('getClasses').and.returnValue(of([{ id: 'class-1', name: '6e' }])), ...years };
    const studentService = { getAllStudents: jasmine.createSpy('getAllStudents').and.returnValue(of([{ id: 'student-1' }])) };
    const tuitionService = {
      getTuitionFeeTypes: jasmine.createSpy('getTuitionFeeTypes').and.returnValue(of([{ id: 'type-1', name: 'Scolarité' }])),
      getTuitionFees: jasmine.createSpy('getTuitionFees').and.returnValue(of([{ id: 'fee-1', name: 'Tranche 1' }])),
      getPaymentMethods: jasmine.createSpy('getPaymentMethods').and.returnValue(of([{ code: 'CASH', name: 'Espèces' }])),
      ...tuition
    };
    const report = jasmine.createSpyObj<StudentReportService>('StudentReportService', ['find', 'export']);
    report.find.and.returnValue(of(emptyPage));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        providePermissionFixture(permissions),
        { provide: AcademicYearService, useValue: academicYearService },
        { provide: StudentService, useValue: studentService },
        { provide: TuitionService, useValue: tuitionService },
        { provide: StudentReportService, useValue: report },
        { provide: ClassroomService, useValue: {} },
        { provide: FileDownloadService, useValue: { save: () => undefined } }
      ]
    });
    TestBed.inject(WorkspaceContextService).academicYear.set(year);
    return { academicYearService, studentService, tuitionService, report };
  }

  async function mount() {
    const fixture = TestBed.createComponent(AcademicYearReportsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('charge les référentiels de filtres de l’année puis affiche le rapport', async () => {
    const doubles = setup(['can_student_report_read', 'can_student_read', 'can_tuition_read', 'can_school_class_read', 'can_tuition_fee_type_read']);
    const fixture = await mount();

    expect(doubles.academicYearService.getClasses).toHaveBeenCalledWith('school', 'year');
    expect(doubles.tuitionService.getTuitionFees).toHaveBeenCalledWith('school', 'year');
    expect(doubles.report.find).toHaveBeenCalledWith('school', 'year', { page: 0, size: 25 });
    expect(fixture.nativeElement.textContent).toContain('Rapports élèves et paiements');
  });

  it('n’appelle pas les référentiels dont la permission de lecture manque', async () => {
    const doubles = setup(['can_student_report_read', 'can_student_read', 'can_tuition_read']);
    await mount();

    expect(doubles.academicYearService.getClasses).not.toHaveBeenCalled();
    expect(doubles.tuitionService.getTuitionFeeTypes).not.toHaveBeenCalled();
    expect(doubles.tuitionService.getTuitionFees).toHaveBeenCalled();
  });

  it('affiche un refus serveur sans masquer l’erreur', async () => {
    setup(['can_student_report_read', 'can_student_read', 'can_tuition_read'], {},
      { getTuitionFees: jasmine.createSpy('getTuitionFees').and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 }))) });
    const fixture = await mount();

    expect(fixture.nativeElement.textContent).toContain('ne dispose pas de l’autorisation');
  });
});
