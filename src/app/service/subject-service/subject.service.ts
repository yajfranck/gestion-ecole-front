import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, Observable, reduce } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { Page } from '../../models/page/page.model';
import { CreateSubjectsRequest, SchoolClassSubject, Subject, UpdateSubjectRequest } from '../../models/subject/subject.model';

/** Plus grande page acceptée par GET .../subjects. */
const MAX_SUBJECT_PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class SubjectService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /** Page de matières actives, triées par nom ; `search` cherche dans le nom ou le code (100 caractères au plus). */
  getSubjectsPage(establishmentId: string, page = 0, size = DEFAULT_PAGE_SIZE, search = ''): Observable<Page<Subject>> {
    let params = new HttpParams().set('page', page).set('size', size);
    const term = search.trim().slice(0, 100);
    if (term) params = params.set('search', term);
    return this.http.get<Page<Subject>>(this.subjectsUrl(establishmentId), { params });
  }

  /** Toutes les matières actives (listes déroulantes) : pages de 100 lues tant que `last` vaut false. */
  getSubjects(establishmentId: string): Observable<Subject[]> {
    return this.getSubjectsPage(establishmentId, 0, MAX_SUBJECT_PAGE_SIZE).pipe(
      expand(result => result.last ? EMPTY : this.getSubjectsPage(establishmentId, result.page + 1, MAX_SUBJECT_PAGE_SIZE)),
      reduce((all, result) => [...all, ...result.content], [] as Subject[])
    );
  }

  getSubject(establishmentId: string, subjectId: string): Observable<Subject> {
    return this.http.get<Subject>(`${this.subjectsUrl(establishmentId)}/${subjectId}`);
  }

  createSubjects(establishmentId: string, request: CreateSubjectsRequest): Observable<Subject[]> {
    return this.http.post<Subject[]>(this.subjectsUrl(establishmentId), request);
  }

  updateSubject(establishmentId: string, subjectId: string, request: UpdateSubjectRequest): Observable<Subject> {
    return this.http.patch<Subject>(`${this.subjectsUrl(establishmentId)}/${subjectId}`, request);
  }

  archiveSubject(establishmentId: string, subjectId: string): Observable<void> {
    return this.http.delete<void>(`${this.subjectsUrl(establishmentId)}/${subjectId}`);
  }

  getClassSubjects(establishmentId: string, academicYearId: string, schoolClassId: string): Observable<SchoolClassSubject[]> {
    return this.http.get<SchoolClassSubject[]>(this.classSubjectsUrl(establishmentId, academicYearId, schoolClassId));
  }

  assignSubject(
    establishmentId: string,
    academicYearId: string,
    schoolClassId: string,
    subjectId: string,
    request?: { classroomTeachers: { classroomId: string; employeeId: string }[] }
  ): Observable<SchoolClassSubject> {
    return this.http.put<SchoolClassSubject>(
      `${this.classSubjectsUrl(establishmentId, academicYearId, schoolClassId)}/${subjectId}`,
      request ?? null
    );
  }

  unassignSubject(
    establishmentId: string,
    academicYearId: string,
    schoolClassId: string,
    subjectId: string
  ): Observable<void> {
    return this.http.delete<void>(`${this.classSubjectsUrl(establishmentId, academicYearId, schoolClassId)}/${subjectId}`);
  }

  private subjectsUrl(establishmentId: string): string {
    return `${this.apiUrl}/establishments/${establishmentId}/subjects`;
  }

  private classSubjectsUrl(establishmentId: string, academicYearId: string, schoolClassId: string): string {
    return `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/classes/${schoolClassId}/subjects`;
  }
}
