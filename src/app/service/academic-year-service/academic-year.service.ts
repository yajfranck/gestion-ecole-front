import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AcademicYear } from '../../models/academic-year/academic-year.model';
import { CreateSchoolClassRequest, CreateSchoolClassesRequest, SchoolClass, SchoolClassRequest } from '../../models/school-class/school-class.model';

@Injectable({ providedIn: 'root' })
export class AcademicYearService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getAcademicYears(establishmentId: string): Observable<AcademicYear[]> {
    return this.http.get<AcademicYear[]>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years`
    );
  }

  createAcademicYear(
    establishmentId: string,
    request: Pick<AcademicYear, 'name' | 'startsOn' | 'endsOn'>
  ): Observable<AcademicYear> {
    return this.http.post<AcademicYear>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years`,
      request
    );
  }

  getAcademicYear(establishmentId: string, academicYearId: string): Observable<AcademicYear> {
    return this.http.get<AcademicYear>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}`
    );
  }

  updateAcademicYear(
    establishmentId: string,
    academicYearId: string,
    request: Partial<Pick<AcademicYear, 'name' | 'startsOn' | 'endsOn'>>
  ): Observable<AcademicYear> {
    return this.http.patch<AcademicYear>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}`,
      request
    );
  }

  archiveAcademicYear(establishmentId: string, academicYearId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}`
    );
  }

  /**
   * Classes permanentes de l'établissement. `academicYearId` (facultatif) renseigne
   * les indicateurs annuels de salles et d'inscriptions ; sans lui, ils valent 0.
   */
  getClasses(establishmentId: string, academicYearId?: string | null): Observable<SchoolClass[]> {
    const params = academicYearId ? new HttpParams().set('academicYearId', academicYearId) : undefined;
    return this.http.get<SchoolClass[]>(this.classesUrl(establishmentId), { params });
  }

  createClass(establishmentId: string, request: CreateSchoolClassRequest): Observable<SchoolClass> {
    return this.http.post<SchoolClass>(this.classesUrl(establishmentId), request);
  }

  createClasses(establishmentId: string, request: CreateSchoolClassesRequest): Observable<SchoolClass[]> {
    return this.http.post<SchoolClass[]>(`${this.classesUrl(establishmentId)}/bulk`, request);
  }

  /** La réponse porte des compteurs annuels à 0 : recharger la liste avec l'année pour les afficher. */
  updateClass(establishmentId: string, schoolClassId: string, request: Partial<SchoolClassRequest>): Observable<SchoolClass> {
    return this.http.patch<SchoolClass>(`${this.classesUrl(establishmentId)}/${schoolClassId}`, request);
  }

  archiveClass(establishmentId: string, schoolClassId: string): Observable<void> {
    return this.http.delete<void>(`${this.classesUrl(establishmentId)}/${schoolClassId}`);
  }

  private classesUrl(establishmentId: string): string {
    return `${this.apiUrl}/establishments/${establishmentId}/classes`;
  }
}
