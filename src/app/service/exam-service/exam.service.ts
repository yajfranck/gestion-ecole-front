import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ExamCandidate, ExamSession, ExamStudent, SaveExamSessionRequest, UpdateExamCandidateRequest } from '../../models/exam/exam.model';

export interface ExamScope { establishmentId: string; academicYearId: string }

@Injectable({ providedIn: 'root' })
export class ExamService {
  private readonly http = inject(HttpClient);

  sessions(scope: ExamScope): Observable<ExamSession[]> { return this.http.get<ExamSession[]>(this.url(scope)); }
  save(scope: ExamScope, id: string | null, request: SaveExamSessionRequest): Observable<ExamSession> {
    return id ? this.http.put<ExamSession>(`${this.url(scope)}/${id}`, request) : this.http.post<ExamSession>(this.url(scope), request);
  }
  delete(scope: ExamScope, id: string): Observable<void> { return this.http.delete<void>(`${this.url(scope)}/${id}`); }
  eligible(scope: ExamScope, id: string, schoolClassId: string): Observable<ExamStudent[]> {
    return this.http.get<ExamStudent[]>(`${this.url(scope)}/${id}/eligible-students`, { params: { schoolClassId } });
  }
  candidates(scope: ExamScope, id: string): Observable<ExamCandidate[]> { return this.http.get<ExamCandidate[]>(`${this.url(scope)}/${id}/candidates`); }
  register(scope: ExamScope, id: string, studentIds: string[]): Observable<ExamCandidate[]> {
    return this.http.post<ExamCandidate[]>(`${this.url(scope)}/${id}/candidates`, { studentIds });
  }
  updateCandidate(scope: ExamScope, id: string, candidateId: string, request: UpdateExamCandidateRequest): Observable<ExamCandidate> {
    return this.http.put<ExamCandidate>(`${this.url(scope)}/${id}/candidates/${candidateId}`, request);
  }
  removeCandidate(scope: ExamScope, id: string, candidateId: string): Observable<void> { return this.http.delete<void>(`${this.url(scope)}/${id}/candidates/${candidateId}`); }
  export(scope: ExamScope, id: string): Observable<Blob> { return this.http.get(`${this.url(scope)}/${id}/candidates/export`, { responseType: 'blob' }); }

  private url(scope: ExamScope): string { return `${environment.apiUrl}/establishments/${scope.establishmentId}/school-years/${scope.academicYearId}/exam-sessions`; }
}
