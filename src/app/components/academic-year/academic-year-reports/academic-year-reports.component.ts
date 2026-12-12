import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { TuitionFee, TuitionFeeType, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { StudentService } from '../../../service/student-service/student.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { StudentReportComponent } from '../../reporting/student-report/student-report.component';

@Component({
  selector: 'app-academic-year-reports',
  imports: [StudentReportComponent],
  templateUrl: './academic-year-reports.component.html',
  styleUrl: './academic-year-reports.component.css'
})
export class AcademicYearReportsComponent implements OnInit {
  private readonly access = inject(WorkspaceAccessService);
  private readonly academicYearService = inject(AcademicYearService);
  private readonly studentService = inject(StudentService);
  private readonly tuitionService = inject(TuitionService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly year = this.workspaceContext.academicYear;
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly students = signal<Student[]>([]);
  protected readonly feeTypes = signal<TuitionFeeType[]>([]);
  protected readonly fees = signal<TuitionFee[]>([]);
  protected readonly methods = signal<TuitionPaymentMethod[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    const year = this.year();
    if (!year) return;

    // Ces référentiels n'alimentent que les listes de filtres : chacun reste conditionné
    // à sa propre permission de lecture, sans en déduire les autres.
    const school = year.establishmentId;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    forkJoin({
      classes: this.access.hasPermission('can_school_class_read', school)
        ? this.academicYearService.getClasses(school, year.id) : of([]),
      students: this.access.hasPermission('can_student_read', school)
        ? this.studentService.getAllStudents(school) : of([]),
      feeTypes: this.access.hasPermission('can_tuition_fee_type_read', school)
        ? this.tuitionService.getTuitionFeeTypes(school) : of([]),
      fees: this.access.hasPermission('can_tuition_read', school)
        ? this.tuitionService.getTuitionFees(school, year.id) : of([]),
      methods: this.access.hasPermission('can_tuition_read', school)
        ? this.tuitionService.getPaymentMethods(school) : of([])
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ classes, students, feeTypes, fees, methods }) => {
        this.classes.set(classes);
        this.students.set(students);
        this.feeTypes.set(feeTypes);
        this.fees.set(fees);
        this.methods.set(methods);
        this.isLoading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  private fail(error: unknown): void {
    this.errorMessage.set(error instanceof HttpErrorResponse && error.status === 403
      ? 'Votre compte ne dispose pas de l’autorisation nécessaire pour consulter ces rapports.'
      : 'Impossible de charger les rapports élèves. Vérifiez le serveur puis réessayez.');
    this.isLoading.set(false);
  }
}
