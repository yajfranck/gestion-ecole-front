import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';
import { environment } from '../../../environments/environment';
import { ClassRosterStudent, ClassStudent, CreateEnrollmentRequest, Enrollment, EnrollmentCreation } from '../../models/enrollment/enrollment.model';

@Injectable({ providedIn: 'root' })
export class EnrollmentService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getEnrollments(establishmentId: string, academicYearId: string): Observable<Enrollment[]> {
    return this.http.get<Enrollment[]>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/enrollments`
    );
  }

  getClassStudents(establishmentId: string, academicYearId: string, schoolClassId: string, classroomId?: string): Observable<ClassStudent[]> {
    return this.http.get<ClassStudent[]>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/classes/${schoolClassId}/students`,
      { params: classroomId ? { classroomId } : {} }
    );
  }

  /** Élèves d'une classe, recherchés par nom ou matricule et paginés par le serveur. `room` : identifiant d'une salle, ou `none` pour les élèves sans salle. */
  searchClassStudents(establishmentId: string, academicYearId: string, schoolClassId: string, search: string, page = 0, room = ''): Observable<Page<ClassRosterStudent>> {
    return this.http.get<Page<ClassRosterStudent>>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/classes/${schoolClassId}/students/search`,
      { params: { page, size: DEFAULT_PAGE_SIZE, ...(search.trim() ? { search: search.trim() } : {}), ...(room === 'none' ? { withoutClassroom: true } : room ? { classroomId: room } : {}) } }
    );
  }

  createEnrollment(
    establishmentId: string,
    academicYearId: string,
    request: CreateEnrollmentRequest
  ): Observable<EnrollmentCreation> {
    return this.http.post<EnrollmentCreation>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/enrollments`,
      request
    );
  }

  changeRepeating(establishmentId: string, academicYearId: string, enrollmentId: string, repeating: boolean): Observable<Enrollment> {
    return this.http.put<Enrollment>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/enrollments/${enrollmentId}/repeating`, { repeating }
    );
  }

  changeClassroom(establishmentId: string, academicYearId: string, enrollmentId: string, classroomId: string): Observable<Enrollment> {
    return this.http.patch<Enrollment>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/enrollments/${enrollmentId}`, { classroomId }
    );
  }
}
