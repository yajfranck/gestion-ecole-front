import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { SILENT_FORBIDDEN } from '../../core/permission.interceptor';
import { Campus, CampusRequest, CampusSummary } from '../../models/campus/campus.model';

@Injectable({ providedIn: 'root' })
export class CampusService {
  private readonly http = inject(HttpClient);

  /** `silent` : un refus de licence ne s'affiche pas en bandeau, la lecture sert alors à savoir si l'option existe. */
  list(establishmentId: string, includeArchived = false, silent = false) {
    const params = includeArchived ? new HttpParams().set('includeArchived', true) : undefined;
    return this.http.get<Campus[]>(this.url(establishmentId), { params, context: new HttpContext().set(SILENT_FORBIDDEN, silent) });
  }

  summary(establishmentId: string, academicYearId: string) {
    return this.http.get<CampusSummary[]>(`${this.url(establishmentId)}/summary`, {
      params: new HttpParams().set('academicYearId', academicYearId), context: new HttpContext().set(SILENT_FORBIDDEN, true)
    });
  }

  create(establishmentId: string, request: CampusRequest) {
    return this.http.post<Campus>(this.url(establishmentId), request);
  }

  update(establishmentId: string, id: string, request: Partial<CampusRequest>) {
    return this.http.patch<Campus>(`${this.url(establishmentId)}/${encodeURIComponent(id)}`, request);
  }

  archive(establishmentId: string, id: string) {
    return this.http.delete<void>(`${this.url(establishmentId)}/${encodeURIComponent(id)}`);
  }

  private url(establishmentId: string): string {
    return `${environment.apiUrl}/establishments/${encodeURIComponent(establishmentId)}/campuses`;
  }
}
