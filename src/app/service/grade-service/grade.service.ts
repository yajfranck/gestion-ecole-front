import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Assessment, AssessmentRequest, ClassResults, CouncilEntry, GradeScope, GradingSettings, GradingSettingsRequest, SaveScoresRequest, ScoreSheet, SubjectCoefficient } from '../../models/grade/grade.model';

@Injectable({ providedIn: 'root' })
export class GradeService {
  private readonly http = inject(HttpClient);

  getSettings(scope: GradeScope): Observable<GradingSettings> { return this.http.get<GradingSettings>(`${this.url(scope)}/settings`); }
  saveSettings(scope: GradeScope, request: GradingSettingsRequest): Observable<GradingSettings> { return this.http.put<GradingSettings>(`${this.url(scope)}/settings`, request); }

  getCoefficients(scope: GradeScope, classId: string): Observable<SubjectCoefficient[]> {
    return this.http.get<SubjectCoefficient[]>(`${this.url(scope)}/classes/${classId}/coefficients`);
  }

  saveCoefficients(scope: GradeScope, classId: string, coefficients: { subjectId: string; coefficient: number }[]): Observable<SubjectCoefficient[]> {
    return this.http.put<SubjectCoefficient[]>(`${this.url(scope)}/classes/${classId}/coefficients`, { coefficients });
  }

  getAssessments(scope: GradeScope, classroomId: string, periodId: string, subjectId: string): Observable<Assessment[]> {
    return this.http.get<Assessment[]>(`${this.url(scope)}/classrooms/${classroomId}/assessments`, { params: { periodId, subjectId } });
  }

  createAssessment(scope: GradeScope, classroomId: string, request: AssessmentRequest): Observable<Assessment> {
    return this.http.post<Assessment>(`${this.url(scope)}/classrooms/${classroomId}/assessments`, request);
  }

  updateAssessment(scope: GradeScope, id: string, request: AssessmentRequest): Observable<Assessment> {
    return this.http.put<Assessment>(`${this.url(scope)}/assessments/${id}`, request);
  }

  deleteAssessment(scope: GradeScope, id: string): Observable<void> { return this.http.delete<void>(`${this.url(scope)}/assessments/${id}`); }
  getScores(scope: GradeScope, id: string): Observable<ScoreSheet> { return this.http.get<ScoreSheet>(this.scoresUrl(scope, id)); }
  saveScores(scope: GradeScope, id: string, request: SaveScoresRequest): Observable<ScoreSheet> { return this.http.put<ScoreSheet>(this.scoresUrl(scope, id), request); }
  scoresUrl(scope: GradeScope, id: string): string { return `${this.url(scope)}/assessments/${id}/scores`; }

  getResults(scope: GradeScope, classroomId: string, scopeId: string): Observable<ClassResults> { return this.http.get<ClassResults>(this.resultsUrl(scope, classroomId, scopeId)); }
  saveCouncil(scope: GradeScope, classroomId: string, scopeId: string, entries: CouncilEntry[]): Observable<ClassResults> {
    return this.http.put<ClassResults>(`${this.resultsUrl(scope, classroomId, scopeId)}/council`, { entries });
  }
  publish(scope: GradeScope, classroomId: string, scopeId: string): Observable<ClassResults> { return this.http.post<ClassResults>(`${this.resultsUrl(scope, classroomId, scopeId)}/publication`, null); }
  withdraw(scope: GradeScope, classroomId: string, scopeId: string): Observable<ClassResults> { return this.http.delete<ClassResults>(`${this.resultsUrl(scope, classroomId, scopeId)}/publication`); }

  reportCard(scope: GradeScope, classroomId: string, scopeId: string, studentId: string): Observable<Blob> {
    return this.http.get(`${this.resultsUrl(scope, classroomId, scopeId)}/students/${studentId}/pdf`, { responseType: 'blob' });
  }

  private url(scope: GradeScope): string { return `${environment.apiUrl}/establishments/${scope.establishmentId}/school-years/${scope.academicYearId}/grades`; }
  private resultsUrl(scope: GradeScope, classroomId: string, scopeId: string): string { return `${this.url(scope)}/classrooms/${classroomId}/results/${scopeId}`; }
}
