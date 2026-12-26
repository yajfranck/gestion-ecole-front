import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  ClassroomAssignmentCandidate, ClassroomAssignmentCandidateQuery, ClassroomAssignmentResult
} from '../../models/classroom-assignment/classroom-assignment.model';
import type { Page } from '../../models/page/page.model';

/** Change la salle d'élèves déjà inscrits dans la classe : aucune inscription ni encaissement. */
@Injectable({ providedIn: 'root' })
export class ClassroomAssignmentService {
  private readonly http = inject(HttpClient);

  getCandidates(establishmentId: string, academicYearId: string, schoolClassId: string, query: ClassroomAssignmentCandidateQuery = {}): Observable<Page<ClassroomAssignmentCandidate>> {
    let params = new HttpParams().set('page', query.page ?? 0).set('size', query.size ?? DEFAULT_PAGE_SIZE);
    if (query.studentIds?.length) {
      for (const id of query.studentIds) params = params.append('studentId', id);
    } else {
      const search = query.search?.trim();
      if (search) params = params.set('search', search);
      if (query.withoutClassroomOnly) params = params.set('withoutClassroomOnly', true);
    }
    return this.http.get<Page<ClassroomAssignmentCandidate>>(`${this.classUrl(establishmentId, academicYearId, schoolClassId)}/classroom-assignment-candidates`, { params });
  }

  assign(establishmentId: string, academicYearId: string, schoolClassId: string, classroomId: string, studentIds: readonly string[]): Observable<ClassroomAssignmentResult> {
    return this.http.put<ClassroomAssignmentResult>(`${this.classUrl(establishmentId, academicYearId, schoolClassId)}/classrooms/${classroomId}/students`, { studentIds });
  }

  private classUrl(establishmentId: string, academicYearId: string, schoolClassId: string): string {
    return `${environment.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/classes/${schoolClassId}`;
  }
}
