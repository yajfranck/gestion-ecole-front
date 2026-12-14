import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Page } from '../../models/page/page.model';
import { Student } from '../../models/student/student.model';

const MAX_PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class StudentService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /** `search` : nom complet dans les deux ordres ou numéro, filtré par le serveur (100 caractères au plus). */
  getStudents(establishmentId: string, page = 0, size = 20, search = ''): Observable<Page<Student>> {
    let params = new HttpParams().set('page', page).set('size', size);
    const term = search.trim().slice(0, 100);
    if (term) params = params.set('search', term);
    return this.http.get<Page<Student>>(`${this.apiUrl}/establishments/${establishmentId}/students`, { params });
  }

  getAllStudents(establishmentId: string): Observable<Student[]> {
    return this.getStudents(establishmentId, 0, MAX_PAGE_SIZE).pipe(
      expand(result => result.last ? EMPTY : this.getStudents(establishmentId, result.page + 1, MAX_PAGE_SIZE)),
      reduce((all, result) => [...all, ...result.content], [] as Student[])
    );
  }

  /** Recherche par nom, prénom ou numéro, effectuée par le serveur. */
  searchStudents(establishmentId: string, search: string, size = 10): Observable<Student[]> {
    return this.http.get<Page<Student>>(`${this.apiUrl}/establishments/${establishmentId}/students`,
      { params: new HttpParams().set('search', search).set('page', 0).set('size', size) }).pipe(map(result => result.content));
  }

  createStudent(
    establishmentId: string,
    request: Pick<Student, 'firstName' | 'lastName' | 'healthNotes' | 'dateOfBirth'>
  ): Observable<Student> {
    return this.http.post<Student>(
      `${this.apiUrl}/establishments/${establishmentId}/students`,
      request
    );
  }

  updateStudent(
    establishmentId: string,
    studentId: string,
    request: Partial<Pick<Student, 'firstName' | 'lastName' | 'healthNotes' | 'dateOfBirth'>>
  ): Observable<Student> {
    return this.http.patch<Student>(
      `${this.apiUrl}/establishments/${establishmentId}/students/${studentId}`,
      request
    );
  }

  getStudent(establishmentId: string, studentId: string): Observable<Student> {
    return this.http.get<Student>(
      `${this.apiUrl}/establishments/${establishmentId}/students/${studentId}`
    );
  }

  archiveStudent(establishmentId: string, studentId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/establishments/${establishmentId}/students/${studentId}`
    );
  }
}
